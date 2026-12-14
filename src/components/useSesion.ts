"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useEstado } from "@/lib/datos/almacen";
import { haySesion, type Estado, type Usuario } from "@/lib/datos/modelo";

/**
 * Para pantallas que necesitan cuenta y sesión abierta. Si no hay, manda a la bienvenida
 * (desde ahí se crea la cuenta o se vuelve a entrar). Devuelve null mientras carga o mientras redirige.
 */
export function useSesion(): { estado: Estado; usuario: Usuario } | null {
  const estado = useEstado();
  const router = useRouter();
  const destino = estado === null || haySesion(estado) ? null : "/";

  useEffect(() => {
    if (destino) router.replace(destino);
  }, [destino, router]);

  if (!estado?.usuario || !haySesion(estado)) return null;
  return { estado, usuario: estado.usuario };
}
