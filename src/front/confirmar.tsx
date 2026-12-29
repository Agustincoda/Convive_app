"use client";

import { useEffect, useRef } from "react";
import { Boton } from "@/front/ui";

export interface Pregunta {
  titulo: string;
  texto: string;
  /** Lo que dice el botón que sigue adelante: «Borrar», «Sí, me pagó». */
  aceptar: string;
  alAceptar: () => void;
}

/**
 * Cartel para confirmar algo que no se puede deshacer. La pantalla lo deja siempre puesto y le pasa
 * una pregunta para abrirlo o null para cerrarlo. Es un <dialog> del navegador: Escape lo cierra, y
 * mientras está abierto no se puede tocar lo de atrás.
 */
export function Confirmar({ pregunta, alCerrar }: { pregunta: Pregunta | null; alCerrar: () => void }) {
  const cartel = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = cartel.current;
    if (!d || !pregunta) return;
    d.showModal();
    return () => d.close();
  }, [pregunta]);

  return (
    <dialog
      ref={cartel}
      aria-labelledby="confirmar-titulo"
      aria-describedby="confirmar-texto"
      onClose={alCerrar}
      // El contenido ocupa todo el cartel: si el toque cae en el <dialog> mismo, fue afuera.
      onClick={(e) => e.target === e.currentTarget && alCerrar()}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl border border-borde bg-superficie text-tinta backdrop:bg-vino/60"
    >
      {pregunta && (
        <div className="flex flex-col gap-3 p-6">
          <h2 id="confirmar-titulo" className="font-titulo text-xl font-semibold wrap-anywhere">
            {pregunta.titulo}
          </h2>
          <p id="confirmar-texto" className="text-tinta-suave">
            {pregunta.texto}
          </p>
          {/* «Cancelar» va primero: es el que queda elegido al abrir. */}
          <div className="mt-2 flex gap-2">
            <Boton variante="secundario" className="flex-1 px-3! py-3!" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton
              className="flex-1 px-3! py-3!"
              onClick={() => {
                alCerrar();
                pregunta.alAceptar();
              }}
            >
              {pregunta.aceptar}
            </Boton>
          </div>
        </div>
      )}
    </dialog>
  );
}
