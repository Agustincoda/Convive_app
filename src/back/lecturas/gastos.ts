/**
 * Lee los gastos de la base, cada uno con sus partes.
 *
 * Supabase devuelve como mucho 1000 filas por consulta y no avisa que cortó: con muchos gastos,
 * el saldo saldría mal. Por eso se pide el total y, si falta, se trae el resto de a tandas.
 *
 * Las partes vienen adentro de su gasto (como un JOIN), en la misma consulta: así un gasto
 * nunca llega sin sus partes aunque alguien esté cargando otro en ese momento.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/tipos.ts";
import type { GastoGuardado, PagoDeParte } from "../../reglas/modelo.ts";

const POR_TANDA = 1000;

const noSePudo = (causa: unknown) => new Error("No pudimos leer tus gastos.", { cause: causa });

export async function leerGastos(
  supabase: SupabaseClient<Database>,
): Promise<{ gastos: GastoGuardado[]; pagos: PagoDeParte[] }> {
  const pedir = (desde: number) =>
    supabase
      .from("gastos")
      .select(
        "id, grupo_id, descripcion, categoria, monto_centavos, modo, pagado_por, cargado_por, fecha, partes (usuario_id, monto_centavos, estado, avisada_en, confirmada_en)",
        { count: "exact" },
      )
      .order("fecha")
      .order("id")
      .range(desde, desde + POR_TANDA - 1);

  const primera = await pedir(0);
  if (primera.error) throw noSePudo(primera.error);
  const filas = primera.data;
  // Se avanza de a lo que vino, por si el tope de la base es más chico que la tanda.
  while (filas.length < (primera.count ?? 0)) {
    const { data, error } = await pedir(filas.length);
    if (error) throw noSePudo(error);
    if (data.length === 0) break; // borraron gastos mientras leíamos
    filas.push(...data);
  }

  return {
    gastos: filas.map((g) => ({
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
      partes: Object.fromEntries(g.partes.map((p) => [p.usuario_id, p.monto_centavos])),
    })),
    // En pantalla, una parte pendiente es «sin pago». La parte de quien pagó no es un pago.
    pagos: filas.flatMap((g) =>
      g.partes
        .filter((p) => p.estado !== "pendiente" && p.usuario_id !== g.pagado_por && p.monto_centavos > 0)
        .map((p) => ({
          grupoId: g.grupo_id,
          gastoId: g.id,
          de: p.usuario_id,
          para: g.pagado_por,
          montoCentavos: p.monto_centavos,
          estado: p.estado === "avisada" ? ("avisado" as const) : ("confirmado" as const),
          avisadoEn: p.avisada_en,
          confirmadoEn: p.confirmada_en,
        })),
    ),
  };
}
