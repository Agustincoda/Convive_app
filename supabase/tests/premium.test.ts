/**
 * Premium de punta a punta, contra la base de verdad y con un Mercado Pago de mentira: los avisos
 * van firmados igual que los reales y la «API» contesta lo que diga cada test.
 */
import assert from "node:assert/strict";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { atenderAviso } from "../../src/back/premium/avisos.ts";
import { crearPago } from "../../src/back/premium/mercado-pago.ts";
import { borrarCuenta, borrarPersonas, limpiarPremium, personaConPerfil, servidor, visitante, type Persona } from "./ayuda.ts";

const SECRETO = "secreto-de-prueba";
const TOKEN = "token-de-prueba";
const PRECIO = 5_000_00;
const SIN_PERMISO = "42501";

interface PagoFalso {
  status: string;
  transaction_amount: number;
  currency_id: string;
  external_reference: string;
}

/** Los pagos que «existen» en Mercado Pago durante el test. */
const pagos = new Map<string, PagoFalso>();
let consultas = 0;
let caido = false;

const pedir = (async (direccion: string | URL | Request, opciones?: RequestInit) => {
  consultas++;
  if (caido) throw new Error("sin conexión");
  assert.equal(new Headers(opciones?.headers).get("authorization"), `Bearer ${TOKEN}`);
  const pago = pagos.get(String(direccion).split("/v1/payments/")[1]);
  return pago ? Response.json(pago) : Response.json({}, { status: 404 });
}) as typeof fetch;

/** Manda un aviso como lo haría Mercado Pago. Con `cambios`, uno trucho. */
function avisar(pagoId: string, cambios: { secreto?: string; firma?: string | null; tipo?: string; idFirmado?: string } = {}) {
  const pedidoId = randomUUID();
  const ts = String(Date.now());
  const v1 = createHmac("sha256", cambios.secreto ?? SECRETO)
    .update(`id:${cambios.idFirmado ?? pagoId};request-id:${pedidoId};ts:${ts};`)
    .digest("hex");
  const encabezados = new Headers({ "x-request-id": pedidoId });
  const firma = cambios.firma === undefined ? `ts=${ts},v1=${v1}` : cambios.firma;
  if (firma !== null) encabezados.set("x-signature", firma);
  return atenderAviso(
    new Request(`https://convive.test/api/mercadopago?source_news=webhooks&data.id=${pagoId}&type=${cambios.tipo ?? "payment"}`, {
      method: "POST",
      headers: encabezados,
    }),
    { base: servidor, token: TOKEN, secreto: SECRETO, pedir },
  );
}

const nuevaCompra = async (p: Persona) => {
  const { data, error } = await servidor.rpc("crear_compra", { p_usuario: p.id, p_monto: PRECIO });
  assert.equal(error, null);
  return data!;
};

function pagar(compra: string, cambios: Partial<PagoFalso> = {}): string {
  const id = String(randomInt(1e9, 2e9)) + String(randomInt(1e9, 2e9));
  pagos.set(id, { status: "approved", transaction_amount: PRECIO / 100, currency_id: "ARS", external_reference: compra, ...cambios });
  return id;
}

const planDe = async (p: Persona) => (await p.base.from("perfiles").select("plan").eq("id", p.id).single()).data?.plan;
const comprasDe = async (p: Persona) =>
  (await p.base.from("compras").select("estado, pago_id, monto_centavos").order("creada_en")).data;

let ana: Persona;

before(() => {
  // Los casos para revisar a mano quedan en el registro del servidor; acá no hace falta verlos.
  console.error = () => {};
});
beforeEach(async () => {
  ana = await personaConPerfil("Ana");
  consultas = 0;
  caido = false;
});
after(async () => {
  await borrarPersonas();
  limpiarPremium();
});

