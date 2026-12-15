"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { intentar } from "@/components/intentar";
import { Boton } from "@/components/ui";
import { marcarTutorialVisto } from "@/lib/datos/acciones";
import { pasosDeLaGuia, type Estado, type Grupo } from "@/lib/datos/modelo";

/**
 * Guía de primeros pasos, sobre la app de verdad: crear el grupo, invitar con el código y
 * cargar el primer gasto. Con el primer gasto la base la da por terminada y no vuelve.
 */

// «Ya compartí el código» se recuerda solo mientras la pestaña está abierta: si no se sumó
// nadie todavía, la próxima vez se vuelve a sugerir. Es un mini observable (como un
// PropertyChangeSupport de Java) para que la guía se entere cuando se copia desde otra parte.
const CLAVE_COMPARTIO = "convive-guia-compartio";
const oyentes = new Set<() => void>();

export function marcarQueCompartio() {
  try {
    sessionStorage.setItem(CLAVE_COMPARTIO, "1");
  } catch {
    // Sin almacenamiento: la guía igual se completa al cargar el gasto.
  }
  oyentes.forEach((avisar) => avisar());
}

function useCompartio(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    () => {
      try {
        return sessionStorage.getItem(CLAVE_COMPARTIO) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
}

export function GuiaPrimerosPasos({ estado, grupo }: { estado: Estado; grupo?: Grupo }) {
  const compartio = useCompartio();
  const [salteando, empezar] = useTransition();
  const [error, setError] = useState("");
  if (!estado.usuario || estado.usuario.tutorialVisto) return null;

  const pasos = pasosDeLaGuia(estado, compartio);
  // Si está mirando un grupo, la guía apunta a ese; si no, al primero.
  const destino = grupo ?? estado.grupos[0];
  const lista = [
    {
      hecho: pasos.grupo,
      titulo: "Creá o sumate a un grupo",
      texto: "Ponele un nombre, como «Casa» o «Depto». Si te pasaron un código, usalo más abajo.",
      href: "/grupos/nuevo",
    },
    {
      hecho: pasos.invito,
      titulo: "Invitá a los demás",
      texto: "Mandales el link o el código del grupo.",
      href: destino ? `/grupos/${destino.id}#invitar` : null,
    },
    {
      hecho: pasos.gasto,
      titulo: "Cargá el primer gasto",
      texto: "Convive lo reparte solo y les muestra cómo quedan.",
      href: destino ? `/grupos/${destino.id}/gastos/nuevo` : null,
    },
  ];
  const actual = lista.findIndex((p) => !p.hecho);

  function saltear() {
    empezar(async () => {
      const r = await intentar(marcarTutorialVisto);
      setError(r.ok ? "" : r.error);
    });
  }

  return (
    <section aria-label="Primeros pasos" className="flex flex-col gap-3 rounded-3xl border-2 border-durazno bg-superficie p-5">
      <h2 className="font-titulo text-xl font-semibold">Primeros pasos</h2>
      <ol className="flex flex-col gap-3">
        {lista.map((p, n) => {
          const esActual = n === actual;
          const contenido = (
            <>
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold ${
                  p.hecho ? "bg-frambuesa text-sobre-frambuesa" : esActual ? "bg-rubor text-frambuesa" : "bg-rubor text-tinta-suave"
                }`}
              >
                {p.hecho ? "✓" : n + 1}
              </span>
              <span className="min-w-0">
                <span className={`block font-semibold ${p.hecho ? "text-tinta-suave line-through" : ""}`}>
                  {p.titulo}
                  {p.hecho && <span className="sr-only"> (hecho)</span>}
                </span>
                {esActual && <span className="block text-sm text-tinta-suave">{p.texto}</span>}
              </span>
              {esActual && p.href && (
                <span aria-hidden="true" className="ml-auto text-xl text-frambuesa">
                  ›
                </span>
              )}
            </>
          );
          return (
            <li key={p.titulo}>
              {esActual && p.href ? (
                <Link href={p.href} className="flex items-center gap-3 rounded-2xl bg-rubor/60 p-2 -m-2">
                  {contenido}
                </Link>
              ) : (
                <div className="flex items-center gap-3">{contenido}</div>
              )}
            </li>
          );
        })}
      </ol>
      {error && <p className="text-sm font-semibold text-frambuesa">{error}</p>}
      <Boton variante="suave" onClick={saltear} disabled={salteando} className="self-start px-0! text-sm text-tinta-suave">
        Ya sé usarla, saltear la guía
      </Boton>
    </section>
  );
}
