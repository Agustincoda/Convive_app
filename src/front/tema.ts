/**
 * Modo claro u oscuro. El tema vigente es el atributo data-tema de <html>: con eso globals.css
 * elige los colores. Si la persona no eligió, se sigue lo que tenga puesto el celular o la compu.
 */
export type Tema = "claro" | "oscuro";

// Sin el prefijo «convive:»: BorrarDatosViejos descarta todo lo que empiece así.
const CLAVE = "tema";
const SISTEMA_OSCURO = "(prefers-color-scheme: dark)";

/**
 * Corre en <head>, antes de que se dibuje nada. Si se esperara a React, quien usa el modo oscuro
 * vería un destello claro cada vez que abre la app. Es un texto fijo: no lleva datos de nadie.
 */
export const GUION_DEL_TEMA = `(function(){var t;try{t=localStorage.getItem("${CLAVE}")}catch(e){}if(t!=="claro"&&t!=="oscuro")t=matchMedia("${SISTEMA_OSCURO}").matches?"oscuro":"claro";document.documentElement.dataset.tema=t})()`;

function elegido(): Tema | null {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === "claro" || t === "oscuro" ? t : null;
  } catch {
    return null; // modo privado estricto: no hay nada guardado
  }
}

const oyentes = new Set<() => void>();

function aplicar(tema: Tema) {
  const raiz = document.documentElement;
  raiz.dataset.tema = tema;
  // La barra de arriba del celular acompaña el fondo de la app.
  const fondo = getComputedStyle(raiz).getPropertyValue("--rubor").trim();
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", fondo);
  for (const avisar of oyentes) avisar();
}

/** Vuelve a aplicar lo elegido o, si no eligió, lo del sistema. */
export function sincronizarTema() {
  aplicar(elegido() ?? (matchMedia(SISTEMA_OSCURO).matches ? "oscuro" : "claro"));
}

export function elegirTema(tema: Tema) {
  try {
    localStorage.setItem(CLAVE, tema);
  } catch {
    // No se puede guardar: vale hasta que cierre la página.
  }
  aplicar(tema);
}

export function temaActual(): Tema {
  return document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro";
}

/** Avisa cuando cambia el tema: por el botón, por otra pestaña o porque cambió el del sistema. */
export function escucharTema(avisar: () => void) {
  const sistema = matchMedia(SISTEMA_OSCURO);
  const otraPestaña = (e: StorageEvent) => {
    if (e.key === CLAVE || e.key === null) sincronizarTema();
  };
  oyentes.add(avisar);
  sistema.addEventListener("change", sincronizarTema);
  window.addEventListener("storage", otraPestaña);
  return () => {
    oyentes.delete(avisar);
    sistema.removeEventListener("change", sincronizarTema);
    window.removeEventListener("storage", otraPestaña);
  };
}
