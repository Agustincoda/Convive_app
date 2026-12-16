"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { Boton } from "@/front/ui";

const sinCambios = () => () => {};

/**
 * El botón que envía un formulario. La pantalla llega dibujada antes que su código: si alguien lo
 * toca en ese momento (pasa en celulares lentos), el navegador envía el formulario por su cuenta,
 * recarga la página y se pierde lo escrito. Por eso queda deshabilitado hasta que todo está listo.
 */
export function BotonEnviar({ disabled, ...props }: Omit<ComponentProps<typeof Boton>, "type">) {
  // false en lo que dibuja el servidor, true apenas React toma el control en el navegador.
  const listo = useSyncExternalStore(sinCambios, () => true, () => false);
  return <Boton {...props} type="submit" disabled={disabled || !listo} />;
}
