/**
 * Lógica de reparto y saldo de Convive.
 *
 * Todo se maneja en centavos (enteros) para no arrastrar errores de punto flotante.
 * Es código puro, sin dependencias: se usa igual en el cliente, en el servidor y en los tests.
 */
import { formatearMonto } from "./moneda.ts";

export { parsearMonto } from "./moneda.ts";

export type MiembroId = string;

/**
 * Dónde se comparten los gastos. En el código lo llamamos «espacio» para no confundir
 * la pareja con un grupo; en pantalla se muestra «su casa» o el nombre del grupo.
 * Los dos pueden tener de 1 a N personas; cambia cómo se reparte por defecto.
 * - pareja: según lo que gana cada uno.
 * - grupo: partes iguales (amigos, roomies, un viaje).
 */
export type TipoEspacio = "pareja" | "grupo";

/** Valida la lista de miembros de un espacio: al menos uno y sin repetidos. */
export function validarMiembros(tipo: TipoEspacio, miembros: MiembroId[]): void {
  if (miembros.length === 0) throw new Error("Un espacio necesita al menos una persona.");
  if (new Set(miembros).size !== miembros.length) throw new Error("Hay personas repetidas.");
}

/**
 * Forma de repartir que se propone al cargar un gasto.
 * Pareja: según lo que gana cada uno, si todos cargaron su ingreso; si no, partes iguales.
 * Grupo: mitad y mitad entre todos (se puede cambiar gasto por gasto).
 */
export function modoPorDefecto(
  tipo: TipoEspacio,
  miembros: MiembroId[],
  ingresos: Record<MiembroId, number> = {},
): ModoReparto {
  validarMiembros(tipo, miembros);
  const todosConIngreso = miembros.every((id) => (ingresos[id] ?? 0) > 0);
  if (tipo === "pareja" && miembros.length >= 2 && todosConIngreso) {
    return {
      tipo: "proporcional",
      ingresos: Object.fromEntries(miembros.map((id) => [id, ingresos[id]])),
    };
  }
  return { tipo: "igualitario", miembros };
}

/** Las tres formas de repartir un gasto. */
export type ModoReparto =
  | { tipo: "proporcional"; ingresos: Record<MiembroId, number> }
  | { tipo: "igualitario"; miembros: MiembroId[] }
  | { tipo: "manual"; porcentajes: Record<MiembroId, number> };

export interface Gasto {
  id: string;
  montoCentavos: number;
  pagadoPor: MiembroId;
  /**
   * Partes ya calculadas al cargar el gasto. Se guardan así para que, si un ingreso
   * cambia el mes que viene, los gastos viejos no se recalculen.
   */
  partes: Record<MiembroId, number>;
}

/** Transferencia ya confirmada («Sí, me llegó»). */
export interface Pago {
  de: MiembroId;
  para: MiembroId;
  montoCentavos: number;
}

export interface Transferencia {
  de: MiembroId;
  para: MiembroId;
  montoCentavos: number;
}

/** Pesos relativos de cada miembro según el modo de reparto. */
export function pesosDelModo(modo: ModoReparto): Record<MiembroId, number> {
  switch (modo.tipo) {
    case "proporcional":
      return modo.ingresos;
    case "igualitario":
      return Object.fromEntries(modo.miembros.map((id) => [id, 1]));
    case "manual":
      return modo.porcentajes;
  }
}

/**
 * Reparte un monto en centavos según pesos relativos.
 * Usa el método del mayor resto: las partes siempre suman exactamente el monto.
 */
export function repartir(
  montoCentavos: number,
  pesos: Record<MiembroId, number>,
): Record<MiembroId, number> {
  if (!Number.isInteger(montoCentavos) || montoCentavos < 0) {
    throw new Error("El monto tiene que ser un entero de centavos no negativo.");
  }
  const ids = Object.keys(pesos);
  if (ids.length === 0) throw new Error("No hay nadie entre quien repartir.");
  for (const id of ids) {
    if (!Number.isFinite(pesos[id]) || pesos[id] < 0) {
      throw new Error(`El peso de ${id} no es válido.`);
    }
  }
  const total = ids.reduce((s, id) => s + pesos[id], 0);
  if (total <= 0) throw new Error("La suma de los pesos tiene que ser mayor a cero.");

  const exactas = ids.map((id) => ({ id, exacta: (montoCentavos * pesos[id]) / total }));
  const partes: Record<MiembroId, number> = {};
  let asignado = 0;
  for (const { id, exacta } of exactas) {
    partes[id] = Math.floor(exacta);
    asignado += partes[id];
  }
  // Los centavos que sobran van a quienes tienen el mayor resto (desempate estable por id).
  const sobrante = montoCentavos - asignado;
  exactas
    .map(({ id, exacta }) => ({ id, resto: exacta - Math.floor(exacta) }))
    .sort((a, b) => b.resto - a.resto || a.id.localeCompare(b.id))
    .slice(0, sobrante)
    .forEach(({ id }) => (partes[id] += 1));

  return partes;
}

