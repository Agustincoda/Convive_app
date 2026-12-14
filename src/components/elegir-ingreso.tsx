"use client";

import { useState, type FormEvent } from "react";
import { Boton, Campo, MensajeError } from "@/components/ui";
import type { DatosIngreso } from "@/lib/datos/modelo";

/**
 * Botones para entrar con Google o con mail. Por ahora es simulado: no se conecta con Google
 * ni manda mails; cuando esté el back, acá va el ingreso de verdad.
 */
export function ElegirIngreso({
  alElegir,
  error,
  alCambiarForma,
}: {
  alElegir: (datos: DatosIngreso) => void;
  error?: string;
  /** Se llama al pasar de los botones al mail y viceversa (para borrar el error anterior). */
  alCambiarForma?: () => void;
}) {
  const [conMail, setConModoMail] = useState(false);
  const setConMail = (v: boolean) => {
    setConModoMail(v);
    alCambiarForma?.();
  };
  const [email, setEmail] = useState("");

  function seguirConMail(e: FormEvent) {
    e.preventDefault();
    alElegir({ ingresoCon: "mail", email });
  }

  return (
    <div className="flex flex-col gap-4">
      {conMail ? (
        <form onSubmit={seguirConMail} noValidate className="flex flex-col gap-4">
          <Campo
            id="email"
            etiqueta="Tu mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="juli@mail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
          <MensajeError>{error}</MensajeError>
          <Boton type="submit">Seguir</Boton>
          <Boton variante="suave" onClick={() => setConMail(false)}>
            ‹ Elegir otra forma
          </Boton>
        </form>
      ) : (
        <>
          <Boton onClick={() => alElegir({ ingresoCon: "google", email: null })}>Continuar con Google</Boton>
          <Boton variante="secundario" onClick={() => setConMail(true)}>
            Continuar con tu mail
          </Boton>
          <MensajeError>{error}</MensajeError>
        </>
      )}
      <p className="text-center text-sm text-tinta-suave">
        Por ahora es de prueba: la cuenta queda guardada en este dispositivo y no se conecta con Google
        ni te manda mails.
      </p>
    </div>
  );
}
