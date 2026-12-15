/**
 * Gastos, partes y pagos; salir de un grupo y borrarlo. Contra la base de verdad, haciendo lo
 * que podría hacer cada persona con su sesión, sin pasar por la pantalla.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { leerGastos } from "../../src/lib/datos/leer-gastos.ts";
import { borrarPersonas, cargarMuchosGastos, existeGrupo, personaConPerfil, visitante, type Persona } from "./ayuda.ts";

const SIN_PERMISO = "42501";

let ana: Persona; // anfitriona de «Casa», gana 900.000
let beto: Persona; // en «Casa», gana 600.000
let caro: Persona; // de afuera
let casa: { id: string; codigo: string };

/** Arma un grupo de `anfitrion` con los demás adentro. */
async function grupoCon(anfitrion: Persona, ...otros: Persona[]) {
  const { data: id, error } = await anfitrion.base.rpc("crear_grupo", { p_nombre: "Grupo", p_tipo: "grupo" });
  assert.equal(error, null);
  const { data } = await anfitrion.base.from("grupos").select("id, codigo").eq("id", id!).single();
  for (const p of otros) await p.base.rpc("unirse_a_grupo", { p_codigo: data!.codigo });
  return data!;
}

/** Carga un gasto. `partes` usa los ids de cuenta. */
function cargar(
  quien: Persona,
  grupo: string,
  pagadoPor: Persona,
  monto: number,
  partes: Record<string, number>,
  modo: "proporcional" | "igualitario" | "manual" = "manual",
) {
  return quien.base.rpc("cargar_gasto", {
    p_grupo: grupo,
    p_descripcion: "Luz",
    p_categoria: "Servicios",
    p_monto: monto,
    p_pagado_por: pagadoPor.id,
    p_modo: modo,
    p_partes: partes,
  });
}

const estadoDe = async (p: Persona, gasto: string, de: Persona) =>
  (await p.base.from("partes").select("estado").eq("gasto_id", gasto).eq("usuario_id", de.id).single()).data?.estado;

before(async () => {
  ana = await personaConPerfil("Ana", 900_000_00);
  beto = await personaConPerfil("Beto", 600_000_00);
  caro = await personaConPerfil("Caro", 500_000_00);
  const { data: id } = await ana.base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" });
  const { data } = await ana.base.from("grupos").select("id, codigo").eq("id", id!).single();
  casa = data!;
  await beto.base.rpc("unirse_a_grupo", { p_codigo: casa.codigo });
});

after(borrarPersonas);

test("cargar un gasto: lo ven los del grupo, con sus partes; los de afuera no", async () => {
  const { data: gasto, error } = await cargar(ana, casa.id, ana, 100_000_00, { [ana.id]: 60_000_00, [beto.id]: 40_000_00 }, "proporcional");
  assert.equal(error, null);

  const deBeto = await beto.base.from("gastos").select("descripcion, monto_centavos, pagado_por, cargado_por, modo").eq("id", gasto!).single();
  assert.deepEqual(deBeto.data, { descripcion: "Luz", monto_centavos: 100_000_00, pagado_por: ana.id, cargado_por: ana.id, modo: "proporcional" });
  // La parte de quien pagó ya está puesta; la de Beto, pendiente.
  assert.equal(await estadoDe(beto, gasto!, ana), "confirmada");
  assert.equal(await estadoDe(beto, gasto!, beto), "pendiente");

  assert.deepEqual((await caro.base.from("gastos").select("id")).data, []);
  assert.deepEqual((await caro.base.from("partes").select("gasto_id")).data, []);
  assert.equal((await visitante().from("gastos").select("id")).error?.code, SIN_PERMISO);
});

test("con el primer gasto se completa el tutorial de quien lo carga", async () => {
  const { data } = await ana.base.from("perfiles").select("tutorial_visto").eq("id", ana.id).single();
  assert.equal(data?.tutorial_visto, true);
});