/** Porcentaje (0–100) que aporta cada uno según los pesos. Para mostrarlo grande en pantalla. */
export function porcentajes(pesos: Record<MiembroId, number>): Record<MiembroId, number> {
  const total = Object.values(pesos).reduce((s, p) => s + p, 0);
  return Object.fromEntries(
    Object.entries(pesos).map(([id, p]) => [id, total > 0 ? (p / total) * 100 : 0]),
  );
}

/**
 * Saldo neto de cada miembro: positivo = le tienen que pasar plata; negativo = tiene que pasar.
 * Suma lo que pagó, resta su parte de cada gasto y aplica los pagos confirmados.
 */
export function saldos(
  miembros: MiembroId[],
  gastos: Gasto[],
  pagos: Pago[] = [],
): Record<MiembroId, number> {
  const s: Record<MiembroId, number> = Object.fromEntries(miembros.map((id) => [id, 0]));
  const asegurar = (id: MiembroId) => {
    if (!(id in s)) throw new Error(`${id} no es parte del hogar.`);
  };
  for (const g of gastos) {
    asegurar(g.pagadoPor);
    s[g.pagadoPor] += g.montoCentavos;
    for (const [id, parte] of Object.entries(g.partes)) {
      asegurar(id);
      s[id] -= parte;
    }
  }
  for (const p of pagos) {
    asegurar(p.de);
    asegurar(p.para);
    s[p.de] += p.montoCentavos;
    s[p.para] -= p.montoCentavos;
  }
  return s;
}

/**
 * Transferencias mínimas para quedar a mano. Entre dos es una sola (o ninguna);
 * con más gente busca la menor cantidad posible.
 */
export function transferenciasParaSaldar(s: Record<MiembroId, number>): Transferencia[] {
  const acreedores = Object.entries(s)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  const deudores = Object.entries(s)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));

  const resultado: Transferencia[] = [];
  let i = 0;
  let j = 0;
  while (i < deudores.length && j < acreedores.length) {
    const monto = Math.min(deudores[i].v, acreedores[j].v);
    if (monto > 0) resultado.push({ de: deudores[i].id, para: acreedores[j].id, montoCentavos: monto });
    deudores[i].v -= monto;
    acreedores[j].v -= monto;
    if (deudores[i].v === 0) i++;
    if (acreedores[j].v === 0) j++;
  }
  return resultado;
}

/**
 * Cuánto se tienen que pasar entre `yo` y cada otra persona, gasto por gasto.
 * Como se salda por gasto, cada parte se le debe a quien pagó ese gasto (no se compensa
 * entre terceros). Devuelve, por persona: positivo = esa persona me tiene que pasar;
 * negativo = yo le tengo que pasar. Los pagos confirmados descuentan.
 */
export function cuentasConCadaUno(
  yo: MiembroId,
  gastos: Gasto[],
  pagos: Pago[] = [],
): Record<MiembroId, number> {
  const r: Record<MiembroId, number> = {};
  const sumar = (otro: MiembroId, monto: number) => {
    if (otro === yo || monto === 0) return;
    r[otro] = (r[otro] ?? 0) + monto;
  };
  for (const g of gastos) {
    for (const [id, parte] of Object.entries(g.partes)) {
      if (id === g.pagadoPor) continue;
      if (g.pagadoPor === yo) sumar(id, parte); // me tienen que pasar su parte
      else if (id === yo) sumar(g.pagadoPor, -parte); // tengo que pasar mi parte
    }
  }
  for (const p of pagos) {
    if (p.para === yo) sumar(p.de, -p.montoCentavos);
    else if (p.de === yo) sumar(p.para, p.montoCentavos);
  }
  for (const id of Object.keys(r)) if (r[id] === 0) delete r[id];
  return r;
}

/** Formatea centavos como pesos argentinos: 1520000 → "$ 15.200"; con centavos, "$ 15.200,50". */
export function formatearPesos(centavos: number, conDecimales = false): string {
  return formatearMonto(centavos, "ARS", conDecimales);
}
