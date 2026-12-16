/**
 * Lo que Convive habla con Mercado Pago: crear el pago, leer uno y revisar que un aviso sea de ellos.
 * Se usa su API directo, con fetch: son dos pedidos y no hace falta sumar su librería.
 *
 * Cada función recibe las claves como parámetro, así los tests usan unas de mentira. (Por eso no
 * importa "server-only"; que el front no llegue hasta acá lo controla `npm run lint`.)
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.mercadopago.com";
/** Si Mercado Pago no contesta en este tiempo, se corta: la persona no queda esperando. */
const ESPERA_MS = 10_000;

/** Lo único que usamos de un pago. Mercado Pago manda mucho más (mail, documento…): no se lee ni se guarda. */
export interface Pago {
  id: string;
  estado: string;
  montoCentavos: number;
  moneda: string;
  /** El id de nuestra compra: se lo mandamos al crear el pago y vuelve igual. */
  compraId: string;
}

/**
 * ¿Este aviso lo mandó Mercado Pago? Firma cada aviso con un secreto que solo sabemos ellos y
 * nosotros; acá se arma la misma firma y se comparan. El formato es el de su documentación:
 * el encabezado trae «ts=…,v1=…» y se firma «id:…;request-id:…;ts:…;».
 */
export function firmaValida(aviso: { firma: string | null; pedidoId: string | null; pagoId: string }, secreto: string): boolean {
  const partes = new Map(
    (aviso.firma ?? "").split(",").map((parte) => {
      const [clave, ...valor] = parte.split("=");
      return [clave.trim(), valor.join("=").trim()] as const;
    }),
  );
  const ts = partes.get("ts");
  const recibida = partes.get("v1");
  if (!ts || !recibida || !secreto) return false;

  const pedido = aviso.pedidoId ? `request-id:${aviso.pedidoId};` : "";
  const texto = `id:${aviso.pagoId.toLowerCase()};${pedido}ts:${ts};`;
  const esperada = createHmac("sha256", secreto).update(texto).digest();
  const bytes = Buffer.from(recibida, "hex");
  // timingSafeEqual tarda siempre lo mismo: con un === se podría adivinar la firma midiendo el tiempo.
  return bytes.length === esperada.length && timingSafeEqual(bytes, esperada);
}

/** Crea el pago y devuelve la dirección de Mercado Pago donde la persona lo hace. */
export async function crearPago(
  datos: { compraId: string; montoCentavos: number; sitio: string },
  token: string,
  pedir: typeof fetch = fetch,
): Promise<string> {
  const enInternet = datos.sitio.startsWith("https://");
  const volver = (como: string) => `${datos.sitio}/premium/vuelta?pago=${como}`;
  const respuesta = await pedir(`${API}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(ESPERA_MS),
    body: JSON.stringify({
      items: [
        {
          id: "premium",
          title: "Convive Premium",
          quantity: 1,
          currency_id: "ARS",
          // Mercado Pago trabaja en pesos con decimales: es el único lugar donde dejan de ser centavos.
          unit_price: datos.montoCentavos / 100,
        },
      ],
      external_reference: datos.compraId,
      statement_descriptor: "CONVIVE",
      back_urls: { success: volver("listo"), pending: volver("pendiente"), failure: volver("no") },
      // En tu compu (http) Mercado Pago no acepta volver solo ni puede mandar avisos.
      ...(enInternet && {
        auto_return: "approved",
        notification_url: `${datos.sitio}/api/mercadopago?source_news=webhooks`,
      }),
    }),
  });
  if (!respuesta.ok) throw new Error(`Mercado Pago no creó el pago (${respuesta.status}).`);

  const { init_point: direccion } = (await respuesta.json()) as { init_point?: unknown };
  if (typeof direccion !== "string" || !esDeMercadoPago(direccion)) throw new Error("Mercado Pago no mandó adónde ir.");
  return direccion;
}

/** Solo se manda a la persona a una página de Mercado Pago, pase lo que pase con la respuesta. */
function esDeMercadoPago(direccion: string): boolean {
  try {
    const { protocol, hostname } = new URL(direccion);
    return protocol === "https:" && /(^|\.)mercadopago\.com(\.ar)?$/.test(hostname);
  } catch {
    return false;
  }
}

/** Lee un pago. Null si no existe; si Mercado Pago no contesta, tira un error. */
export async function leerPago(id: string, token: string, pedir: typeof fetch = fetch): Promise<Pago | null> {
  const respuesta = await pedir(`${API}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(ESPERA_MS),
    cache: "no-store",
  });
  if (respuesta.status === 404) return null;
  if (!respuesta.ok) throw new Error(`Mercado Pago no mostró el pago (${respuesta.status}).`);
  const p = (await respuesta.json()) as Record<string, unknown>;
  return {
    id,
    estado: String(p.status ?? ""),
    montoCentavos: Math.round(Number(p.transaction_amount) * 100),
    moneda: String(p.currency_id ?? ""),
    compraId: String(p.external_reference ?? ""),
  };
}
