"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BarraSuperior } from "@/front/barra";
import { GuiaPrimerosPasos } from "@/front/guia";
import { Boton, BotonLink, Cargando, Encabezado, Pantalla, Tarjeta } from "@/front/ui";
import { useSesion } from "@/front/useSesion";
import {
  LIMITE_GRUPOS,
  gastosDe,
  miIdEn,
  nombreEn,
  pagosConfirmados,
  pagosPorConfirmar,
  partesPorPasar,
  puedeCrearGrupo,
  situacionEnCero,
  type Estado,
  type Grupo,
} from "@/reglas/modelo";
import { cuentasConCadaUno, formatearPesos } from "@/reglas/reparto";

/** Mis grupos: la pantalla de inicio después de ingresar. */
export function MisGrupos({ pie }: { pie: ReactNode }) {
  const sesion = useSesion();
  if (!sesion) return <Cargando />;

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

      <GuiaPrimerosPasos estado={estado} />

      <PorConfirmar estado={estado} />

      <TeTocaPasar estado={estado} />

      {grupos.length > 0 && (
        <ul className="flex flex-col gap-3">
          {grupos.map((g) => (
            <TarjetaGrupo key={g.id} estado={estado} grupo={g} />
          ))}
        </ul>
      )}

      {puedeCrear ? (
        <div className="flex flex-col gap-3">
          <BotonLink href="/grupos/nuevo" variante={grupos.length ? "secundario" : "primario"}>
            {grupos.length ? "+ Crear otro grupo" : "Crear mi grupo"}
          </BotonLink>
          <BotonLink href="/unirse" variante="secundario">
            Tengo un código para unirme
          </BotonLink>
        </div>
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

      {!puedeCrear && (
        <BotonLink href="/unirse" variante="secundario">
          Tengo un código para unirme
        </BotonLink>
      )}

      {pie}
    </Pantalla>
  );
}

function TarjetaGrupo({ estado, grupo }: { estado: Estado; grupo: Grupo }) {
  const yo = miIdEn(estado, grupo);
  const gastos = gastosDe(estado, grupo.id);
  const cuentas = yo ? cuentasConCadaUno(yo, gastos, pagosConfirmados(estado, grupo.id)) : {};
  const total = Object.values(cuentas).reduce((s, v) => s + v, 0);
  const cantidad = grupo.integrantes.length;

  let saldo: string;
  if (gastos.length === 0) saldo = "Todavía sin gastos";
  else if (total > 0) saldo = `Te tienen que pasar ${formatearPesos(total)}`;
  else if (total < 0) saldo = `Tenés que pasar ${formatearPesos(-total)}`;
  else saldo = yo ? situacionEnCero(estado, grupo.id, yo).texto : "Están a mano";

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

/** Pagos que me avisaron y esperan que confirme. Hasta que haya notificaciones, se ven acá. */
function PorConfirmar({ estado }: { estado: Estado }) {
  const pagos = pagosPorConfirmar(estado);
  if (pagos.length === 0) return null;
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h2 className="font-titulo text-xl font-semibold">Para confirmar</h2>
      <ul className="flex flex-col divide-y divide-borde">
        {pagos.map((p) => {
          const grupo = estado.grupos.find((g) => g.id === p.grupoId);
          const gasto = estado.gastos.find((g) => g.id === p.gastoId);
          if (!grupo || !gasto) return null;
          return (
            <li key={`${p.gastoId}-${p.de}`}>
              <Link href={`/grupos/${p.grupoId}/gastos/${p.gastoId}`} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {nombreEn(grupo, p.de)} avisó que te pasó{" "}
                    <span className="whitespace-nowrap">{formatearPesos(p.montoCentavos)}</span>
                  </span>
                  <span className="block truncate text-sm text-tinta-suave">
                    {gasto.descripcion} · {grupo.nombre}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-frambuesa">¿Te llegó? ›</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Tarjeta>
  );
}

/** Cuántas partes se muestran de entrada, para que los grupos no queden muy abajo. */
const PARTES_A_MOSTRAR = 3;

/** Lo que me toca pasar en todos mis grupos. Cada una lleva a su gasto, donde están el alias y «Ya te pagué». */
function TeTocaPasar({ estado }: { estado: Estado }) {
  const [verTodas, setVerTodas] = useState(false);
  const partes = partesPorPasar(estado);
  if (partes.length === 0) return null;
  const visibles = verTodas ? partes : partes.slice(0, PARTES_A_MOSTRAR);
  const faltan = partes.length - visibles.length;
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h2 className="font-titulo text-xl font-semibold">Te toca pasar</h2>
      <ul className="flex flex-col divide-y divide-borde">
        {visibles.map(({ gasto, montoCentavos }) => {
          const grupo = estado.grupos.find((g) => g.id === gasto.grupoId);
          if (!grupo) return null;
          return (
            <li key={gasto.id}>
              <Link href={`/grupos/${gasto.grupoId}/gastos/${gasto.id}`} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold">
                    <span className="whitespace-nowrap">{formatearPesos(montoCentavos)}</span> a{" "}
                    {nombreEn(grupo, gasto.pagadoPor)}
                  </span>
                  <span className="block truncate text-sm text-tinta-suave">
                    {gasto.descripcion} · {grupo.nombre}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-frambuesa">Pasar ›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {faltan > 0 && (
        <Boton variante="suave" onClick={() => setVerTodas(true)} className="self-start px-0!">
          Ver {faltan} más
        </Boton>
      )}
    </Tarjeta>
  );
}
