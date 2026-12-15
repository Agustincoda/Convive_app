"use server";

/**
 * Acciones del servidor: funciones que la pantalla llama como si fueran locales, pero corren
 * acá (parecido a un método de un @RestController, sin escribir la URL ni el JSON).
 *
 * Cualquiera puede llamarlas sin pasar por la pantalla, así que cada una valida lo que recibe
 * y saca de la sesión quién es la persona; nunca se lo pregunta al navegador.
 */
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { conectar } from "@/lib/supabase/servidor";
import { cookiesDeSesion } from "@/lib/supabase/configuracion";
import {
  cambioDesdeLaVista,
  esCodigoValido,
  esRutaDeInvitacion,
  limpiarCodigo,
  validarGasto,
  validarGrupo,
  validarPerfil,
  type DatosGasto,
  type DatosGrupo,
  type DatosPerfil,
  type Grupo,
} from "./modelo";

/** En producción Next oculta los errores que se tiran; por eso el mensaje vuelve como dato. */
export type Resultado<Dato = object> = ({ ok: true } & Dato) | { ok: false; error: string };

/** Adónde volver después de Google, si se estaba aceptando una invitación. La lee auth/callback. */
const COOKIE_DESTINO = "convive-despues-de-entrar";

const SIN_SESION = "Se cerró tu sesión. Volvé a entrar.";
const NO_SE_GUARDO = "No pudimos guardar los cambios. Probá de nuevo en un rato.";

/** Quién llama. Si no se sabe (`id` null), `motivo` es el mensaje para la pantalla. */
async function conSesion() {
  const supabase = await conectar();
  const { data, error } = await supabase.auth.getClaims();
  // Que Supabase no conteste no quiere decir que se haya cerrado la sesión.
  const motivo = isAuthRetryableFetchError(error) ? NO_SE_GUARDO : SIN_SESION;
  return { supabase, id: data?.claims.sub ?? null, motivo };
}

/** Valida con las reglas de modelo.ts. Si no pasan, devuelve el mensaje en vez de tirar el error. */
function revisar<T>(validar: (d: T) => T, datos: T): { datos: T } | { error: string } {
  try {
    return { datos: validar(datos) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : NO_SE_GUARDO };
  }
}

/** `despues`: una invitación (/unirse/CÓDIGO) a la que volver al terminar. Cualquier otra cosa se ignora. */
export async function entrarConGoogle(despues?: string): Promise<Resultado> {
  if (esRutaDeInvitacion(despues)) {
    (await cookies()).set(COOKIE_DESTINO, despues, { ...cookiesDeSesion, maxAge: 10 * 60 });
  }
  const supabase = await conectar();
  const origen = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // Supabase solo acepta volver a las direcciones que tiene en su lista.
    options: { redirectTo: `${origen}/auth/callback` },
  });
  if (error || !data.url) return { ok: false, error: "No pudimos conectar con Google. Probá de nuevo." };
  redirect(data.url);
}

export async function cerrarSesion(): Promise<void> {
  const supabase = await conectar();
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

/** Primera vez: crea el perfil. El plan no se manda: la base pone «gratis». */
export async function crearPerfil(entrada: DatosPerfil): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarPerfil, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { error } = await supabase.from("perfiles").insert({
    id,
    nombre: r.datos.nombre,
    ingreso_centavos: r.datos.ingresoCentavos,
    alias: r.datos.alias,
  });
  // 23505 = ya existía (por ejemplo, tocó dos veces el botón): seguimos igual.
  if (error && error.code !== "23505") return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function editarPerfil(entrada: DatosPerfil): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarPerfil, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { data, error } = await supabase
    .from("perfiles")
    .update({ nombre: r.datos.nombre, ingreso_centavos: r.datos.ingresoCentavos, alias: r.datos.alias })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** «Saltear la guía»: no vuelve a aparecer. (Cargar el primer gasto también la completa, en la base.) */
export async function marcarTutorialVisto(): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const { error } = await supabase.from("perfiles").update({ tutorial_visto: true }).eq("id", id);
  if (error) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Crea el grupo y suma a quien lo crea. El límite del plan gratis lo controla la base. */
export async function crearGrupo(entrada: DatosGrupo): Promise<Resultado<{ grupoId: string }>> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarGrupo, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { data, error } = await supabase.rpc("crear_grupo", { p_nombre: r.datos.nombre, p_tipo: r.datos.tipo });
  if (error?.message === "limite_de_grupos") {
    return { ok: false, error: "En el plan gratis tenés un grupo. Con Premium podés tener todos los que quieras." };
  }
  if (error || !data) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true, grupoId: data };
}

