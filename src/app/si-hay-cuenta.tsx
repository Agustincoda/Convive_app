"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useEstado } from "@/lib/datos/almacen";
import { haySesion } from "@/lib/datos/modelo";

/** Si ya hay una sesión abierta en este dispositivo, la bienvenida no hace falta. */
export function SiHayCuentaIrAInicio() {
  const estado = useEstado();
  const router = useRouter();
  const hayCuenta = estado !== null && haySesion(estado);
  useEffect(() => {
    if (hayCuenta) router.replace("/inicio");
  }, [hayCuenta, router]);
  return null;
}
