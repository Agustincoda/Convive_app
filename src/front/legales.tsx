import Link from "next/link";
import type { ReactNode } from "react";
import { Encabezado, Pantalla } from "@/front/ui";
import { ES_BORRADOR, VIGENTE_DESDE } from "@/reglas/legales";

/** Formato común de los términos y la política de privacidad. */
export function PaginaLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Pantalla>
      <Encabezado volverA="/" titulo={titulo} bajada={`Vigente desde el ${VIGENTE_DESDE}.`} />
      {ES_BORRADOR && (
        <p className="rounded-2xl border-2 border-durazno bg-superficie p-4 font-semibold">
          Borrador: faltan los datos entre corchetes y la revisión de un abogado.
        </p>
      )}
      {children}
    </Pantalla>
  );
}

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
      <h2 className="font-titulo text-xl font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

const enlace = "underline underline-offset-2";

/** Al lado del botón para entrar: con eso alcanza para aceptar, sin una casilla más. */
export function AceptaLosTerminos() {
  return (
    <p className="text-sm text-tinta-suave">
      Al continuar aceptás los{" "}
      <Link href="/terminos" className={enlace}>
        términos
      </Link>{" "}
      y la{" "}
      <Link href="/privacidad" className={enlace}>
        política de privacidad
      </Link>
      .
    </p>
  );
}

/**
 * Links legales al pie. El botón de arrepentimiento es obligatorio en Argentina si se vende por
 * internet (Disposición 954/2025): a la vista desde la primera pantalla y sin pedir cuenta.
 */
export function PieLegal({ seVendePremium }: { seVendePremium: boolean }) {
  return (
    <footer className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-tinta-suave">
      <Link href="/terminos" className="py-2">
        Términos
      </Link>
      <Link href="/privacidad" className="py-2">
        Privacidad
      </Link>
      {seVendePremium && (
        <Link href="/arrepentimiento" className="py-2 font-semibold">
          Botón de arrepentimiento
        </Link>
      )}
    </footer>
  );
}
