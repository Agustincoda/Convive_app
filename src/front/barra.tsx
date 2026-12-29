"use client";

import Link from "next/link";
import { useEstado } from "@/front/useSesion";

/**
 * Barra de arriba: volver (opcional) a la izquierda y el perfil a la derecha. En el celular deja
 * lugar para el botón de modo claro u oscuro, que está en todas las pantallas (ver layout.tsx).
 * La campanita de avisos vuelve cuando lleguen las notificaciones; mientras, los pagos para
 * confirmar se ven en el inicio y en cada gasto.
 */
export function BarraSuperior({ volverA, textoVolver = "Volver" }: { volverA?: string; textoVolver?: string }) {
  return (
    <div className="flex items-center justify-between pr-16 sm:pr-0">
      {volverA ? (
        <Link href={volverA} className="-ml-1 px-1 py-1 font-semibold text-frambuesa">
          ‹ {textoVolver}
        </Link>
      ) : (
        <span className="font-semibold text-frambuesa">Convive</span>
      )}
      <BotonPerfil />
    </div>
  );
}

/** Círculo con la inicial: lleva al perfil. */
export function BotonPerfil() {
  const estado = useEstado();
  const nombre = estado?.usuario?.nombre ?? "";
  return (
    <Link
      href="/perfil"
      aria-label="Tu perfil"
      className="-mr-1 flex h-10 w-10 items-center justify-center rounded-full p-1 hover:bg-superficie"
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 items-center justify-center rounded-full bg-rubor font-bold text-frambuesa ring-2 ring-frambuesa/40"
      >
        {nombre.charAt(0).toUpperCase() || "·"}
      </span>
    </Link>
  );
}
