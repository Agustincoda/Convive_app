"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useSesionDelServidor } from "@/components/proveedor-sesion";
import type { Estado, Usuario } from "@/lib/datos/modelo";

/**
 * Perfil, grupos y gastos tal como los leyó el servidor (ver sesion.ts).
 * Devuelve null mientras carga o si no hay una cuenta con perfil.
 */
export function useEstado(): Estado | null {
  const sesion = useSesionDelServidor();
  const lista = sesion.tipo === "lista" ? sesion : null;
  return useMemo(
    () => (lista ? { usuario: lista.usuario, grupos: lista.grupos, gastos: lista.gastos, pagos: lista.pagos } : null),
    [lista],
  );
}

// ¿Esta pestaña ya tuvo una sesión abierta? Si después no está, es que se venció. Va fuera del
// componente (como un campo static de Java) para que valga también al cambiar de pantalla.
let estabaAdentro = false;

/** «Cerrar sesión» lo llama antes de salir, para no decirle que se le cerró a quien la cerró. */
export function avisarQueSale() {
  estabaAdentro = false;
}

/**
 * Para pantallas que necesitan cuenta. Sin sesión, manda a la bienvenida (o a entrar de nuevo, si
 * se venció mientras usaba la app); con sesión pero sin perfil, a completarlo. Devuelve null
 * mientras carga o mientras redirige.
 */
export function useSesion(): { estado: Estado; usuario: Usuario } | null {
  const sesion = useSesionDelServidor();
  const estado = useEstado();
  const router = useRouter();
  const destino = { sin_sesion: "/", sin_perfil: "/empezar", lista: null }[sesion.tipo];

  useEffect(() => {
    if (!destino) {
      estabaAdentro = true;
      return;
    }
    router.replace(destino === "/" && estabaAdentro ? "/ingresar?error=sesion" : destino);
  }, [destino, router]);

  if (!estado?.usuario) return null;
  return { estado, usuario: estado.usuario };
}
