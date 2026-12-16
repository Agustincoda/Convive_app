"use client";

import { useState, useTransition, type FormEvent } from "react";
import { pedirArrepentimiento } from "@/back/acciones/premium";
import { intentar } from "@/front/intentar";
import { BotonEnviar } from "@/front/boton-enviar";
import { Campo, MensajeError, Tarjeta } from "@/front/ui";

export function FormularioArrepentimiento() {
  const [mail, setMail] = useState("");
  const [pago, setPago] = useState("");
  const [error, setError] = useState("");
  const [codigo, setCodigo] = useState("");
  const [enviando, empezar] = useTransition();

  function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    empezar(async () => {
      const r = await intentar(() => pedirArrepentimiento({ mail, pago }));
      if (r.ok) setCodigo(r.codigo);
      else setError(r.error);
    });
  }

  if (codigo) {
    return (
      <Tarjeta className="flex flex-col gap-2">
        <p role="status" className="font-semibold">
          Recibimos tu pedido. Este es tu código:
        </p>
        <p className="font-titulo text-3xl font-semibold">{codigo}</p>
        <p className="text-sm text-tinta-suave">
          Guardalo o sacale una captura. La plata vuelve por el mismo medio con el que pagaste.
        </p>
      </Tarjeta>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <Campo
        id="mail"
        etiqueta="Mail con el que entrás a Convive"
        type="email"
        autoComplete="email"
        value={mail}
        onChange={(e) => setMail(e.target.value)}
        maxLength={254}
      />
      <Campo
        id="pago"
        etiqueta="Número de pago (opcional)"
        inputMode="numeric"
        autoComplete="off"
        value={pago}
        onChange={(e) => setPago(e.target.value)}
        maxLength={40}
        ayuda="Está en el comprobante de Mercado Pago. Nos ayuda a encontrarlo más rápido."
      />
      <MensajeError>{error}</MensajeError>
      <BotonEnviar disabled={enviando}>
        {enviando ? "Enviando…" : "Quiero la devolución"}
      </BotonEnviar>
    </form>
  );
}
