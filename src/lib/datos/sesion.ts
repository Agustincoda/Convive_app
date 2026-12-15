import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { conectar } from "@/lib/supabase/servidor";
import { recortarHistorial, type Estado, type Grupo, type Integrante } from "./modelo";

/**
 * Las tres situaciones posibles de quien abre la app. Es una «unión discriminada»: como una
 * sealed interface de Java con tres records. Según `tipo`, TypeScript sabe qué campos hay.
 */
export type Sesion =
  | { tipo: "sin_sesion" }
  | { tipo: "sin_perfil"; nombreSugerido: string }
  | ({ tipo: "lista" } & Estado & { usuario: NonNullable<Estado["usuario"]> });

/**
 * Quién está usando la app, sus grupos y los gastos de esos grupos. `cache` evita repetir las
 * consultas dentro de un mismo pedido.
 */
export const leerSesion = cache(async (): Promise<Sesion> => {
  // Le dice a Next que esto se calcula en cada pedido, nunca por adelantado: la librería mira
  // la hora para saber si la sesión venció.
  await connection();
  const supabase = await conectar();

  // getClaims verifica la firma de la sesión: una cookie inventada no pasa.
  const { data: sesion } = await supabase.auth.getClaims();
  if (!sesion) return { tipo: "sin_sesion" };
  const { sub: id, email, user_metadata: deGoogle } = sesion.claims;

  // Las consultas salen juntas (como lanzar varios CompletableFuture y esperarlos a todos).
  // La base devuelve solo lo de los grupos de los que es parte.
  const [perfil, grupos, integrantes, gastos, partes] = await Promise.all([
    supabase
      .from("perfiles")
      .select("nombre, ingreso_centavos, alias, plan, tutorial_visto, creado_en")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("grupos").select("id, nombre, tipo, codigo, anfitrion, creado_en").order("creado_en"),
    supabase.rpc("integrantes_de_mis_grupos"),
    supabase
      .from("gastos")
      .select("id, grupo_id, descripcion, categoria, monto_centavos, modo, pagado_por, cargado_por, fecha"),
    supabase
      .from("partes")
      .select("gasto_id, grupo_id, usuario_id, monto_centavos, estado, avisada_en, confirmada_en"),
  ]);
  const error = perfil.error ?? grupos.error ?? integrantes.error ?? gastos.error ?? partes.error;
  if (error) throw new Error("No pudimos leer tu cuenta.", { cause: error });
  const fila = perfil.data;

  if (!fila) {
    const nombre = typeof deGoogle?.given_name === "string" ? deGoogle.given_name : deGoogle?.full_name;
    return { tipo: "sin_perfil", nombreSugerido: typeof nombre === "string" ? nombre.slice(0, 40) : "" };
  }
  const todos = integrantes.data ?? [];
  const pagadoPor = new Map((gastos.data ?? []).map((g) => [g.id, g.pagado_por]));

  const estado: Estado = {
    usuario: {
      id,
      nombre: fila.nombre,
      ingresoCentavos: fila.ingreso_centavos,
      alias: fila.alias,
      plan: fila.plan,
      tutorialVisto: fila.tutorial_visto,
      email: email ?? null,
      creadoEn: fila.creado_en,
    },
    grupos: (grupos.data ?? []).map(
      (g): Grupo => ({
        id: g.id,
        nombre: g.nombre,
        tipo: g.tipo,
        codigo: g.codigo,
        anfitrion: g.anfitrion,
        creadoEn: g.creado_en,
        integrantes: todos
          .filter((i) => i.grupo_id === g.id && i.activo)
          .map(
            (i): Integrante => ({
              id: i.usuario_id,
              nombre: i.nombre,
              alias: i.alias,
              tieneIngreso: i.tiene_ingreso,
              porcentaje: i.porcentaje,
            }),
          ),
        seFueron: todos
          .filter((i) => i.grupo_id === g.id && !i.activo)
          .map((i) => ({ id: i.usuario_id, nombre: i.nombre })),
        saldadosOcultos: 0,
      }),
    ),
    gastos: (gastos.data ?? []).map((g) => ({
      id: g.id,
      grupoId: g.grupo_id,
      descripcion: g.descripcion,
      categoria: g.categoria,
      montoCentavos: g.monto_centavos,
      modo: g.modo,
      pagadoPor: g.pagado_por,
      cargadoPor: g.cargado_por,
      fecha: g.fecha,
      // Cada gasto lleva sus partes como { "id de cuenta": centavos }.
      partes: Object.fromEntries(
        (partes.data ?? []).filter((p) => p.gasto_id === g.id).map((p) => [p.usuario_id, p.monto_centavos]),
      ),
    })),
    // En pantalla, una parte pendiente es «sin pago». La parte de quien pagó no es un pago.
    pagos: (partes.data ?? [])
      .filter((p) => p.estado !== "pendiente" && p.usuario_id !== pagadoPor.get(p.gasto_id) && p.monto_centavos > 0)
      .map((p) => ({
        grupoId: p.grupo_id,
        gastoId: p.gasto_id,
        de: p.usuario_id,
        para: pagadoPor.get(p.gasto_id)!,
        montoCentavos: p.monto_centavos,
        estado: p.estado === "avisada" ? ("avisado" as const) : ("confirmado" as const),
        avisadoEn: p.avisada_en,
        confirmadoEn: p.confirmada_en,
      })),
  };
  // Con el plan gratis, de los saldados solo viajan los últimos 10 de cada grupo.
  const visible = recortarHistorial(estado);
  return { tipo: "lista", ...visible, usuario: visible.usuario! };
});

/** Lo que se ve de una invitación antes de aceptarla. */
export type Invitacion =
  | { tipo: "no_existe" }
  | { tipo: "ya_sos_parte"; grupoId: string }
  | { tipo: "abierta"; nombre: string; tipoGrupo: Grupo["tipo"]; invita: string | null };

export async function leerInvitacion(codigo: string): Promise<Invitacion> {
  const supabase = await conectar();
  const { data, error } = await supabase.rpc("ver_invitacion", { p_codigo: codigo });
  if (error) throw new Error("No pudimos leer la invitación.", { cause: error });
  const fila = data[0];
  if (!fila) return { tipo: "no_existe" };
  // La base solo manda el id a quien ya es parte.
  if (fila.grupo_id) return { tipo: "ya_sos_parte", grupoId: fila.grupo_id };
  return { tipo: "abierta", nombre: fila.nombre, tipoGrupo: fila.tipo, invita: fila.invita };
}
