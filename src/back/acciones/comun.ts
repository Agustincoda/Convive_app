import "server-only";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { conectar } from "@/back/supabase/servidor";

/**
 * Lo que comparten todas las acciones: saber quién llama y traducir los errores de la base.
 *
 * No lleva "use server" a propósito: en un archivo con esa marca, cada función exportada se puede
 * llamar desde internet. Estas son internas (como los métodos protected de una clase base en Java).
 */

/** En producción Next oculta los errores que se tiran; por eso el mensaje vuelve como dato. */
export type Resultado<Dato = object> = ({ ok: true } & Dato) | { ok: false; error: string };

const SIN_SESION = "Se cerró tu sesión. Volvé a entrar.";
export const NO_SE_GUARDO = "No pudimos guardar los cambios. Probá de nuevo en un rato.";

/** Quién llama. Si no se sabe (`id` null), `motivo` es el mensaje para la pantalla. */
export async function conSesion() {
  const supabase = await conectar();
  const { data, error } = await supabase.auth.getClaims();
  // Que Supabase no conteste no quiere decir que se haya cerrado la sesión.
  const motivo = isAuthRetryableFetchError(error) ? NO_SE_GUARDO : SIN_SESION;
  return { supabase, id: data?.claims.sub ?? null, motivo };
}

/**
 * El mensaje de una regla que no se cumplió. Un TypeError no es una regla: es que llegó algo con
 * otra forma (alguien llamó a la acción a mano) y su texto técnico no se muestra.
 */
export function mensajeDe(e: unknown): string {
  return e instanceof Error && !(e instanceof TypeError) ? e.message : NO_SE_GUARDO;
}

/** Valida con las reglas de modelo.ts. Si no pasan, devuelve el mensaje en vez de tirar el error. */
export function revisar<T>(validar: (d: T) => T, datos: T): { datos: T } | { error: string } {
  try {
    return { datos: validar(datos) };
  } catch (e) {
    return { error: mensajeDe(e) };
  }
}

/** Lo que quedó escrito en la base al cortar una regla, traducido para la pantalla. */
const MENSAJES: Record<string, string> = {
  no_sos_parte: "Ya no sos parte de este grupo.",
  pagador_invalido: "Quien pagó tiene que ser del grupo.",
  partes_invalidas: "Alguien se sumó o se fue del grupo recién. Fijate cómo queda y guardalo de nuevo.",
  partes_no_suman: "Las partes no suman el total. Revisá los porcentajes.",
  reparto_no_coincide: "Alguien cambió su ingreso recién. Fijate cómo queda el reparto y guardalo de nuevo.",
  sin_parte: "En este gasto no tenés una parte para pasar.",
  ya_avisada: "Ya avisaste que pagaste.",
  ya_saldada: "Esa parte ya está saldada.",
  no_pagaste_este_gasto: "Solo quien pagó el gasto puede responder.",
  sin_aviso: "No hay un pago avisado para responder.",
  no_existe: "Ese gasto ya no está.",
  no_lo_cargaste: "Solo quien cargó el gasto lo puede borrar.",
  tiene_pagos: "Este gasto ya tiene pagos avisados o confirmados, así que no se puede borrar.",
  hay_pendientes: "Para salir, primero tienen que quedar saldados los gastos en los que estás.",
  te_falta_pasar: "Todavía te falta pasar algún pago. Fijate en tus grupos y después borrá la cuenta.",
  no_sos_anfitrion: "Solo quien administra el grupo lo puede borrar.",
};

/**
 * Traduce un error de la base. Si la base dijo que no por una de sus reglas, casi siempre es porque
 * otra persona hizo algo mientras tanto: se vuelven a leer los datos, así la pantalla muestra cómo
 * quedó. Si la base no contestó, no: recargar haría perder lo que la persona estaba escribiendo.
 */
export function rechazo(mensaje: string | undefined): { ok: false; error: string } {
  const conocido = MENSAJES[mensaje ?? ""];
  if (conocido) revalidatePath("/", "layout");
  return { ok: false, error: conocido ?? NO_SE_GUARDO };
}

/**
 * Llama a una función de la base que no devuelve nada y traduce su error. Al terminar bien,
 * pide que se vuelvan a leer los datos de todas las pantallas.
 */
export async function llamar(
  funcion: (supabase: Awaited<ReturnType<typeof conectar>>) => PromiseLike<{ error: { message: string } | null }>,
): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const { error } = await funcion(supabase);
  if (error) return rechazo(error.message);
  revalidatePath("/", "layout");
  return { ok: true };
}