test("las partes tienen que ser de los integrantes y sumar el monto exacto", async () => {
  const bien = { [ana.id]: 600, [beto.id]: 400 };
  assert.equal((await cargar(ana, casa.id, ana, 1_000, { ...bien, [beto.id]: 399 })).error?.message, "partes_no_suman");
  assert.equal((await cargar(ana, casa.id, ana, 1_000, { [ana.id]: 1_000 })).error?.message, "partes_invalidas");
  assert.equal((await cargar(ana, casa.id, ana, 1_000, { ...bien, [caro.id]: 0 })).error?.message, "partes_invalidas");
  assert.equal((await cargar(ana, casa.id, ana, 1_000, { [ana.id]: 1_100, [beto.id]: -100 })).error?.message, "partes_invalidas");
  assert.equal((await cargar(ana, casa.id, ana, 1_000, { [ana.id]: 600.5, [beto.id]: 399.5 })).error?.message, "partes_invalidas");
  assert.equal((await cargar(ana, casa.id, caro, 1_000, bien)).error?.message, "pagador_invalido");
  assert.equal((await cargar(caro, casa.id, ana, 1_000, bien)).error?.message, "no_sos_parte");
  assert.ok((await cargar(ana, casa.id, ana, 0, { [ana.id]: 0, [beto.id]: 0 })).error);
});

test("saldar: Beto avisa, Ana dice que no le llegó, Beto vuelve a avisar y Ana confirma", async () => {
  const { data: gasto } = await cargar(ana, casa.id, ana, 10_000, { [ana.id]: 6_000, [beto.id]: 4_000 });
  // Solo quien tiene la parte avisa, y una sola vez.
  assert.equal((await caro.base.rpc("avisar_pago", { p_gasto: gasto! })).error?.message, "sin_parte");
  assert.equal((await ana.base.rpc("avisar_pago", { p_gasto: gasto! })).error?.message, "ya_saldada");
  assert.equal((await beto.base.rpc("avisar_pago", { p_gasto: gasto! })).error, null);
  assert.equal((await beto.base.rpc("avisar_pago", { p_gasto: gasto! })).error?.message, "ya_avisada");
  assert.equal(await estadoDe(ana, gasto!, beto), "avisada");

  // Beto no puede confirmarse solo: responde quien pagó.
  const trampa = await beto.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: beto.id });
  assert.equal(trampa.error?.message, "no_pagaste_este_gasto");

  assert.equal((await ana.base.rpc("rechazar_pago", { p_gasto: gasto!, p_de: beto.id })).error, null);
  assert.equal(await estadoDe(ana, gasto!, beto), "pendiente");
  assert.equal((await ana.base.rpc("rechazar_pago", { p_gasto: gasto!, p_de: beto.id })).error?.message, "sin_aviso");

  await beto.base.rpc("avisar_pago", { p_gasto: gasto! });
  assert.equal((await ana.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: beto.id })).error, null);
  assert.equal(await estadoDe(beto, gasto!, beto), "confirmada");
  assert.equal((await ana.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: beto.id })).error?.message, "ya_saldada");
});

test("quien pagó puede confirmar sin aviso previo (le pagaron en efectivo)", async () => {
  const { data: gasto } = await cargar(ana, casa.id, ana, 2_000, { [ana.id]: 1_000, [beto.id]: 1_000 });
  assert.equal((await ana.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: beto.id })).error, null);
  assert.equal(await estadoDe(beto, gasto!, beto), "confirmada");
});

