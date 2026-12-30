/**
 * Lo que la base controla sola, aunque la llamen sin pasar por la app: el historial del plan gratis
 * y que el reparto de un gasto coincida con su etiqueta.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { leerGastos } from "../../src/back/lecturas/gastos.ts";
import { repartir } from "../../src/reglas/reparto.ts";
import { borrarPersonas, hacerPremium, personaConPerfil, type Persona } from "./ayuda.ts";

let ana: Persona; // gana 900.000
let beto: Persona; // gana 600.000
let casa: string;
let codigo: string;

before(async () => {
  ana = await personaConPerfil("Ana", 900_000_00);
  beto = await personaConPerfil("Beto", 600_000_00);
  casa = (await ana.base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" })).data!;
  codigo = (await ana.base.from("grupos").select("codigo").eq("id", casa).single()).data!.codigo;
  assert.equal((await beto.base.rpc("unirse_a_grupo", { p_codigo: codigo })).error, null);
});
after(borrarPersonas);

const cargar = (monto: number, modo: "proporcional" | "igualitario" | "manual", partes: Record<string, number>, descripcion = "Luz") =>
  ana.base.rpc("cargar_gasto", {
    p_grupo: casa, p_descripcion: descripcion, p_categoria: "Otros", p_monto: monto, p_pagado_por: ana.id, p_modo: modo, p_partes: partes,
  });

test("plan gratis: la base manda los pendientes y los últimos 10 saldados; con Premium, todos", async () => {
  const ids: string[] = [];
  for (let i = 1; i <= 13; i++) {
    const { data, error } = await cargar(200, "igualitario", { [ana.id]: 100, [beto.id]: 100 }, `Gasto ${i}`);
    assert.equal(error, null);
    ids.push(data!);
  }
  await cargar(200, "igualitario", { [ana.id]: 100, [beto.id]: 100 }, "Pendiente");
  // Se saldan al revés de como se cargaron: el 13, el 12 y el 11 son los más viejos en saldarse.
  for (const id of ids.toReversed()) assert.equal((await ana.base.rpc("confirmar_pago", { p_gasto: id, p_de: beto.id })).error, null);

  const esperados = [...Array.from({ length: 10 }, (_, i) => `Gasto ${i + 1}`), "Pendiente"].sort();
  for (const p of [ana, beto]) {
    assert.deepEqual((await leerGastos(p.base)).gastos.map((g) => g.descripcion).sort(), esperados);
    assert.deepEqual((await p.base.rpc("saldados_ocultos")).data, [{ grupo_id: casa, cantidad: 3 }]);
    // Pidiéndolos por su id, tampoco: ni el gasto ni sus partes.
    assert.deepEqual((await p.base.from("gastos").select("id").in("id", ids.slice(10))).data, []);
    assert.deepEqual((await p.base.from("partes").select("gasto_id").in("gasto_id", ids.slice(10))).data, []);
  }

  hacerPremium(beto);
  assert.equal((await leerGastos(beto.base)).gastos.length, 14);
  assert.deepEqual((await beto.base.rpc("saldados_ocultos")).data, []);
  assert.equal((await leerGastos(ana.base)).gastos.length, 11, "el Premium de Beto no cambia lo que ve Ana");
});

test("el reparto tiene que coincidir con su etiqueta", async () => {
  const a = ana.id;
  const b = beto.id;
  const mensaje = async (r: ReturnType<typeof cargar>) => (await r).error?.message;
  // Ana gana 900 y Beto 600: de $ 10 le tocan 6 y 4.
  assert.equal(await mensaje(cargar(1_000, "proporcional", { [a]: 600, [b]: 400 })), undefined);
  assert.equal(await mensaje(cargar(1_000, "proporcional", { [a]: 0, [b]: 1_000 })), "reparto_no_coincide");
  assert.equal(await mensaje(cargar(1_000, "proporcional", { [a]: 500, [b]: 500 })), "reparto_no_coincide");
  // Partes iguales con un centavo que no se puede dividir.
  assert.equal(await mensaje(cargar(1_001, "igualitario", { [a]: 501, [b]: 500 })), undefined);
  assert.equal(await mensaje(cargar(1_000, "igualitario", { [a]: 0, [b]: 1_000 })), "reparto_no_coincide");
  // A mano vale cualquier división que sume.
  assert.equal(await mensaje(cargar(1_000, "manual", { [a]: 0, [b]: 1_000 })), undefined);
});

test("los repartos que calcula la app siempre pasan el control, con ingresos y montos raros", async () => {
  const dani = await personaConPerfil("Dani", 1);
  const eli = await personaConPerfil("Eli", 333_333_33);
  for (const p of [dani, eli]) await p.base.rpc("unirse_a_grupo", { p_codigo: codigo });
  const { data } = await ana.base.rpc("integrantes_de_mis_grupos");
  const pesos = Object.fromEntries(data!.map((i) => [i.usuario_id, i.porcentaje]));
  const iguales = Object.fromEntries(data!.map((i) => [i.usuario_id, 1]));
  const montos = [1, 2, 3, 7, 99, 100_01, 999_999_99, 123_456_789_01, ...Array.from({ length: 40 }, () => 1 + Math.floor(Math.random() * 1e10))];
  for (const monto of montos) {
    assert.equal((await cargar(monto, "proporcional", repartir(monto, pesos))).error, null, `proporcional ${monto}`);
    assert.equal((await cargar(monto, "igualitario", repartir(monto, iguales))).error, null, `igualitario ${monto}`);
  }
  // Si a alguien le falta el ingreso, no hay reparto según ingresos.
  await eli.base.from("perfiles").update({ ingreso_centavos: null }).eq("id", eli.id);
  assert.equal((await cargar(1_000, "proporcional", repartir(1_000, pesos))).error?.message, "reparto_no_coincide");
});
