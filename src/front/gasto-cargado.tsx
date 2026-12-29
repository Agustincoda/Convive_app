"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

/**
 * «Listo, cargamos el gasto»: el formulario lo deja anotado y la pantalla del grupo lo muestra. Se
 * guarda acá, fuera de los componentes (como un campo static de Java), porque son dos pantallas.
 */
interface Cargado {
  grupoId: string;
  descripcion: string;
}

let ultimo: Cargado | null = null;
const oyentes = new Set<() => void>();

export function anotarGastoCargado(cargado: Cargado | null) {
  ultimo = cargado;
  oyentes.forEach((avisar) => avisar());
}

function escuchar(avisar: () => void) {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}

export function AvisoGastoCargado({ grupoId }: { grupoId: string }) {
  const cargado = useSyncExternalStore(
    escuchar,
    () => ultimo,
    () => null,
  );

  // Al irse del grupo se borra, así no aparece de nuevo al volver. Se mira la dirección porque en
  // desarrollo React corre esto una vez de más, sin que nadie se haya ido.
  useEffect(
    () => () => {
      if (window.location.pathname !== `/grupos/${grupoId}`) anotarGastoCargado(null);
    },
    [grupoId],
  );

  return (
    <div role="status" className="empty:hidden">
      {cargado?.grupoId === grupoId && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3">
          <p className="min-w-0 font-semibold wrap-anywhere">✓ Listo, cargamos «{cargado.descripcion}».</p>
          <Link href={`/grupos/${grupoId}/gastos/nuevo`} className="shrink-0 py-1 font-semibold text-frambuesa">
            Cargar otro ›
          </Link>
        </div>
      )}
    </div>
  );
}