test("borrar un gasto: solo quien lo cargó y si todavía no hay pagos; es definitivo", async () => {
  const { data: gasto } = await cargar(ana, casa.id, beto, 3_000, { [ana.id]: 1_500, [beto.id]: 1_500 });
  assert.equal((await beto.base.rpc("borrar_gasto", { p_gasto: gasto! })).error?.message, "no_lo_cargaste");
  assert.equal((await caro.base.rpc("borrar_gasto", { p_gasto: gasto! })).error?.message, "no_existe");

  await ana.base.rpc("avisar_pago", { p_gasto: gasto! });
  assert.equal((await ana.base.rpc("borrar_gasto", { p_gasto: gasto! })).error?.message, "tiene_pagos");
  await beto.base.rpc("rechazar_pago", { p_gasto: gasto!, p_de: ana.id });

  assert.equal((await ana.base.rpc("borrar_gasto", { p_gasto: gasto! })).error, null);
  assert.deepEqual((await ana.base.from("gastos").select("id").eq("id", gasto!)).data, []);
  assert.deepEqual((await ana.base.from("partes").select("usuario_id").eq("gasto_id", gasto!)).data, []);
});

test("nadie escribe directo: ni gastos, ni partes, ni se marca un pago a mano", async () => {
  const gasto = await ana.base.from("gastos").insert({
    grupo_id: casa.id,
    descripcion: "X",
    categoria: "Otros",
    monto_centavos: 1,
    modo: "manual",
    pagado_por: ana.id,
    cargado_por: ana.id,
  });
  assert.equal(gasto.error?.code, SIN_PERMISO);
  const pago = await beto.base.from("partes").update({ estado: "confirmada" }).eq("usuario_id", beto.id);
  assert.equal(pago.error?.code, SIN_PERMISO);
  const borrar = await ana.base.from("gastos").delete().eq("grupo_id", casa.id);
  assert.equal(borrar.error?.code, SIN_PERMISO);
});

test("quien se une después ve los gastos anteriores, sin parte en ellos", async () => {
  const dani = await personaConPerfil("Dani");
  const eli = await personaConPerfil("Eli");
  const g = await grupoCon(dani);
  const { data: viejo } = await cargar(dani, g.id, dani, 1_000, { [dani.id]: 1_000 });
  await eli.base.rpc("unirse_a_grupo", { p_codigo: g.codigo });

  const ve = await eli.base.from("gastos").select("id").eq("id", viejo!);
  assert.equal(ve.data?.length, 1);
  const partes = await eli.base.from("partes").select("usuario_id").eq("gasto_id", viejo!);
  assert.deepEqual(partes.data?.map((p) => p.usuario_id), [dani.id]);
  // Los gastos nuevos ya la tienen que incluir.
  assert.equal((await cargar(dani, g.id, dani, 1_000, { [dani.id]: 1_000 })).error?.message, "partes_invalidas");
});

test("salir: solo sin nada pendiente; los gastos viejos siguen mostrando su nombre", async () => {
  const fede = await personaConPerfil("Fede", 100_000_00);
  const gabi = await personaConPerfil("Gabi", 300_000_00);
  const g = await grupoCon(fede, gabi);
  const { data: gasto } = await cargar(fede, g.id, fede, 1_000, { [fede.id]: 500, [gabi.id]: 500 });

  // Gabi le tiene que pasar a Fede, y Fede está esperando: ninguno de los dos puede irse.
  assert.equal((await gabi.base.rpc("salir_de_grupo", { p_grupo: g.id })).error?.message, "hay_pendientes");
  assert.equal((await fede.base.rpc("salir_de_grupo", { p_grupo: g.id })).error?.message, "hay_pendientes");

  await fede.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: gabi.id });
  assert.equal((await gabi.base.rpc("salir_de_grupo", { p_grupo: g.id })).error, null);

  // Gabi ya no ve el grupo ni sus gastos.
  assert.deepEqual((await gabi.base.from("grupos").select("id").eq("id", g.id)).data, []);
  assert.deepEqual((await gabi.base.from("gastos").select("id").eq("grupo_id", g.id)).data, []);
  // Fede la sigue viendo como alguien que se fue, y ahora pone el 100 %.
  const { data } = await fede.base.rpc("integrantes_de_mis_grupos");
  const delGrupo = data?.filter((i) => i.grupo_id === g.id).map((i) => [i.nombre, i.activo, i.porcentaje]);
  assert.deepEqual(delGrupo, [
    ["Fede", true, 100],
    ["Gabi", false, null],
  ]);
  assert.equal((await fede.base.from("gastos").select("id").eq("id", gasto!)).data?.length, 1);

  // Con el código vuelve a entrar.
  await gabi.base.rpc("unirse_a_grupo", { p_codigo: g.codigo });
  const vuelta = await fede.base.rpc("integrantes_de_mis_grupos");
  assert.equal(vuelta.data?.find((i) => i.nombre === "Gabi")?.activo, true);
});

