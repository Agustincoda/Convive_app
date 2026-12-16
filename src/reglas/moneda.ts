/**
 * Monedas y formato de montos.
 *
 * Hoy todo está en pesos. Está preparado para sumar dólares (por ejemplo, alguien que cobra
 * en USD): cada monto se formatea según su moneda. Para mezclar monedas en un mismo reparto
 * va a hacer falta guardar la moneda de cada ingreso/gasto y un tipo de cambio; eso todavía no está.
 */

export type Moneda = "ARS" | "USD";

export const MONEDAS: Record<Moneda, { simbolo: string; nombre: string }> = {
  ARS: { simbolo: "$", nombre: "Pesos" },
  USD: { simbolo: "US$", nombre: "Dólares" },
};

/** Máximo de dígitos enteros que se pueden escribir en un campo de monto. */
const MAX_DIGITOS = 12;

/**
 * Formatea centavos para mostrar: 120000000 → "$ 1.200.000"; en USD → "US$ 1.200.000".
 * Siempre con punto de miles y coma decimal (como se escribe en Argentina). Los centavos se
 * muestran solo si hay: «$ 5.000» pero «$ 5.000,01», así lo que se lee es lo que se transfiere.
 */
export function formatearMonto(centavos: number, moneda: Moneda = "ARS", conDecimales = false): string {
  const decimales = conDecimales || centavos % 100 !== 0 ? 2 : 0;
  const numero = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(centavos / 100);
  // Espacio que no se corta: si no entra en el renglón, el $ baja junto con el número.
  return `${MONEDAS[moneda].simbolo}\u00a0${numero}`;
}

/**
 * Da formato a lo que la persona va escribiendo en un campo de monto:
 * "1200000" → "1.200.000"; "1500,5" → "1.500,5". Ignora letras y puntos (los puntos
 * de miles los pone solo) y deja como máximo dos decimales después de la coma.
 */
export function formatearEntrada(texto: string): string {
  const limpio = texto.replace(/[^\d,]/g, "");
  const [crudoEnteros = "", ...resto] = limpio.split(",");
  const enteros = crudoEnteros.replace(/^0+(?=\d)/, "").slice(0, MAX_DIGITOS);
  const conPuntos = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (resto.length === 0) return conPuntos;
  return `${conPuntos || "0"},${resto.join("").slice(0, 2)}`;
}

/**
 * Convierte lo que escribe la persona en centavos. Acepta formato argentino:
 * "150000", "150.000", "$ 150.000", "150.000,50", "1500,5". Devuelve null si no es un monto válido.
 */
export function parsearMonto(texto: string): number | null {
  const limpio = texto.replace(/US\$|\$/g, "").replace(/\s/g, "");
  // La coma final se acepta: es alguien que empezó a escribir decimales y no los puso.
  if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(limpio)) return null;
  const [enteros, decimales = ""] = limpio.replace(/\./g, "").split(",");
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}
