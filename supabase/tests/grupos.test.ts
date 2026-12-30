/**
 * Grupos e invitaciones, probados contra la base de verdad. Cada test hace lo que podría
 * hacer alguien con su propia sesión, sin pasar por la pantalla.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  borrarCuenta,
  borrarPersonas,
  existeGrupo,
  hacerPremium,
  nuevaPersona,
  personaConPerfil,
  visitante,
  type Persona,
} from "./ayuda.ts";

const SIN_PERMISO = "42501";

let ana: Persona; // crea «Casa»
let beto: Persona; // se une a «Casa»
let caro: Persona; // de afuera
let casa: { id: string; codigo: string };

const crear = (p: Persona, nombre: string, tipo: "pareja" | "grupo" = "pareja") =>
  p.base.rpc("crear_grupo", { p_nombre: nombre, p_tipo: tipo });

before(async () => {
  ana = await personaConPerfil("Ana", 900_000_00);
  beto = await personaConPerfil("Beto", 600_000_00);
  caro = await personaConPerfil("Caro", 500_000_00);
  const r = await crear(ana, "Casa");
  assert.equal(r.error, null);
  const g = await ana.base.from("grupos").select("id, codigo").single();
  assert.ok(g.data);
  casa = g.data;
  const u = await beto.base.rpc("unirse_a_grupo", { p_codigo: casa.codigo });
  assert.equal(u.data, casa.id);
});

after(borrarPersonas);

test("quien crea el grupo queda adentro y recibe un código de 8 caracteres", async () => {
  assert.match(casa.codigo, /^[A-HJ-NP-Z2-9]{8}$/);
  const { data } = await ana.base.rpc("integrantes_de_mis_grupos");
  assert.deepEqual(data?.map((i) => i.nombre), ["Ana", "Beto"]);
});

test("los de adentro ven nombre, alias y porcentaje; nunca el ingreso", async () => {
  const { data } = await beto.base.rpc("integrantes_de_mis_grupos");
  const ana_ = data?.find((i) => i.nombre === "Ana");
  assert.equal(ana_?.alias, "ana.mp");
  assert.equal(ana_?.porcentaje, 60);
  assert.equal(ana_?.tiene_ingreso, true);
  assert.ok(!JSON.stringify(data).includes("90000000"));
  // Y el perfil de Ana sigue cerrado para Beto, aunque compartan grupo.
  const perfil = await beto.base.from("perfiles").select("ingreso_centavos").eq("id", ana.id);
  assert.deepEqual(perfil.data, []);
});

test("los de afuera no ven el grupo ni quiénes están", async () => {
  const grupos = await caro.base.from("grupos").select("*");
  assert.deepEqual(grupos.data, []);
  const porId = await caro.base.from("grupos").select("*").eq("id", casa.id);
  assert.deepEqual(porId.data, []);
  const integrantes = await caro.base.rpc("integrantes_de_mis_grupos");
  assert.deepEqual(integrantes.data, []);
  const tabla = await caro.base.from("integrantes").select("*");
  assert.equal(tabla.error?.code, SIN_PERMISO);
});

test("con el código se ve solo el nombre del grupo y quién invita, antes de unirse", async () => {
  const { data } = await caro.base.rpc("ver_invitacion", { p_codigo: casa.codigo.toLowerCase() });
  assert.deepEqual(data, [{ nombre: "Casa", tipo: "pareja", invita: "Ana", grupo_id: null }]);
  // Mirar la invitación no te suma.
  const grupos = await caro.base.from("grupos").select("id");
  assert.deepEqual(grupos.data, []);
  // A quien ya es parte le da el id, para llevarlo directo al grupo.
  const deBeto = await beto.base.rpc("ver_invitacion", { p_codigo: casa.codigo });
  assert.equal(deBeto.data?.[0].grupo_id, casa.id);
});

test("un código que no existe no muestra nada y no deja unirse", async () => {
  const ver = await caro.base.rpc("ver_invitacion", { p_codigo: "ZZZZZZZZ" });
  assert.deepEqual(ver.data, []);
  const unirse = await caro.base.rpc("unirse_a_grupo", { p_codigo: "ZZZZZZZZ" });
  assert.equal(unirse.error?.message, "codigo_invalido");
});

test("unirse dos veces no duplica, y acepta el código con espacios o guion", async () => {
  const conGuion = `${casa.codigo.slice(0, 4)}-${casa.codigo.slice(4)} `;
  const r = await beto.base.rpc("unirse_a_grupo", { p_codigo: conGuion });
  assert.equal(r.data, casa.id);
  const { data } = await beto.base.rpc("integrantes_de_mis_grupos");
  assert.equal(data?.filter((i) => i.nombre === "Beto").length, 1);
});

test("plan gratis: un grupo creado; unirse a otros no tiene límite", async () => {
  const segundo = await crear(ana, "Viaje", "grupo");
  assert.equal(segundo.error?.message, "limite_de_grupos");
  // Beto ya está en «Casa» y igual puede crear el suyo.
  const deBeto = await crear(beto, "Fútbol", "grupo");
  assert.equal(deBeto.error, null);
  const unirse = await ana.base.rpc("unirse_a_grupo", {
    p_codigo: (await beto.base.from("grupos").select("codigo").eq("id", deBeto.data!).single()).data!.codigo,
  });
  assert.equal(unirse.error, null);
});

test("plan gratis: heredar un grupo no gasta el lugar; dejar el propio lo libera", async () => {
  const [hugo, ines] = [await personaConPerfil("Hugo"), await personaConPerfil("Ines")];
  const { data: id } = await crear(hugo, "Depto", "grupo");
  const { data: g } = await hugo.base.from("grupos").select("codigo, creado_por").eq("id", id!).single();
  assert.equal(g!.creado_por, hugo.id);
  await ines.base.rpc("unirse_a_grupo", { p_codigo: g!.codigo });
  assert.equal((await hugo.base.rpc("salir_de_grupo", { p_grupo: id! })).error, null);

  const heredado = await ines.base.from("grupos").select("anfitrion, creado_por").eq("id", id!).single();
  assert.deepEqual(heredado.data, { anfitrion: ines.id, creado_por: hugo.id });
  assert.equal((await crear(ines, "El mío")).error, null);
  assert.equal((await crear(ines, "Otro más")).error?.message, "limite_de_grupos");
  assert.equal((await crear(hugo, "Uno nuevo")).error, null);
});

test("dos pedidos a la vez no pasan el límite del plan gratis", async () => {
  const dani = await personaConPerfil("Dani");
  const r = await Promise.all([crear(dani, "Uno"), crear(dani, "Dos"), crear(dani, "Tres")]);
  assert.equal(r.filter((x) => x.error === null).length, 1);
});

test("con Premium se pueden crear más grupos", async () => {
  const eli = await personaConPerfil("Eli");
  hacerPremium(eli);
  assert.equal((await crear(eli, "Casa")).error, null);
  assert.equal((await crear(eli, "Viaje", "grupo")).error, null);
});

test("si alguien no cargó su ingreso, no hay porcentajes para nadie", async () => {
  const fede = await personaConPerfil("Fede", null);
  const { data: id } = await crear(fede, "Depto");
  const { data: g } = await fede.base.from("grupos").select("codigo").eq("id", id!).single();
  await caro.base.rpc("unirse_a_grupo", { p_codigo: g!.codigo });
  const { data } = await caro.base.rpc("integrantes_de_mis_grupos");
  const depto = data?.filter((i) => i.grupo_id === id);
  assert.deepEqual(depto?.map((i) => [i.nombre, i.tiene_ingreso, i.porcentaje]), [
    ["Fede", false, null],
    ["Caro", true, null],
  ]);
});

test("nadie escribe directo en las tablas: ni crear grupos, ni sumarse, ni cambiar el código", async () => {
  const grupo = await caro.base.from("grupos").insert({ nombre: "Trucho", tipo: "grupo", codigo: "ABCDEFGH" });
  assert.equal(grupo.error?.code, SIN_PERMISO);
  const meterse = await caro.base.from("integrantes").insert({ grupo_id: casa.id, usuario_id: caro.id });
  assert.equal(meterse.error?.code, SIN_PERMISO);
  const codigo = await ana.base.from("grupos").update({ codigo: "ABCDEFGH" }).eq("id", casa.id);
  assert.equal(codigo.error?.code, SIN_PERMISO);
  const borrar = await ana.base.from("grupos").delete().eq("id", casa.id);
  assert.equal(borrar.error?.code, SIN_PERMISO);
});

test("datos inválidos: nombre vacío, tipo inventado", async () => {
  const gabi = await personaConPerfil("Gabi");
  assert.ok((await crear(gabi, "")).error);
  assert.ok((await gabi.base.rpc("crear_grupo", { p_nombre: "X", p_tipo: "trucho" as "grupo" })).error);
  // Ninguno contó para el límite.
  assert.equal((await crear(gabi, "Casa")).error, null);
});

test("sin sesión o sin perfil no se crea ni se une a nada", async () => {
  const anonimo = visitante();
  assert.equal((await anonimo.rpc("crear_grupo", { p_nombre: "X", p_tipo: "grupo" })).error?.code, SIN_PERMISO);
  assert.equal((await anonimo.rpc("unirse_a_grupo", { p_codigo: casa.codigo })).error?.code, SIN_PERMISO);
  assert.equal((await anonimo.rpc("ver_invitacion", { p_codigo: casa.codigo })).error?.code, SIN_PERMISO);
  const sinPerfil = await nuevaPersona();
  assert.equal((await sinPerfil.base.rpc("unirse_a_grupo", { p_codigo: casa.codigo })).error?.message, "sin_perfil");
  assert.equal((await crear(sinPerfil, "X")).error?.message, "sin_perfil");
});

test("si la última persona borra su cuenta, el grupo se borra; si quedan otros, sigue", async () => {
  const hugo = await personaConPerfil("Hugo");
  const ines = await personaConPerfil("Ines");
  const { data: solo } = await crear(hugo, "Solo");
  const { data: compartido } = await crear(ines, "Compartido");
  const { data: g } = await ines.base.from("grupos").select("codigo").eq("id", compartido!).single();
  await hugo.base.rpc("unirse_a_grupo", { p_codigo: g!.codigo });

  await borrarCuenta(hugo);
  assert.equal(existeGrupo(solo!), false);
  assert.equal(existeGrupo(compartido!), true);
  const { data } = await ines.base.rpc("integrantes_de_mis_grupos");
  assert.deepEqual(data?.filter((i) => i.grupo_id === compartido).map((i) => i.nombre), ["Ines"]);
});