test("si sale la anfitriona, pasa a quien está hace más tiempo; si sale el último, el grupo se borra", async () => {
  const hugo = await personaConPerfil("Hugo");
  const ines = await personaConPerfil("Ines");
  const juan = await personaConPerfil("Juan");
  const g = await grupoCon(hugo, ines, juan);

  await hugo.base.rpc("salir_de_grupo", { p_grupo: g.id });
  const { data } = await ines.base.from("grupos").select("anfitrion").eq("id", g.id).single();
  assert.equal(data?.anfitrion, ines.id);
  // Hugo ya no es anfitrión de nada: en el plan gratis puede crear otro grupo.
  assert.equal((await hugo.base.rpc("crear_grupo", { p_nombre: "Nuevo", p_tipo: "grupo" })).error, null);

  await ines.base.rpc("salir_de_grupo", { p_grupo: g.id });
  await juan.base.rpc("salir_de_grupo", { p_grupo: g.id });
  assert.equal(existeGrupo(g.id), false);
});

test("borrar el grupo: solo la anfitriona, y se va con todos sus gastos", async () => {
  const kari = await personaConPerfil("Kari");
  const leo = await personaConPerfil("Leo");
  const g = await grupoCon(kari, leo);
  const { data: gasto } = await cargar(leo, g.id, leo, 1_000, { [kari.id]: 500, [leo.id]: 500 });

  assert.equal((await leo.base.rpc("borrar_grupo", { p_grupo: g.id })).error?.message, "no_sos_anfitrion");
  assert.equal((await caro.base.rpc("borrar_grupo", { p_grupo: g.id })).error?.message, "no_sos_parte");
  assert.equal((await kari.base.rpc("borrar_grupo", { p_grupo: g.id })).error, null);
  assert.equal(existeGrupo(g.id), false);
  assert.deepEqual((await leo.base.from("gastos").select("id").eq("id", gasto!)).data, []);
});

test("leer los gastos: llegan todos con sus partes, aunque pasen las 1000 filas que manda Supabase", async () => {
  const dora = await personaConPerfil("Dora");
  const ema = await personaConPerfil("Ema");
  const grupo = await grupoCon(dora, ema);
  cargarMuchosGastos(grupo.id, dora, ema, 1_050);
  // Uno pagado, para ver que los pagos salen de las mismas partes.
  const { data: uno } = await ema.base.from("gastos").select("id").eq("grupo_id", grupo.id).limit(1).single();
  assert.equal((await ema.base.rpc("avisar_pago", { p_gasto: uno!.id })).error, null);

  const { gastos, pagos } = await leerGastos(ema.base);
  assert.equal(gastos.length, 1_050);
  assert.equal(new Set(gastos.map((g) => g.id)).size, 1_050);
  assert.ok(gastos.every((g) => g.partes[dora.id] === 100_00 && g.partes[ema.id] === 100_00));
  // La parte de quien pagó no es un pago: solo aparece el aviso de Ema.
  assert.deepEqual(
    pagos.map((p) => [p.gastoId, p.de, p.para, p.montoCentavos, p.estado]),
    [[uno!.id, ema.id, dora.id, 100_00, "avisado"]],
  );
  // Y cada uno sigue viendo solo lo de sus grupos.
  assert.deepEqual((await leerGastos(caro.base)).gastos.filter((g) => g.grupoId === grupo.id), []);
});
