/**
 * Dos personas haciendo algo en el mismo instante. Cada caso se repite varias veces porque el
 * problema, si lo hay, solo aparece cuando los pedidos se cruzan.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { borrarPersonas, existeGrupo, personaConPerfil, type Persona } from "./ayuda.ts";

const VECES = 25;

let ana: Persona;
let beto: Persona;
let caro: Persona;

/** Grupo de Ana (anfitriona) con Beto y Caro, en ese orden. */
async function grupoDeTres() {
  const { data: id, error } = await ana.base.rpc("crear_grupo", { p_nombre: "Grupo", p_tipo: "grupo" });
  assert.equal(error, null);
  const { data } = await ana.base.from("grupos").select("id, codigo").eq("id", id!).single();
  for (const p of [beto, caro]) await p.base.rpc("unirse_a_grupo", { p_codigo: data!.codigo });
  return data!;
}

/** Un gasto que pagó Caro, en partes iguales entre quienes se pasen. */
const cargar = (grupo: string, ...personas: Persona[]) =>
  caro.base.rpc("cargar_gasto", {
    p_grupo: grupo,
    p_descripcion: "Luz",
    p_categoria: "Servicios",
    p_monto: 100 * personas.length,
    p_pagado_por: caro.id,
    p_modo: "manual",
    p_partes: Object.fromEntries(personas.map((p) => [p.id, 100])),
  });

before(async () => {
  ana = await personaConPerfil("Ana");
  beto = await personaConPerfil("Beto");
  caro = await personaConPerfil("Caro");
});

after(borrarPersonas);

test("salen a la vez quien administra y quien seguía: administra alguien que está", async () => {
  for (let i = 0; i < VECES; i++) {
    const grupo = await grupoDeTres();
    await Promise.all([ana, beto].map((p) => p.base.rpc("salir_de_grupo", { p_grupo: grupo.id })));
    const { data } = await caro.base.from("grupos").select("anfitrion").eq("id", grupo.id).single();
    assert.equal(data?.anfitrion, caro.id, `vuelta ${i + 1}`);
    assert.equal((await caro.base.rpc("borrar_grupo", { p_grupo: grupo.id })).error, null);
  }
});

test("salen todos a la vez: el grupo no queda vacío", async () => {
  for (let i = 0; i < 8; i++) {
    const grupo = await grupoDeTres();
    await Promise.all([ana, beto, caro].map((p) => p.base.rpc("salir_de_grupo", { p_grupo: grupo.id })));
    assert.equal(existeGrupo(grupo.id), false, `vuelta ${i + 1}`);
  }
});

test("alguien sale justo cuando le cargan un gasto: no queda afuera con una parte pendiente", async () => {
  for (let i = 0; i < VECES; i++) {
    const grupo = await grupoDeTres();
    const [gasto, salida] = await Promise.all([
      cargar(grupo.id, ana, beto, caro),
      beto.base.rpc("salir_de_grupo", { p_grupo: grupo.id }),
    ]);
    // Gana uno de los dos: o el gasto se cargó y Beto sigue, o Beto salió y el gasto no entró.
    assert.equal(Boolean(gasto.error) !== Boolean(salida.error), true, `vuelta ${i + 1}`);
    assert.equal((await ana.base.rpc("borrar_grupo", { p_grupo: grupo.id })).error, null);
  }
});

test("alguien avisa que pagó justo cuando borran el gasto: no se pierde el aviso", async () => {
  const grupo = await grupoDeTres();
  for (let i = 0; i < VECES; i++) {
    const { data: gasto } = await cargar(grupo.id, ana, beto, caro);
    const [borrado, aviso] = await Promise.all([
      caro.base.rpc("borrar_gasto", { p_gasto: gasto! }),
      beto.base.rpc("avisar_pago", { p_gasto: gasto! }),
    ]);
    assert.equal(Boolean(borrado.error) !== Boolean(aviso.error), true, `vuelta ${i + 1}`);
  }
  assert.equal((await ana.base.rpc("borrar_grupo", { p_grupo: grupo.id })).error, null);
});

test("quien pagó confirma justo cuando borran el gasto: no dice que salió bien si ya no está", async () => {
  const grupo = await grupoDeTres();
  for (let i = 0; i < VECES; i++) {
    // Lo carga Ana y lo pagó Caro: así lo borra una y lo confirma la otra.
    const { data: gasto, error } = await ana.base.rpc("cargar_gasto", {
      p_grupo: grupo.id,
      p_descripcion: "Luz",
      p_categoria: "Servicios",
      p_monto: 300,
      p_pagado_por: caro.id,
      p_modo: "igualitario",
      p_partes: { [ana.id]: 100, [beto.id]: 100, [caro.id]: 100 },
    });
    assert.equal(error, null);
    const [borrado, confirmado] = await Promise.all([
      ana.base.rpc("borrar_gasto", { p_gasto: gasto! }),
      caro.base.rpc("confirmar_pago", { p_gasto: gasto!, p_de: beto.id }),
    ]);
    assert.equal(Boolean(borrado.error) !== Boolean(confirmado.error), true, `vuelta ${i + 1}`);
  }
  assert.equal((await ana.base.rpc("borrar_grupo", { p_grupo: grupo.id })).error, null);
});
