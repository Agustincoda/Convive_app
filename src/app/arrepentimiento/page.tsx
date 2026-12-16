import type { Metadata } from "next";
import { Encabezado, Pantalla } from "@/front/ui";
import { FormularioArrepentimiento } from "./formulario";

export const metadata: Metadata = { title: "Botón de arrepentimiento · Convive" };

/** Pedir que se devuelva la compra de Premium. No pide entrar: lo exige la Disposición 954/2025. */
export default function Arrepentimiento() {
  return (
    <Pantalla>
      <Encabezado
        volverA="/"
        titulo="Botón de arrepentimiento"
        bajada="Si compraste Premium hace 10 días o menos, te devolvemos todo. No hace falta que expliques nada."
      />
      <FormularioArrepentimiento />
    </Pantalla>
  );
}
