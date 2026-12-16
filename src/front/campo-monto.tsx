"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { MONEDAS, formatearEntrada, type Moneda } from "@/reglas/moneda";

/**
 * Campo para escribir un monto. Muestra el símbolo de la moneda adentro del campo
 * y pone los puntos de miles mientras se escribe: «$ 1.200.000».
 * El valor es el texto ya formateado; para pasarlo a centavos se usa `parsearMonto`.
 */
export function CampoMonto({
  id,
  etiqueta,
  valor,
  alCambiar,
  moneda = "ARS",
  ayuda,
  placeholder = "0",
  autoFocus,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  alCambiar: (texto: string) => void;
  moneda?: Moneda;
  ayuda?: ReactNode;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Dónde dejar el cursor después de reformatear: cuántos dígitos (o comas) tenía antes.
  const significativosAntesDelCursor = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = input.current;
    const n = significativosAntesDelCursor.current;
    if (!el || n === null || document.activeElement !== el) return;
    significativosAntesDelCursor.current = null;
    let pos = 0;
    let vistos = 0;
    while (pos < el.value.length && vistos < n) {
      if (/[\d,]/.test(el.value[pos])) vistos++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
  }, [valor]);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {etiqueta}
        <span className="sr-only"> (en {MONEDAS[moneda].nombre.toLowerCase()})</span>
      </label>
      <div className="flex items-center gap-2 rounded-2xl border border-borde bg-superficie px-4 focus-within:border-frambuesa">
        <span aria-hidden="true" className="font-semibold text-tinta-suave">
          {MONEDAS[moneda].simbolo}
        </span>
        <input
          ref={input}
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          autoFocus={autoFocus}
          className="w-full bg-transparent py-3.5 text-tinta outline-none placeholder:text-tinta-suave/60"
          value={valor}
          onChange={(e) => {
            const crudo = e.target.value;
            const cursor = e.target.selectionStart ?? crudo.length;
            significativosAntesDelCursor.current = crudo.slice(0, cursor).replace(/[^\d,]/g, "").length;
            alCambiar(formatearEntrada(crudo));
          }}
        />
      </div>
      {ayuda && <p className="text-sm text-tinta-suave">{ayuda}</p>}
    </div>
  );
}