/** Se une al grupo del código. Si ya estaba, no pasa nada. */
export async function unirseAGrupo(texto: string): Promise<Resultado<{ grupoId: string }>> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const codigo = limpiarCodigo(String(texto ?? ""));
  const noExiste = { ok: false, error: "Ese código no es de ningún grupo. Revisalo y probá de nuevo." } as const;
  if (!esCodigoValido(codigo)) return noExiste;

  const { data, error } = await supabase.rpc("unirse_a_grupo", { p_codigo: codigo });
  if (error?.message === "codigo_invalido") return noExiste;
  if (error || !data) return { ok: false, error: "No pudimos sumarte al grupo. Probá de nuevo en un rato." };
  revalidatePath("/", "layout");
  return { ok: true, grupoId: data };
}

// ---------------------------------------------------------------------------
// Gastos
// ---------------------------------------------------------------------------

/** Lo que quedó escrito en la base al cortar una regla, traducido para la pantalla. */
const MENSAJES: Record<string, string> = {
  no_sos_parte: "Ya no sos parte de este grupo.",
  pagador_invalido: "Quien pagó tiene que ser del grupo.",
  partes_invalidas: "Alguien se sumó o se fue del grupo recién. Fijate cómo queda y guardalo de nuevo.",
  partes_no_suman: "Las partes no suman el total. Revisá los porcentajes.",
  sin_parte: "En este gasto no tenés una parte para pasar.",
  ya_avisada: "Ya avisaste que pagaste.",
  ya_saldada: "Esa parte ya está saldada.",
  no_pagaste_este_gasto: "Solo quien pagó el gasto puede responder.",
  sin_aviso: "No hay un pago avisado para responder.",
  no_existe: "Ese gasto ya no está.",
  no_lo_cargaste: "Solo quien cargó el gasto lo puede borrar.",
  tiene_pagos: "Este gasto ya tiene pagos avisados o confirmados, así que no se puede borrar.",
  hay_pendientes: "Para salir, primero tienen que quedar saldados los gastos en los que estás.",
  no_sos_anfitrion: "Solo quien administra el grupo lo puede borrar.",
};

/**
 * Traduce un error de la base. Si la base dijo que no por una de sus reglas, casi siempre es porque
 * otra persona hizo algo mientras tanto: se vuelven a leer los datos, así la pantalla muestra cómo
 * quedó. Si la base no contestó, no: recargar haría perder lo que la persona estaba escribiendo.
 */
function rechazo(mensaje: string | undefined): { ok: false; error: string } {
  const conocido = MENSAJES[mensaje ?? ""];
  if (conocido) revalidatePath("/", "layout");
  return { ok: false, error: conocido ?? NO_SE_GUARDO };
}

/**
 * Llama a una función de la base que no devuelve nada y traduce su error. Al terminar bien,
 * pide que se vuelvan a leer los datos de todas las pantallas.
 */
async function llamar(
  funcion: (supabase: Awaited<ReturnType<typeof conectar>>) => PromiseLike<{ error: { message: string } | null }>,
): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const { error } = await funcion(supabase);
  if (error) return rechazo(error.message);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Los integrantes de hoy del grupo, con sus porcentajes, para repartir un gasto. Si no, el motivo. */
async function grupoParaRepartir(
  supabase: Awaited<ReturnType<typeof conectar>>,
  grupoId: string,
): Promise<Grupo | "no_sos_parte" | "sin_respuesta"> {
  const [grupo, integrantes] = await Promise.all([
    supabase.from("grupos").select("id, nombre, tipo, codigo, anfitrion, creado_en").eq("id", grupoId).maybeSingle(),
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
  try {
    gasto = validarGasto(grupo, entrada);
  } catch (e) {
    // Puede no pasar porque el grupo cambió (por ejemplo, se sumó alguien sin ingreso): se muestra cómo está hoy.
    revalidatePath("/", "layout");
    return { ok: false, error: e instanceof Error ? e.message : NO_SE_GUARDO };
  }
  // Nunca se guarda un reparto distinto del que la persona vio en pantalla.
  const cambio = entrada.partesVistas ? cambioDesdeLaVista(entrada.partesVistas, gasto.partes) : null;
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

// ---------------------------------------------------------------------------
// Salir de un grupo o borrarlo
// ---------------------------------------------------------------------------

/** Sale del grupo si no le queda nada pendiente. Si era anfitrión, pasa a quien está hace más tiempo. */
export async function salirDeGrupo(grupoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("salir_de_grupo", { p_grupo: String(grupoId) }));
}

/** Borra el grupo con todos sus gastos, para todos. Solo el anfitrión. */
export async function borrarGrupo(grupoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("borrar_grupo", { p_grupo: String(grupoId) }));
}
