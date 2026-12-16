"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, useRef, type ReactNode } from "react";
import type { Sesion } from "@/back/lecturas/sesion";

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

/** Si los datos llegaron hace menos que esto, no se vuelven a pedir. */
const FRESCOS_MS = 5_000;

/**
 * Trae lo que hicieron los demás. La sesión se lee en el layout, y Next no lo vuelve a correr al
 * pasar de una pantalla a otra: sin esto, un «Ya te pagué» recién se vería al recargar. Se pide de
 * nuevo al cambiar de pantalla y al volver a la app (por ejemplo, después de ir al banco).
 */
export function MantenerAlDia() {
  const sesion = use(ContextoSesion);
  const ruta = usePathname();
  const router = useRouter();
  const ultimaLectura = useRef(0);

  // Cada vez que el servidor manda datos nuevos, la promesa es otra.
  useEffect(() => {
    ultimaLectura.current = Date.now();
  }, [sesion]);

  useEffect(() => {
    async function actualizar() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultimaLectura.current < FRESCOS_MS) return;
      ultimaLectura.current = Date.now();
      // Sin señal, refresh() saca a la persona de la app y pierde lo que escribía: antes se prueba
      // con un archivo chico si hay conexión.
      try {
        await fetch("/icon.svg", { method: "HEAD", cache: "no-store" });
      } catch {
        ultimaLectura.current = 0; // la próxima vez que vuelva, se prueba de nuevo
        return;
      }
      router.refresh();
    }
    actualizar();
    document.addEventListener("visibilitychange", actualizar);
    window.addEventListener("focus", actualizar);
    return () => {
      document.removeEventListener("visibilitychange", actualizar);
      window.removeEventListener("focus", actualizar);
    };
  }, [ruta, router]);

  return null;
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