test("pago aprobado: activa Premium, y el mismo aviso repetido no hace nada más", async () => {
  const pago = pagar(await nuevaCompra(ana));
  assert.equal(await planDe(ana), "gratis"); // empezar la compra no activa nada
  // Cinco avisos juntos del mismo pago, como cuando Mercado Pago reintenta.
  assert.deepEqual(await Promise.all(Array.from({ length: 5 }, () => avisar(pago))), [200, 200, 200, 200, 200]);
  assert.equal(await planDe(ana), "premium");
  assert.deepEqual(await comprasDe(ana), [{ estado: "aprobada", pago_id: pago, monto_centavos: PRECIO }]);
  assert.equal((await ana.base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" })).error, null);
  assert.equal((await ana.base.rpc("crear_grupo", { p_nombre: "Viaje", p_tipo: "grupo" })).error, null);
});

test("aviso sin firma, con firma mala o con la firma de otro pago: 401 y ni se consulta", async () => {
  const pago = pagar(await nuevaCompra(ana));
  assert.equal(await avisar(pago, { firma: null }), 401);
  assert.equal(await avisar(pago, { firma: "" }), 401);
  assert.equal(await avisar(pago, { firma: "ts=1,v1=abc" }), 401);
  assert.equal(await avisar(pago, { firma: `ts=1,v1=${"0".repeat(64)}` }), 401);
  assert.equal(await avisar(pago, { secreto: "otro-secreto" }), 401);
  assert.equal(await avisar(pago, { idFirmado: "123" }), 401);
  assert.equal(consultas, 0);
  assert.equal(await planDe(ana), "gratis");
});

test("aviso bien firmado de algo que no es un pago aprobado: no activa", async () => {
  const compra = await nuevaCompra(ana);
  for (const status of ["pending", "in_process", "rejected", "cancelled", "authorized", "in_mediation"]) {
    assert.equal(await avisar(pagar(compra, { status })), 200, status);
  }
  assert.equal(await avisar("123456"), 200); // «Simular» del panel: ese pago no existe
  assert.equal(await avisar(pagar(compra), { tipo: "merchant_order" }), 200);
  assert.equal(await planDe(ana), "gratis");
});

test("pagó otro monto, en otra moneda o no es una compra nuestra: no activa", async () => {
  const compra = await nuevaCompra(ana);
  for (const cambios of [
    { transaction_amount: 0.01 },
    { transaction_amount: PRECIO / 100 - 0.01 },
    { transaction_amount: Number.NaN },
    { currency_id: "USD" },
    { external_reference: randomUUID() },
    { external_reference: "'; drop table compras; --" },
    { external_reference: "" },
  ]) {
    assert.equal(await avisar(pagar(compra, cambios)), 200, JSON.stringify(cambios));
  }
  assert.equal(await planDe(ana), "gratis");
});

test("si Mercado Pago no contesta, pide que reintente; al reintentar, activa", async () => {
  const pago = pagar(await nuevaCompra(ana));
  caido = true;
  assert.equal(await avisar(pago), 500);
  assert.equal(await planDe(ana), "gratis");
  caido = false;
  assert.equal(await avisar(pago), 200);
  assert.equal(await planDe(ana), "premium");
});

test("se devuelve la plata: vuelve a gratis y conserva sus grupos", async () => {
  const compra = await nuevaCompra(ana);
  const pago = pagar(compra);
  await avisar(pago);
  await ana.base.rpc("crear_grupo", { p_nombre: "Casa", p_tipo: "pareja" });
  await ana.base.rpc("crear_grupo", { p_nombre: "Viaje", p_tipo: "grupo" });

  pagos.get(pago)!.status = "refunded";
  assert.equal(await avisar(pago), 200);
  assert.equal(await avisar(pago), 200);
  assert.equal(await planDe(ana), "gratis");
  assert.equal((await ana.base.from("grupos").select("id")).data?.length, 2);

  // Vuelve a pagar con el mismo link: es una compra nueva.
  await avisar(pagar(compra));
  assert.equal(await planDe(ana), "premium");
  assert.deepEqual((await comprasDe(ana))?.map((c) => c.estado), ["devuelta", "aprobada"]);
});

test("pagó dos veces: queda anotado, y devolverle una no le saca Premium", async () => {
  for (const cual of [0, 1]) {
    const p = await personaConPerfil("Beto");
    const compra = await nuevaCompra(p);
    const dos = [pagar(compra), pagar(compra)];
    for (const pago of dos) assert.equal(await avisar(pago), 200);
    assert.deepEqual((await comprasDe(p))?.map((c) => c.estado).sort(), ["aprobada", "repetida"]);
    pagos.get(dos[cual])!.status = "refunded";
    await avisar(dos[cual]);
    assert.equal(await planDe(p), "premium", `devolviendo la ${cual + 1}`);
    assert.deepEqual((await comprasDe(p))?.map((c) => c.estado).sort(), ["aprobada", "devuelta"]);
  }
});

test("dos toques en «Comprar» son una sola compra; con Premium ya no se compra", async () => {
  const [a, b] = await Promise.all([nuevaCompra(ana), nuevaCompra(ana)]);
  assert.equal(a, b);
  await avisar(pagar(a));
  const r = await servidor.rpc("crear_compra", { p_usuario: ana.id, p_monto: PRECIO });
  assert.equal(r.error?.message, "ya_premium");
});

test("con la sesión de una persona no se puede tocar nada de las compras", async () => {
  const compra = await nuevaCompra(ana);
  const beto = await personaConPerfil("Beto");
  for (const quien of [ana.base, beto.base, visitante()]) {
    const intentos = [
      await quien.rpc("crear_compra", { p_usuario: ana.id, p_monto: 1 }),
      await quien.rpc("aprobar_compra", { p_compra: compra, p_pago: "1", p_monto: PRECIO }),
      await quien.rpc("devolver_compra", { p_pago: "1" }),
      await quien.rpc("pedir_arrepentimiento", { p_mail: "a@b.com" }),
      await quien.from("compras").insert({ usuario_id: ana.id, monto_centavos: 1 }),
      await quien.from("compras").update({ estado: "aprobada", pago_id: "1" }).eq("id", compra),
      await quien.from("compras").delete().eq("id", compra),
      await quien.from("arrepentimientos").select("*"),
    ];
    for (const r of intentos) assert.equal(r.error?.code, SIN_PERMISO);
  }
  assert.equal((await ana.base.from("compras").select("id")).data?.length, 1);
  assert.deepEqual((await beto.base.from("compras").select("id")).data, []);
  assert.equal(await planDe(ana), "gratis");
});

test("ni la clave secreta puede leer ingresos o tocar las tablas directo", async () => {
  for (const r of [
    await servidor.from("perfiles").select("ingreso_centavos"),
    await servidor.from("perfiles").update({ plan: "premium" }).eq("id", ana.id),
    await servidor.from("compras").select("*"),
    await servidor.from("gastos").select("*"),
  ]) {
    assert.equal(r.error?.code, SIN_PERMISO);
  }
});

test("si borra la cuenta, un aviso que llega tarde no rompe nada", async () => {
  const pago = pagar(await nuevaCompra(ana));
  await borrarCuenta(ana);
  assert.equal(await avisar(pago), 200);
});

test("arrepentimiento: da un código, y el mismo si lo pide de nuevo", async () => {
  const mail = `${randomUUID()}@convive.test`;
  const pedirlo = async (m: string) => (await servidor.rpc("pedir_arrepentimiento", { p_mail: m, p_pago: "123" })).data;
  const [a, b] = await Promise.all([pedirlo(mail), pedirlo(mail.toUpperCase())]);
  assert.match(a!, /^ARR-[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(a, b);
  assert.notEqual((await servidor.rpc("pedir_arrepentimiento", { p_mail: "no es un mail" })).error, null);
});

test("el pago se crea con el precio exacto y solo se sigue un link de Mercado Pago", async () => {
  const compraId = randomUUID();
  const datos = { compraId, montoCentavos: 4_999_99, sitio: "https://convive.test" };
  const contestar = (init_point: unknown, status = 200) =>
    (async (_: unknown, opciones?: RequestInit) => {
      const cuerpo = JSON.parse(String(opciones?.body));
      assert.equal(cuerpo.items[0].unit_price, 4999.99);
      assert.equal(cuerpo.external_reference, compraId);
      assert.equal(cuerpo.notification_url, "https://convive.test/api/mercadopago?source_news=webhooks");
      return Response.json({ init_point }, { status });
    }) as typeof fetch;

  const bueno = "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1";
  assert.equal(await crearPago(datos, TOKEN, contestar(bueno)), bueno);
  for (const malo of ["https://sitio-malo.com/mercadopago.com.ar", "https://mercadopago.com.ar.malo.com/", "javascript:alert(1)", undefined]) {
    await assert.rejects(crearPago(datos, TOKEN, contestar(malo)), /adónde ir/, String(malo));
  }
  await assert.rejects(crearPago(datos, TOKEN, contestar(bueno, 401)), /401/);
});
