"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSesionDelServidor } from "@/components/proveedor-sesion";

/** Si ya entró, la bienvenida no hace falta. (Si le falta el perfil, /inicio la manda a completarlo.) */
export function SiHayCuentaIrAInicio() {
  const { tipo } = useSesionDelServidor();
  const router = useRouter();
  useEffect(() => {
    if (tipo !== "sin_sesion") router.replace("/inicio");
  }, [tipo, router]);
  return null;
}
