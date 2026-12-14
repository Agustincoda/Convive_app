"use client";

import Link from "next/link";
import { useEstado } from "@/lib/datos/almacen";
import { avisosSinLeer } from "@/lib/datos/modelo";

/** Barra de arriba: volver (opcional) a la izquierda y la campanita de avisos a la derecha. */
export function BarraSuperior({ volverA, textoVolver = "Volver" }: { volverA?: string; textoVolver?: string }) {
  return (
    <div className="flex items-center justify-between">
      {volverA ? (
        <Link href={volverA} className="-ml-1 px-1 py-1 font-semibold text-frambuesa">
          ‹ {textoVolver}
        </Link>
      ) : (
        <span className="font-semibold text-frambuesa">Convive</span>
      )}
      <div className="flex items-center gap-1">
        <Campanita />
        <BotonPerfil />
      </div>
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

export function Campanita() {
  const estado = useEstado();
  const sinLeer = estado ? avisosSinLeer(estado) : 0;
  return (
    <Link
      href="/avisos"
      aria-label={sinLeer ? `Avisos (${sinLeer} sin leer)` : "Avisos"}
      className="relative rounded-full p-2 text-tinta hover:bg-superficie"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M10 20.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {sinLeer > 0 && (
        <span className="absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-frambuesa px-1 text-xs font-bold text-sobre-frambuesa">
          {sinLeer > 9 ? "9+" : sinLeer}
        </span>
      )}
    </Link>
  );
}
