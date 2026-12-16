"use server";

/**
 * Premium: empezar la compra y el botón de arrepentimiento.
 *
 * Una acción del servidor la puede llamar cualquiera sin pasar por la pantalla: por eso el precio
 * sale de la configuración y quién compra, de la sesión. Acá no se activa nada: Premium se activa
 * en back/premium/avisos.ts, cuando Mercado Pago confirma el pago.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { configuracionPremium } from "@/back/premium/configuracion";
import { crearPago } from "@/back/premium/mercado-pago";
import { conectarConClaveSecreta } from "@/back/supabase/con-clave-secreta";
import { validarArrepentimiento, type DatosArrepentimiento } from "@/reglas/modelo";
import { conSesion, revisar, type Resultado } from "./comun";

const NO_SE_PUDO = "No pudimos conectar con Mercado Pago. No se cobró nada. Probá de nuevo en un rato.";

/** Anota la compra y lleva a la persona a pagar a Mercado Pago. */
export async function comprarPremium(): Promise<Resultado> {
  const config = configuracionPremium();
  if (!config) return { ok: false, error: "Todavía no se puede comprar." };
  const { id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };

  const base = conectarConClaveSecreta(config.claveSecretaBase);
  const { data: compraId, error } = await base.rpc("crear_compra", { p_usuario: id, p_monto: config.precioCentavos });
  if (error?.message === "ya_premium") {
    revalidatePath("/", "layout");
    return { ok: false, error: "Ya tenés Premium." };
  }
  if (error || !compraId) return { ok: false, error: NO_SE_PUDO };

  let direccion;
  try {
    direccion = await crearPago(
      { compraId, montoCentavos: config.precioCentavos, sitio: config.sitio },
      config.tokenMercadoPago,
    );
  } catch (e) {
    console.error("Premium:", e instanceof Error ? e.message : e);
    return { ok: false, error: NO_SE_PUDO };
  }
  redirect(direccion); // avisa tirando un error: por eso va fuera del try
}

/** Botón de arrepentimiento. No pide sesión: la ley no deja exigir una cuenta para pedirlo. */
export async function pedirArrepentimiento(entrada: DatosArrepentimiento): Promise<Resultado<{ codigo: string }>> {
  const noSePudo = { ok: false, error: "No pudimos registrar tu pedido. Probá de nuevo en un rato." } as const;
  const config = configuracionPremium();
  if (!config) return noSePudo;
  const r = revisar(validarArrepentimiento, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { data, error } = await conectarConClaveSecreta(config.claveSecretaBase).rpc("pedir_arrepentimiento", {
    p_mail: r.datos.mail,
    p_pago: r.datos.pago || undefined,
  });
  return error || !data ? noSePudo : { ok: true, codigo: data };
}
