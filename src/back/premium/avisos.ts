/**
 * Qué hace Convive cuando Mercado Pago avisa que pasó algo con un pago. Es el único camino para
 * activar Premium. Los pasos, en orden:
 *
 *   1. ¿La firma es de Mercado Pago? Si no, 401 y nada más.
 *   2. Se le pregunta a Mercado Pago cómo está ese pago. Al aviso no se le cree nada más que el número.
 *   3. Aprobado → la base revisa el monto y activa. Devuelto → vuelve a gratis.
 *
 * Mercado Pago reintenta si no le contestamos 200: se contesta 500 solo cuando sirve que pruebe de
 * nuevo. Que el mismo aviso llegue dos veces no hace nada (lo garantiza la base).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/tipos.ts";
import { firmaValida, leerPago } from "./mercado-pago.ts";

interface Dependencias {
  /** Conexión con la clave secreta: solo puede llamar a las funciones de Premium. */
  base: SupabaseClient<Database>;
  token: string;
  secreto: string;
  pedir?: typeof fetch;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Devuelve el código con el que hay que contestarle a Mercado Pago. */
export async function atenderAviso(pedido: Request, { base, token, secreto, pedir }: Dependencias): Promise<number> {
  const parametros = new URL(pedido.url).searchParams;
  const pagoId = parametros.get("data.id") ?? "";
  const firma = { firma: pedido.headers.get("x-signature"), pedidoId: pedido.headers.get("x-request-id"), pagoId };
  if (!firmaValida(firma, secreto)) return 401;

  // Avisan también de otras cosas (reclamos, órdenes). Solo interesan los pagos.
  if (parametros.get("type") !== "payment" || !/^[0-9]{1,30}$/.test(pagoId)) return 200;

  try {
    const pago = await leerPago(pagoId, token, pedir);
    // No existe (el botón «Simular» del panel manda uno inventado) o no es una compra de Convive.
    if (!pago || !UUID.test(pago.compraId)) return 200;

    if (pago.estado === "approved") {
      if (pago.moneda !== "ARS" || !Number.isSafeInteger(pago.montoCentavos)) return 200;
      const { data, error } = await base.rpc("aprobar_compra", {
        p_compra: pago.compraId,
        p_pago: pago.id,
        p_monto: pago.montoCentavos,
      });
      if (error) throw error;
      // Estos tres los tiene que mirar una persona: hay plata cobrada que no activó nada.
      if (data === "repetida" || data === "monto_distinto" || data === "no_existe") {
        console.error(`Premium: revisar el pago ${pago.id} en Mercado Pago (${data}).`);
      }
    } else if (pago.estado === "refunded" || pago.estado === "charged_back") {
      const { error } = await base.rpc("devolver_compra", { p_pago: pago.id });
      if (error) throw error;
    }
    return 200;
  } catch (e) {
    console.error(`Premium: no se pudo atender el aviso del pago ${pagoId}.`, e instanceof Error ? e.message : e);
    return 500;
  }
}
