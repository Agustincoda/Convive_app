"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BarraSuperior } from "@/components/barra";
import { BotonLink, Cargando, Encabezado, Pantalla, Tarjeta } from "@/components/ui";
import { useSesion } from "@/components/useSesion";
import {
  LIMITE_GRUPOS,
  gastosDe,
  integrantesDe,
  miIdEn,
  pagosConfirmados,
  puedeCrearGrupo,
  type Estado,
  type Grupo,
} from "@/lib/datos/modelo";
import { cuentasConCadaUno, formatearPesos } from "@/lib/reparto";

/** Mis grupos: la pantalla de inicio después de ingresar. */
export default function MisGrupos() {
  const sesion = useSesion();
  const router = useRouter();
  // El tutorial se ve una vez: si todavía no lo vio (por ejemplo, cerró la app a la mitad), va primero.
  const faltaTutorial = sesion !== null && !sesion.usuario.tutorialVisto;
  useEffect(() => {
    if (faltaTutorial) router.replace("/tutorial");
  }, [faltaTutorial, router]);

  if (!sesion || faltaTutorial) return <Cargando />;

  const { estado, usuario } = sesion;
  const { grupos } = estado;
  const puedeCrear = puedeCrearGrupo(estado);

  return (
    <Pantalla>
      <BarraSuperior />
      <Encabezado
        titulo={`Hola, ${usuario.nombre}`}
        bajada={
          grupos.length
            ? "Así están las cuentas en tus grupos."
            : "Armá el grupo con quien comparten gastos: tu pareja, tus roomies o tus amigos."
        }
      />

      {grupos.length > 0 && (
        <ul className="flex flex-col gap-3">
          {grupos.map((g) => (
            <TarjetaGrupo key={g.id} estado={estado} grupo={g} />
          ))}
        </ul>
      )}

      {puedeCrear ? (
        <BotonLink href="/grupos/nuevo" variante={grupos.length ? "secundario" : "primario"}>
          {grupos.length ? "+ Crear otro grupo" : "Crear mi grupo"}
        </BotonLink>
      ) : (
        <Tarjeta className="flex flex-col gap-1">
          <p className="font-semibold">¿Querés otro grupo?</p>
          <p className="text-sm text-tinta-suave">
            En el plan gratis tenés {LIMITE_GRUPOS.gratis} grupo. Con Premium podés tener todos los que quieras:
            tu casa, tus amigos, un viaje.
          </p>
          <Link href="/perfil#premium" className="mt-2 self-start font-semibold text-frambuesa">
            Ver Premium ›
          </Link>
        </Tarjeta>
      )}
    </Pantalla>
  );
}

function TarjetaGrupo({ estado, grupo }: { estado: Estado; grupo: Grupo }) {
  const yo = miIdEn(estado, grupo);
  const gastos = gastosDe(estado, grupo.id);
  const cuentas = yo ? cuentasConCadaUno(yo, gastos, pagosConfirmados(estado, grupo.id)) : {};
  const total = Object.values(cuentas).reduce((s, v) => s + v, 0);
  const cantidad = integrantesDe(estado, grupo).length;

  let saldo: string;
  if (gastos.length === 0) saldo = "Todavía sin gastos";
  else if (total > 0) saldo = `Te tienen que pasar ${formatearPesos(total)}`;
  else if (total < 0) saldo = `Tenés que pasar ${formatearPesos(-total)}`;
  else saldo = "Están a mano";

  return (
    <li>
      <Link
        href={`/grupos/${grupo.id}`}
        className="flex items-center justify-between gap-3 rounded-3xl border border-borde bg-superficie p-5 transition hover:border-frambuesa"
      >
        <div className="min-w-0">
          <p className="truncate font-titulo text-xl font-semibold">{grupo.nombre}</p>
          <p className="text-sm text-tinta-suave">
            {grupo.tipo === "pareja" ? "En pareja" : `Grupo de ${cantidad}`}
          </p>
          <p className={`mt-2 font-semibold ${total !== 0 ? "text-frambuesa" : ""}`}>{saldo}</p>
        </div>
        <span aria-hidden="true" className="text-2xl text-tinta-suave">
          ›
        </span>
      </Link>
    </li>
  );
}
