"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Next no destruye una pantalla al salir: la esconde y, si volvés, aparece como la dejaste. Sirve
 * para no perder un borrador, pero un formulario ya enviado tiene que volver vacío.
 *
 * Devuelve `[vuelta, terminar]`: la pantalla usa `key={vuelta}` y llama a `terminar()` cuando ya
 * guardó. Al salir cambia la clave y React la arma de nuevo, como un `new` en Java.
 */
export function useReinicioAlSalir(): [vuelta: number, terminar: () => void] {
  const [vuelta, setVuelta] = useState(0);
  const termino = useRef(false);

  // Lo que devuelve un efecto corre al irse de la pantalla (también cuando Next la esconde).
  useLayoutEffect(
    () => () => {
      if (!termino.current) return;
      termino.current = false;
      setVuelta((v) => v + 1);
    },
    [],
  );

  return [
    vuelta,
    useCallback(() => {
      termino.current = true;
    }, []),
  ];
}
