"use client";

import { createContext, use, useEffect, type ReactNode } from "react";
import type { Sesion } from "@/lib/datos/sesion";

/**
 * Pone la sesión que leyó el servidor al alcance de cualquier pantalla. Llega como una promesa
 * (un CompletableFuture de Java): la pantalla se empieza a mostrar sin esperarla.
 */
const ContextoSesion = createContext<Promise<Sesion> | null>(null);

export function ProveedorSesion({ sesion, children }: { sesion: Promise<Sesion>; children: ReactNode }) {
  return <ContextoSesion value={sesion}>{children}</ContextoSesion>;
}

/** Quién está usando la app. Mientras el servidor responde, React muestra el «Cargando» de arriba. */
export function useSesionDelServidor(): Sesion {
  const promesa = use(ContextoSesion);
  if (!promesa) throw new Error("useSesionDelServidor se usa dentro de ProveedorSesion.");
  return use(promesa);
}

/**
 * Hasta la etapa 3 los gastos se guardaban en el navegador. Ahora viven en la base: lo que
 * haya quedado guardado de antes se descarta.
 */
export function BorrarDatosViejos() {
  useEffect(() => {
    try {
      for (const clave of Object.keys(localStorage)) {
        if (clave.startsWith("convive:")) localStorage.removeItem(clave);
      }
    } catch {
      // Sin acceso al almacenamiento (modo privado estricto): no hay nada que borrar.
    }
  }, []);
  return null;
}
