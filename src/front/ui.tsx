import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Contenedor de cada pantalla: angosto, pensado para el celular. */
export function Pantalla({ children, centrada = false }: { children: ReactNode; centrada?: boolean }) {
  return (
    <main
      className={`mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-6 pb-12 ${
        // Lo primero de la pantalla no se mete abajo del botón de modo claro u oscuro.
        centrada ? "justify-center" : "[&>header:first-child>:first-child]:pr-16 sm:[&>header:first-child>:first-child]:pr-0"
      }`}
    >
      {children}
    </main>
  );
}

export function Encabezado({
  titulo,
  bajada,
  volverA,
  accion,
}: {
  titulo: string;
  bajada?: ReactNode;
  volverA?: string;
  accion?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2">
      {(volverA || accion) && (
        <div className="flex items-center justify-between">
          {volverA ? (
            <Link href={volverA} className="-ml-1 px-1 py-1 font-semibold text-frambuesa">
              ‹ Volver
            </Link>
          ) : (
            <span />
          )}
          {accion}
        </div>
      )}
      <h1 className="font-titulo text-3xl leading-tight font-semibold">{titulo}</h1>
      {bajada && <p className="text-tinta-suave">{bajada}</p>}
    </header>
  );
}

const estilosBoton = {
  primario: "bg-frambuesa text-sobre-frambuesa font-bold hover:brightness-110",
  secundario: "border border-borde bg-superficie text-tinta font-semibold",
  suave: "text-frambuesa font-semibold underline-offset-4 hover:underline",
} as const;

type Variante = keyof typeof estilosBoton;

function clasesBoton(variante: Variante, className = "") {
  const base =
    variante === "suave"
      ? "px-2 py-2"
      : "rounded-2xl px-6 py-4 text-center transition disabled:opacity-50 disabled:hover:brightness-100";
  return `${base} ${estilosBoton[variante]} ${className}`;
}

export function Boton({
  variante = "primario",
  className,
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return <button type="button" className={clasesBoton(variante, className)} {...props} />;
}

export function BotonLink({
  variante = "primario",
  className,
  ...props
}: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link className={clasesBoton(variante, className)} {...props} />;
}

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-borde bg-superficie p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Campo({
  etiqueta,
  ayuda,
  id,
  ...props
}: ComponentProps<"input"> & { etiqueta: string; ayuda?: ReactNode; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {etiqueta}
      </label>
      <input
        id={id}
        className="rounded-2xl border border-borde bg-superficie px-4 py-3.5 text-tinta outline-none placeholder:text-tinta-suave/80 focus:border-frambuesa"
        {...props}
      />
      {ayuda && <p className="text-sm text-tinta-suave">{ayuda}</p>}
    </div>
  );
}

/** Grupo de opciones tipo «chips», para elegir una sola. */
export function Opciones<T extends string>({
  etiqueta,
  opciones,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  opciones: { valor: T; texto: string; deshabilitada?: boolean }[];
  valor: T;
  alCambiar: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 font-semibold">{etiqueta}</legend>
      <div className="flex flex-wrap gap-2">
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-pressed={valor === o.valor}
            disabled={o.deshabilitada}
            onClick={() => alCambiar(o.valor)}
            className={`rounded-full border px-4 py-2 font-semibold transition disabled:opacity-40 ${
              valor === o.valor
                ? "border-frambuesa bg-frambuesa text-sobre-frambuesa"
                : "border-borde bg-superficie text-tinta"
            }`}
          >
            {o.texto}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function MensajeError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-frambuesa/10 px-4 py-3 font-semibold text-frambuesa">
      {children}
    </p>
  );
}

export function Cargando() {
  return (
    <Pantalla centrada>
      <p className="text-center text-tinta-suave">Cargando…</p>
    </Pantalla>
  );
}

/** Mensaje de un Error para mostrar en pantalla. */
export function textoDeError(e: unknown): string {
  return e instanceof Error ? e.message : "Algo salió mal. Probá de nuevo.";
}

/**
 * Monto grande en Fraunces (saldo, total de un gasto). Achica la letra cuando el monto es
 * largo para que entre en un celular chico: «$ 150.000» va grande, «$ 12.500.000» más chico.
 */
export function MontoGrande({ texto, className = "" }: { texto: string; className?: string }) {
  const largo = texto.length;
  const tamaño = largo <= 9 ? "text-5xl" : largo <= 11 ? "text-4xl" : largo <= 17 ? "text-3xl" : "text-2xl";
  return <p className={`font-titulo font-semibold whitespace-nowrap ${tamaño} ${className}`}>{texto}</p>;
}
