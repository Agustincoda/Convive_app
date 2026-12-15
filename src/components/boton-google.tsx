"use client";

import { useState, useTransition } from "react";
import { intentar } from "@/components/intentar";
import { Boton, MensajeError } from "@/components/ui";
import { entrarConGoogle } from "@/lib/datos/acciones";

/**
 * Lleva a Google a elegir la cuenta. Sirve igual para crear la cuenta que para volver a entrar.
 * `despues`: la invitación a la que volver al terminar.
 */
export function BotonGoogle({ errorInicial = "", despues }: { errorInicial?: string; despues?: string }) {
  const [error, setError] = useState(errorInicial);
  const [yendo, empezar] = useTransition();

  function entrar() {
    setError("");
    empezar(async () => {
      const r = await intentar(() => entrarConGoogle(despues), "No pudimos conectar con Google. Probá de nuevo.");
      if (r && !r.ok) setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Boton onClick={entrar} disabled={yendo}>
        {yendo ? "Abriendo Google…" : "Continuar con Google"}
      </Boton>
      <MensajeError>{error}</MensajeError>
    </div>
  );
}
