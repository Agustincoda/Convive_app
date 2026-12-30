/**
 * Borrar la cuenta: a los demás no les cambia ningún gasto, y no queda ningún dato de quien se fue.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { leerGastos } from "../../src/back/lecturas/gastos.ts";
import { borrarCuenta, borrarPersonas, existeGrupo, hacerPremium, personaConPerfil, visitante, type Persona } from "./ayuda.ts";

let ana: Persona;
let beto: Persona;
let caro: Persona;
let casa: { id: string; codigo: string };

/** Un grupo que administra Ana, con Beto y Caro. */
async function grupoDeTres() {
  const { data: id, error } = await ana.base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" });
  assert.equal(error, null);
  const { data } = await ana.base.from("grupos").select("id, codigo").eq("id", id!).single();
  for (const p of [beto, caro]) assert.equal((await p.base.rpc("unirse_a_grupo", { p_codigo: data!.codigo })).error, null);
  return data!;
}

/** Un gasto de $ 30 en partes iguales entre los tres. */
async function cargar(quien: Persona, pago: Persona, descripcion: string): Promise<string> {
  const { data, error } = await quien.base.rpc("cargar_gasto", {
    p_grupo: casa.id, p_descripcion: descripcion, p_categoria: "Otros", p_monto: 3_000, p_pagado_por: pago.id,
    p_modo: "igualitario", p_partes: { [ana.id]: 1_000, [beto.id]: 1_000, [caro.id]: 1_000 },
  });
  assert.equal(error, null);
  return data!;
}

before(async () => {
  ana = await personaConPerfil("Ana", 900_000_00);
  beto = await personaConPerfil("Beto", 600_000_00);
  caro = await personaConPerfil("Caro", 300_000_00);
  casa = await grupoDeTres();
});
after(borrarPersonas);

test("con un pago sin pasar no se puede; con el pago avisado, sí, y las cuentas de los demás no cambian", async () => {
  const deBeto = await cargar(ana, beto, "Lo cargó Ana y lo pagó Beto");
  const deAna = await cargar(ana, ana, "Lo pagó Ana");
  const deCaro = await cargar(beto, caro, "Lo pagó Caro");
  assert.equal((await ana.base.rpc("borrar_mi_cuenta")).error?.message, "te_falta_pasar");
  assert.equal((await ana.base.rpc("avisar_pago", { p_gasto: deBeto })).error, null);
  assert.equal((await ana.base.rpc("borrar_mi_cuenta")).error?.message, "te_falta_pasar", "falta el de Caro");
  assert.equal((await ana.base.rpc("avisar_pago", { p_gasto: deCaro })).error, null);
  const antes = await leerGastos(beto.base);

  assert.equal((await ana.base.rpc("borrar_mi_cuenta")).error, null);

  const { gastos, pagos } = await leerGastos(beto.base);
  assert.deepEqual(gastos, antes.gastos, "están los mismos gastos, con las mismas partes");
  // Lo que le tenían que pasar a Ana quedó saldado; lo que ella avisó lo sigue respondiendo quien pagó.
  const estado = (gasto: string, de: Persona) => pagos.find((p) => p.gastoId === gasto && p.de === de.id)?.estado;
  assert.equal(estado(deAna, beto), "confirmado");
  assert.equal(estado(deAna, caro), "confirmado");
  assert.equal(estado(deBeto, ana), "avisado");
  assert.equal(estado(deBeto, caro), undefined, "lo que no era de Ana no se toca");
  assert.equal((await beto.base.rpc("confirmar_pago", { p_gasto: deBeto, p_de: ana.id })).error, null);
});

test("no queda ningún dato suyo, y el grupo lo administra quien está hace más tiempo", async () => {
  const { data } = await beto.base.rpc("integrantes_de_mis_grupos");
  const ex = data!.find((i) => i.usuario_id === ana.id)!;
  assert.deepEqual([ex.nombre, ex.alias, ex.tiene_ingreso, ex.activo], ["Cuenta borrada", "", false, false]);
  const { data: grupo } = await beto.base.from("grupos").select("anfitrion").eq("id", casa.id).single();
  assert.equal(grupo?.anfitrion, beto.id);
});

