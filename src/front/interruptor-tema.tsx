"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { elegirTema, escucharTema, GUION_DEL_TEMA, sincronizarTema, temaActual, type Tema } from "@/front/tema";

/**
 * El script de <head> que pone el tema. En el navegador lleva otro `type` porque ahí ya corrió, y
 * React avisa si vuelve a dibujar un script que se ejecuta.
 */
export function GuionDelTema() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: GUION_DEL_TEMA }}
    />
  );
}

/**
 * Botón de arriba a la derecha para pasar de modo claro a oscuro. Cómo se ve lo decide el CSS (con
 * la variante `oscuro:`), así aparece bien desde el primer momento, antes de que cargue React.
 */
export function InterruptorTema() {
  const tema = useSyncExternalStore<Tema>(escucharTema, temaActual, () => "claro");

  // Pone el color de la barra del celular y, en desarrollo, repone el atributo que React limpia.
  useLayoutEffect(sincronizarTema, []);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={tema === "oscuro"}
      aria-label="Modo oscuro"
      onClick={() => elegirTema(temaActual() === "oscuro" ? "claro" : "oscuro")}
      className="absolute top-6 right-5 z-10 flex h-10 w-14 items-center rounded-full"
    >
      <span className="flex h-8 w-14 items-center rounded-full border border-borde bg-superficie px-0.5">
        <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-frambuesa text-sobre-frambuesa motion-safe:transition-transform oscuro:translate-x-6">
          <Sol />
          <Luna />
        </span>
      </span>
    </button>
  );
}

const icono = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function Sol() {
  return (
    <svg {...icono} className="h-4 w-4 oscuro:hidden">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  );
}

function Luna() {
  return (
    <svg {...icono} className="hidden h-4 w-4 oscuro:block">
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
    </svg>
  );
}
