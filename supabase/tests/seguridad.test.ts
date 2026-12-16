/**
 * Textos maliciosos, mandados directo a la base con la sesión de una persona y sin pasar por la app.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { borrarPersonas, personaConPerfil, type Persona } from "./ayuda.ts";

const DATO_INVALIDO = "23514";

/** Intentos clásicos de inyección de SQL, de HTML y de filtros de la API de Supabase. */
const ATAQUES = [
  "'; drop table perfiles; --",
  "x' or '1'='1",
  "x',plan='premium",
  '"); delete from gastos; --',
  "<img src=x onerror=alert(1)>",
  "$$; select 1; $$",
  "id.neq.0,plan.eq.premium",
  "\\'; commit; --",
];

let ana: Persona;
let beto: Persona;

before(async () => {
  ana = await personaConPerfil("Ana", 900_000_00);
  beto = await personaConPerfil("Beto", 600_000_00);
});

after(borrarPersonas);

test("inyección por el nombre: se guarda como texto y no cambia nada más", async () => {
  for (const nombre of ATAQUES) {
    const r = await ana.base.from("perfiles").update({ nombre }).eq("id", ana.id).select("nombre, plan");
    assert.deepEqual(r.data, [{ nombre, plan: "gratis" }], nombre);
  }
  // El perfil de al lado sigue ahí, como estaba.
  const { data } = await beto.base.from("perfiles").select("nombre, ingreso_centavos, plan");
  assert.deepEqual(data, [{ nombre: "Beto", ingreso_centavos: 600_000_00, plan: "gratis" }]);
});

test("inyección por el grupo, el gasto y los códigos: es texto, o se rechaza", async () => {
  const { data: grupo, error } = await ana.base.rpc("crear_grupo", { p_nombre: ATAQUES[0], p_tipo: "grupo" });
  assert.equal(error, null);
  const cargar = (descripcion: string) =>
    ana.base.rpc("cargar_gasto", {
      p_grupo: grupo!,
      p_descripcion: descripcion,
      p_categoria: "Otros",
      p_monto: 100,
      p_pagado_por: ana.id,
      p_modo: "manual",
      p_partes: { [ana.id]: 100 },
    });
  for (const descripcion of ATAQUES) {
    assert.equal((await cargar(descripcion)).error, null, descripcion);
    assert.equal((await beto.base.rpc("unirse_a_grupo", { p_codigo: descripcion })).error?.message, "codigo_invalido");
    assert.deepEqual((await beto.base.rpc("ver_invitacion", { p_codigo: descripcion })).data, []);
    // Donde va un id no entra otra cosa.
    assert.notEqual((await beto.base.rpc("borrar_gasto", { p_gasto: descripcion })).error, null);
    assert.notEqual((await beto.base.from("gastos").select("id").eq("id", descripcion)).error, null);
  }
  const { data: guardados } = await ana.base.from("gastos").select("descripcion").order("fecha");
  assert.deepEqual(guardados?.map((g) => g.descripcion), ATAQUES);
  assert.deepEqual((await beto.base.from("gastos").select("id")).data, []);
});

test("la base no acepta caracteres invisibles ni alias que no son alias", async () => {
  const cambiar = (cambios: { nombre?: string; alias?: string }) =>
    ana.base.from("perfiles").update(cambios).eq("id", ana.id);
  for (const nombre of ["Ju\u200Bli", "\u202EiluJ", "Ana\nMaría", "Ana\u0007"]) {
    assert.equal((await cambiar({ nombre })).error?.code, DATO_INVALIDO, JSON.stringify(nombre));
  }
  for (const alias of ["corto", "http://sitio.com/x", "transferime a otro", "1".repeat(21), "alias.valido\n"]) {
    assert.equal((await cambiar({ alias })).error?.code, DATO_INVALIDO, JSON.stringify(alias));
  }
  for (const alias of ["", "ana.casa.mp", "0000003100012345678901"]) {
    assert.equal((await cambiar({ alias })).error, null, alias);
  }
  for (const nombre of ["O'Brien", "Ñandú", "Casa <3", "Familia 👨‍👩‍👧"]) {
    assert.equal((await cambiar({ nombre })).error, null, nombre);
  }
});
