/**
 * Privacidad de los perfiles, probada contra la base de verdad.
 * Cada test hace lo que podría hacer alguien con su propia sesión y sin pasar por la pantalla.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { borrarPersonas, nuevaPersona, visitante, type Persona } from "./ayuda.ts";

let ana: Persona;
let beto: Persona;

/** 42501 es el código de Postgres para «no tenés permiso». */
const SIN_PERMISO = "42501";
/** 23514: el dato no cumple una regla (check) de la tabla. */
const DATO_INVALIDO = "23514";

before(async () => {
  ana = await nuevaPersona();
  beto = await nuevaPersona();
  const a = await ana.base
    .from("perfiles")
    .insert({ id: ana.id, nombre: "Ana", ingreso_centavos: 900_000_00, alias: "ana.mp" });
  assert.equal(a.error, null);
  const b = await beto.base.from("perfiles").insert({ id: beto.id, nombre: "Beto", ingreso_centavos: 600_000_00 });
  assert.equal(b.error, null);
});

after(borrarPersonas);

const perfilDe = (p: Persona) => p.base.from("perfiles").select("*").eq("id", p.id).single();

test("el perfil nuevo arranca gratis, en pesos y sin el tutorial visto", async () => {
  const { data } = await perfilDe(ana);
  assert.equal(data?.nombre, "Ana");
  assert.equal(data?.ingreso_centavos, 900_000_00);
  assert.equal(data?.plan, "gratis");
  assert.equal(data?.moneda, "ARS");
  assert.equal(data?.tutorial_visto, false);
});

test("cada uno lee solo su perfil, aunque pida todos o el de otra persona", async () => {
  const todos = await beto.base.from("perfiles").select("*");
  assert.deepEqual(todos.data?.map((p) => p.id), [beto.id]);
  const elDeAna = await beto.base.from("perfiles").select("ingreso_centavos").eq("id", ana.id);
  assert.deepEqual(elDeAna.data, []);
});

test("no se puede averiguar un ingreso filtrando por monto", async () => {
  const r = await beto.base.from("perfiles").select("id").gt("ingreso_centavos", 800_000_00);
  assert.deepEqual(r.data, []);
});

test("sin sesión no se lee ni se escribe nada", async () => {
  const lectura = await visitante().from("perfiles").select("*");
  assert.equal(lectura.error?.code, SIN_PERMISO);
  const escritura = await visitante().from("perfiles").insert({ id: ana.id, nombre: "X" });
  assert.equal(escritura.error?.code, SIN_PERMISO);
});

test("nadie edita el perfil de otra persona", async () => {
  const r = await beto.base.from("perfiles").update({ alias: "beto.se.lo.queda" }).eq("id", ana.id).select();
  assert.deepEqual(r.data, []);
  assert.equal((await perfilDe(ana)).data?.alias, "ana.mp");
});

test("nadie crea un perfil a nombre de otra persona", async () => {
  const caro = await nuevaPersona();
  const r = await beto.base.from("perfiles").insert({ id: caro.id, nombre: "Falso" });
  assert.equal(r.error?.code, SIN_PERMISO);
});

test("nadie se regala Premium: ni al crear el perfil ni al editarlo", async () => {
  const caro = await nuevaPersona();
  const alCrear = await caro.base.from("perfiles").insert({ id: caro.id, nombre: "Caro", plan: "premium" });
  assert.equal(alCrear.error?.code, SIN_PERMISO);
  const alEditar = await ana.base.from("perfiles").update({ plan: "premium" }).eq("id", ana.id);
  assert.equal(alEditar.error?.code, SIN_PERMISO);
  assert.equal((await perfilDe(ana)).data?.plan, "gratis");
});

test("cada uno edita sus datos y marca el tutorial", async () => {
  const r = await beto.base
    .from("perfiles")
    .update({ nombre: "Alberto", ingreso_centavos: null, alias: "beto.mp", tutorial_visto: true })
    .eq("id", beto.id);
  assert.equal(r.error, null);
  const { data } = await perfilDe(beto);
  assert.equal(data?.nombre, "Alberto");
  assert.equal(data?.ingreso_centavos, null);
  assert.equal(data?.tutorial_visto, true);
});

test("la base rechaza datos que no sirven", async () => {
  const cambiar = (cambios: { nombre?: string; ingreso_centavos?: number; alias?: string }) =>
    ana.base.from("perfiles").update(cambios).eq("id", ana.id);
  assert.equal((await cambiar({ nombre: "" })).error?.code, DATO_INVALIDO);
  assert.equal((await cambiar({ ingreso_centavos: 0 })).error?.code, DATO_INVALIDO);
  assert.equal((await cambiar({ ingreso_centavos: -5 })).error?.code, DATO_INVALIDO);
  assert.equal((await cambiar({ alias: "a".repeat(61) })).error?.code, DATO_INVALIDO);
  // Medio centavo no entra: la columna es entera.
  assert.notEqual((await cambiar({ ingreso_centavos: 1000.5 })).error, null);
});

test("nadie borra perfiles, ni el propio", async () => {
  const r = await ana.base.from("perfiles").delete().eq("id", ana.id);
  assert.equal(r.error?.code, SIN_PERMISO);
});
