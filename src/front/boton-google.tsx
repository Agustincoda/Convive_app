"use client";

import { useState, useTransition } from "react";
import { intentar } from "@/front/intentar";
import { AceptaLosTerminos } from "@/front/legales";
import { Boton, MensajeError } from "@/front/ui";
import { entrarConGoogle } from "@/back/acciones/cuenta";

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
      <AceptaLosTerminos />
    </div>
  );
}
