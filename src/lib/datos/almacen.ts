"use client";

/**
 * Almacén del front: guarda el estado en localStorage y avisa a las pantallas cuando cambia.
 * Es la única pieza que sabe dónde viven los datos; cuando sumemos el back, se reemplaza esto.
 */
import { useSyncExternalStore } from "react";
import { ESTADO_INICIAL, normalizar, type Entorno, type Estado } from "./modelo";

const CLAVE = "convive:v1";
const oyentes = new Set<() => void>();

let crudoCacheado: string | null = null;
let estadoCacheado: Estado = ESTADO_INICIAL;

function leer(): Estado {
  const crudo = window.localStorage.getItem(CLAVE);
  if (crudo === crudoCacheado) return estadoCacheado;
  crudoCacheado = crudo;
  try {
    const parseado = crudo ? (JSON.parse(crudo) as Estado) : ESTADO_INICIAL;
    estadoCacheado = parseado?.version === 1 ? normalizar(parseado) : ESTADO_INICIAL;
  } catch {
    estadoCacheado = ESTADO_INICIAL;
  }
  return estadoCacheado;
}

function avisar() {
  oyentes.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  // Si se abre la app en otra pestaña, nos enteramos de sus cambios.
  const alCambiarOtraPestana = (e: StorageEvent) => e.key === CLAVE && oyente();
  window.addEventListener("storage", alCambiarOtraPestana);
  return () => {
    oyentes.delete(oyente);
    window.removeEventListener("storage", alCambiarOtraPestana);
  };
}

/**
 * Estado actual. Devuelve null mientras se renderiza en el servidor (no hay localStorage);
 * las pantallas muestran un «Cargando» hasta que el navegador toma el control.
 */
export function useEstado(): Estado | null {
  return useSyncExternalStore(suscribir, leer, () => null);
}

const entorno: Entorno = {
  nuevoId: () => crypto.randomUUID(),
  ahora: () => new Date().toISOString(),
  nuevoCodigo: () => {
    // Sin letras que se confunden (0/O, 1/I).
    const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const azar = crypto.getRandomValues(new Uint32Array(6));
    return Array.from(azar, (n) => letras[n % letras.length]).join("");
  },
};

/**
 * Aplica una operación del modelo y guarda el resultado.
 * Si la operación tira un Error, no se guarda nada y el error sube a la pantalla.
 */
export function aplicar(operacion: (estado: Estado, entorno: Entorno) => Estado): Estado {
  const nuevo = operacion(leer(), entorno);
  window.localStorage.setItem(CLAVE, JSON.stringify(nuevo));
  avisar();
  return nuevo;
}

/** Borra todos los datos de este dispositivo (para probar desde cero). */
export function borrarTodo() {
  window.localStorage.removeItem(CLAVE);
  avisar();
}
