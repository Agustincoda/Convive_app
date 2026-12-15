"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Boton, Campo, MensajeError } from "@/components/ui";
import { codigoDeTexto, esCodigoValido, rutaDeInvitacion } from "@/lib/datos/modelo";

/** Para quien tiene el código (o el link, o el mensaje entero) copiado: lo lleva a la misma invitación. */
export function FormularioCodigo() {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");

  function buscar(e: FormEvent) {
    e.preventDefault();
    const codigo = codigoDeTexto(texto);
    if (!esCodigoValido(codigo)) return setError("El código tiene 8 letras y números, por ejemplo K7MP3QXA.");
    setError("");
    router.push(rutaDeInvitacion(codigo));
  }

  return (
    <form onSubmit={buscar} className="flex flex-col gap-5">
      <Campo
        id="codigo"
        etiqueta="Código o link del grupo"
        placeholder="K7MP3QXA"
        autoComplete="off"
        autoCapitalize="characters"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        maxLength={300}
        autoFocus
      />
      <MensajeError>{error}</MensajeError>
      <Boton type="submit">Buscar el grupo</Boton>
    </form>
  );
}