test("una sesión que quedó abierta en otro celular ya no puede hacer nada", async () => {
  assert.deepEqual((await ana.base.from("perfiles").select("id")).data, []);
  assert.deepEqual((await ana.base.from("gastos").select("id")).data, []);
  assert.deepEqual((await ana.base.from("perfiles").update({ nombre: "Volví" }).eq("id", ana.id).select("id")).data, []);
  assert.equal((await ana.base.rpc("unirse_a_grupo", { p_codigo: casa.codigo })).error?.message, "sin_perfil");
  assert.equal((await ana.base.rpc("crear_grupo", { p_nombre: "X", p_tipo: "grupo" })).error?.message, "sin_perfil");
  assert.notEqual((await visitante().rpc("borrar_mi_cuenta")).error, null);
});

test("si se borra desde el panel de Supabase, los gastos de los demás tampoco cambian", async () => {
  const dani = await personaConPerfil("Dani");
  await dani.base.rpc("unirse_a_grupo", { p_codigo: casa.codigo });
  const { data: gasto } = await dani.base.rpc("cargar_gasto", {
    p_grupo: casa.id, p_descripcion: "Pizza", p_categoria: "Otros", p_monto: 3_000, p_pagado_por: beto.id,
    p_modo: "igualitario", p_partes: { [dani.id]: 1_000, [beto.id]: 1_000, [caro.id]: 1_000 },
  });
  await borrarCuenta(dani);
  const pizza = (await leerGastos(beto.base)).gastos.find((g) => g.id === gasto);
  assert.equal(Object.values(pizza!.partes).reduce((s, v) => s + v, 0), 3_000);
});

test("cuando se van todos, el grupo se borra y no quedan perfiles vacíos", async () => {
  const eli = await personaConPerfil("Eli");
  hacerPremium(eli);
  const { data: solo } = await eli.base.rpc("crear_grupo", { p_nombre: "Solo", p_tipo: "grupo" });
  assert.equal((await eli.base.rpc("borrar_mi_cuenta")).error, null);
  assert.equal(existeGrupo(solo!), false);

  await borrarCuenta(beto);
  await borrarCuenta(caro);
  assert.equal(existeGrupo(casa.id), false);
  // El id de Ana quedó libre: su perfil vacío se fue con el grupo.
  const { execSync } = await import("node:child_process");
  const ids = [ana, beto, caro, eli].map((p) => `'${p.id}'`).join(",");
  const quedan = execSync(
    `docker exec supabase_db_convive psql -U postgres -At -c "select count(*) from public.perfiles where id in (${ids})"`,
    { encoding: "utf8" },
  );
  assert.equal(quedan.trim(), "0");
});

test("borra la cuenta justo cuando le cargan un gasto: no queda con una parte pendiente", async () => {
  const fede = await personaConPerfil("Fede");
  const { data: id } = await fede.base.rpc("crear_grupo", { p_nombre: "Cruce", p_tipo: "grupo" });
  const { data: g } = await fede.base.from("grupos").select("codigo").eq("id", id!).single();
  for (let i = 0; i < 12; i++) {
    const gabi = await personaConPerfil("Gabi");
    await gabi.base.rpc("unirse_a_grupo", { p_codigo: g!.codigo });
    const [gasto, borrada] = await Promise.all([
      fede.base.rpc("cargar_gasto", {
        p_grupo: id!, p_descripcion: "Luz", p_categoria: "Otros", p_monto: 200, p_pagado_por: fede.id,
        p_modo: "igualitario", p_partes: { [fede.id]: 100, [gabi.id]: 100 },
      }),
      gabi.base.rpc("borrar_mi_cuenta"),
    ]);
    // Gana uno de los dos: o el gasto entró y la cuenta sigue, o se borró y el gasto no entró.
    assert.equal(Boolean(gasto.error) !== Boolean(borrada.error), true, `vuelta ${i + 1}`);
    if (!gasto.error) await fede.base.rpc("confirmar_pago", { p_gasto: gasto.data!, p_de: gabi.id });
    if (borrada.error) assert.equal((await gabi.base.rpc("borrar_mi_cuenta")).error, null);
  }
});
