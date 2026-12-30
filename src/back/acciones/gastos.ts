"use server";

/**
 * Los gastos: cargar, borrar, y avisar o confirmar que se pagó una parte.
 *
 * Una acción del servidor es una función que la pantalla llama como si fuera local, pero corre acá
 * (parecido a un método de un @RestController, sin escribir la URL ni el JSON). Cualquiera puede
 * llamarla sin pasar por la pantalla: por eso cada una valida lo que recibe y saca de la sesión
 * quién es la persona; nunca se lo pregunta al navegador.
 */
import { revalidatePath } from "next/cache";
import { conectar } from "@/back/supabase/servidor";
import { cambioDesdeLaVista, validarGasto, type DatosGasto, type Grupo } from "@/reglas/modelo";
import { conSesion, llamar, mensajeDe, rechazo, type Resultado } from "./comun";

/** Los integrantes de hoy del grupo, con sus porcentajes, para repartir un gasto. Si no, el motivo. */
async function grupoParaRepartir(
  supabase: Awaited<ReturnType<typeof conectar>>,
  grupoId: string,
): Promise<Grupo | "no_sos_parte" | "sin_respuesta"> {
  const [grupo, integrantes] = await Promise.all([
    supabase.from("grupos").select("id, nombre, tipo, codigo, anfitrion, creado_por, creado_en").eq("id", grupoId).maybeSingle(),
    supabase.rpc("integrantes_de_mis_grupos"),
  ]);
  if (grupo.error || integrantes.error) return "sin_respuesta";
  if (!grupo.data) return "no_sos_parte";
  const g = grupo.data;
  return {
    id: g.id,
    nombre: g.nombre,
    tipo: g.tipo,
    codigo: g.codigo,
    anfitrion: g.anfitrion,
    creadoPor: g.creado_por,
    creadoEn: g.creado_en,
    integrantes: integrantes.data
      .filter((i) => i.grupo_id === g.id && i.activo)
      .map((i) => ({
        id: i.usuario_id,
        nombre: i.nombre,
        alias: i.alias,
        tieneIngreso: i.tiene_ingreso,
        porcentaje: i.porcentaje,
      })),
    seFueron: [],
    saldadosOcultos: 0,
  };
}

/**
 * Carga un gasto. Las partes se calculan acá con reparto.ts y los porcentajes de la base; la
 * pantalla solo manda lo que eligió. La base revisa que sumen el total y sean de los de hoy.
 */
export async function cargarGasto(grupoId: string, entrada: DatosGasto): Promise<Resultado<{ gastoId: string }>> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const grupo = await grupoParaRepartir(supabase, String(grupoId));
  if (typeof grupo === "string") return rechazo(grupo);

  let gasto;
  let cambio;
  try {
    gasto = validarGasto(grupo, entrada);
    // Nunca se guarda un reparto distinto del que la persona vio en pantalla.
    cambio = entrada.partesVistas ? cambioDesdeLaVista(entrada.partesVistas, gasto.partes) : null;
  } catch (e) {
    // Puede no pasar porque el grupo cambió (por ejemplo, se sumó alguien sin ingreso): se muestra cómo está hoy.
    revalidatePath("/", "layout");
    return { ok: false, error: mensajeDe(e) };
  }
  if (cambio) {
    revalidatePath("/", "layout");
    return { ok: false, error: cambio };
  }

  const { data, error } = await supabase.rpc("cargar_gasto", {
    p_grupo: grupo.id,
    p_descripcion: gasto.descripcion,
    p_categoria: gasto.categoria,
    p_monto: gasto.montoCentavos,
    p_pagado_por: gasto.pagadoPor,
    p_modo: gasto.modo,
    p_partes: gasto.partes,
  });
  if (error || !data) return rechazo(error?.message);
  revalidatePath("/", "layout");
  return { ok: true, gastoId: data };
}

/** Borra el gasto para siempre. Solo quien lo cargó y si todavía no hay pagos (lo revisa la base). */
export async function borrarGasto(gastoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("borrar_gasto", { p_gasto: String(gastoId) }));
}

/** «Ya te pagué». */
export async function avisarPago(gastoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("avisar_pago", { p_gasto: String(gastoId) }));
}

/** «Sí, me llegó» (o «Ya me pagó», sin aviso). Solo quien pagó el gasto. */
export async function confirmarPago(gastoId: string, de: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("confirmar_pago", { p_gasto: String(gastoId), p_de: String(de) }));
}

/** «Todavía no me llegó»: la parte vuelve a pendiente. */
export async function rechazarPago(gastoId: string, de: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("rechazar_pago", { p_gasto: String(gastoId), p_de: String(de) }));
}
