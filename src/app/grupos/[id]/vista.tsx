"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BarraSuperior } from "@/components/barra";
import { CampoMonto } from "@/components/campo-monto";
import { useSesion } from "@/components/useSesion";
import {
  Boton,
  BotonLink,
  Campo,
  Cargando,
  Encabezado,
  MensajeError,
  MontoGrande,
  Pantalla,
  Tarjeta,
  textoDeError,
} from "@/components/ui";
import { aplicar } from "@/lib/datos/almacen";
import {
  agregarIntegrante,
  gastosDe,
  integrantesDe,
  miIdEn,
  pagosConfirmados,
  situacionPara,
  listaDeGastos,
  puedeVerHistorialCompleto,
  SALDADOS_A_MOSTRAR,
  type Estado,
  type GastoGuardado,
  type Grupo,
  type Integrante,
  type SituacionGasto,
} from "@/lib/datos/modelo";
import {
  cuentasConCadaUno,
  formatearPesos,
  parsearMonto,
  porcentajes,
} from "@/lib/reparto";

export function VistaGrupo() {
  const { id } = useParams<{ id: string }>();
  const sesion = useSesion();
  if (!sesion) return <Cargando />;

  const { estado } = sesion;
  const grupo = estado.grupos.find((g) => g.id === id);
  const yo = grupo ? miIdEn(estado, grupo) : null;

  if (!grupo || !yo) {
    return (
      <Pantalla centrada>
        <Encabezado titulo="No encontramos este grupo" bajada="Puede que se haya borrado o que el link esté mal." />
        <BotonLink href="/inicio">Ir al inicio</BotonLink>
      </Pantalla>
    );
  }

  const integrantes = integrantesDe(estado, grupo);
  const nombres = Object.fromEntries(integrantes.map((i) => [i.id, i.id === yo ? "Vos" : i.nombre]));
  const gastos = gastosDe(estado, grupo.id);
  const lista = listaDeGastos(estado, grupo.id);

  return (
    <Pantalla>
      <BarraSuperior volverA="/inicio" textoVolver="Mis grupos" />
      <Encabezado
        titulo={grupo.nombre}
        bajada={grupo.tipo === "pareja" ? "En pareja" : `Grupo de ${integrantes.length}`}
      />

      <BloqueSaldo
        estado={estado}
        yo={yo}
        integrantes={integrantes}
        gastos={gastos}
        nombres={nombres}
        grupo={grupo}
      />

      <BotonLink href={`/grupos/${grupo.id}/gastos/nuevo`}>+ Cargar un gasto</BotonLink>

      <Integrantes grupo={grupo} integrantes={integrantes} yo={yo} />

      <section className="flex flex-col gap-3">
        <h2 className="font-titulo text-xl font-semibold">Gastos</h2>
        {gastos.length === 0 ? (
          <p className="text-tinta-suave">
            Todavía no hay gastos. Cargá el primero y Convive lo reparte solo.
          </p>
        ) : lista.pendientes.length === 0 ? (
          <p className="text-tinta-suave">No queda nada pendiente: están todos saldados.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {lista.pendientes.map((g) => (
              <ItemGasto key={g.id} estado={estado} gasto={g} yo={yo} nombres={nombres} />
            ))}
          </ul>
        )}
      </section>

      <Saldados estado={estado} grupoId={grupo.id} yo={yo} nombres={nombres} />
    </Pantalla>
  );
}

function BloqueSaldo({
  estado,
  yo,
  integrantes,
  gastos,
  nombres,
  grupo,
}: {
  estado: Estado;
  yo: string;
  integrantes: Integrante[];
  gastos: GastoGuardado[];
  nombres: Record<string, string>;
  grupo: Grupo;
}) {
  // Los pagos confirmados («Sí, me llegó») ya descuentan; los avisados todavía no.
  const cuentas = cuentasConCadaUno(yo, gastos, pagosConfirmados(estado, grupo.id));
  const total = Object.values(cuentas).reduce((s, v) => s + v, 0);
  const personas = Object.keys(cuentas);

  let titulo: string;
  if (personas.length === 0) titulo = gastos.length ? "Están a mano" : "Todavía no hay cuentas";
  else if (personas.length === 1 && total > 0) titulo = `${nombres[personas[0]]} te tiene que pasar`;
  else if (personas.length === 1 && total < 0) titulo = `Le tenés que pasar a ${nombres[personas[0]]}`;
  else if (total > 0) titulo = "En total te tienen que pasar";
  else if (total < 0) titulo = "En total tenés que pasar";
  else titulo = "En total quedan a mano";

  // En pareja con todos los ingresos cargados, mostramos cuánto pone cada uno.
  const conIngreso = integrantes.every((i) => i.ingresoCentavos);
  const pct =
    grupo.tipo === "pareja" && integrantes.length >= 2 && conIngreso
      ? porcentajes(Object.fromEntries(integrantes.map((i) => [i.id, i.ingresoCentavos ?? 0])))
      : null;

  return (
    <section className="rounded-3xl bg-vino p-6 text-sobre-vino" aria-label="Saldo">
      <p>{titulo}</p>
      {(personas.length > 0 || gastos.length > 0) && (
        <MontoGrande texto={formatearPesos(Math.abs(total))} />
      )}
      {personas.length > 1 && (
        <ul className="mt-4 flex flex-col gap-1 text-sm">
          {personas.map((id) => (
            <li key={id}>
              {cuentas[id] > 0
                ? `${nombres[id]} te tiene que pasar ${formatearPesos(cuentas[id])}`
                : `Le tenés que pasar ${formatearPesos(-cuentas[id])} a ${nombres[id]}`}
            </li>
          ))}
        </ul>
      )}
      {pct && (
        <p className="mt-3 text-sm opacity-80">
          {integrantes
            .map((i) => `${nombres[i.id] === "Vos" ? "Vos ponés" : `${nombres[i.id]}`} el ${Math.round(pct[i.id])} %`)
            .join(" · ")}
        </p>
      )}
    </section>
  );
}

function Integrantes({
  grupo,
  integrantes,
  yo,
}: {
  grupo: Grupo;
  integrantes: Integrante[];
  yo: string;
}) {
  const soloYo = integrantes.length === 1;
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [ingreso, setIngreso] = useState("");
  const [alias, setAlias] = useState("");
  const [error, setError] = useState("");

  function agregar(e: FormEvent) {
    e.preventDefault();
    const ingresoCentavos = ingreso.trim() ? parsearMonto(ingreso) : null;
    if (ingreso.trim() && ingresoCentavos === null) {
      return setError("Escribí el ingreso como un monto, por ejemplo 600.000.");
    }
    try {
      aplicar((s, ent) => agregarIntegrante(s, grupo.id, { nombre, ingresoCentavos, alias }, ent));
      setNombre("");
      setIngreso("");
      setAlias("");
      setError("");
      setAbierto(false);
    } catch (err) {
      setError(textoDeError(err));
    }
  }

  return (
    <Tarjeta className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-titulo text-xl font-semibold">
          {grupo.tipo === "pareja" ? "Ustedes" : "Integrantes"}
        </h2>
        {!abierto && (
          <Boton variante="suave" onClick={() => setAbierto(true)}>
            + Sumar
          </Boton>
        )}
      </div>

      <ul className="flex flex-wrap gap-2">
        {integrantes.map((i) => (
          <li key={i.id} className="rounded-full bg-rubor px-3 py-1.5 font-semibold">
            {i.id === yo ? `${i.nombre} (vos)` : i.nombre}
          </li>
        ))}
      </ul>

      {soloYo && !abierto && (
        <p className="text-sm text-tinta-suave">
          Ya podés cargar gastos. Cuando quieras, sumá a {grupo.tipo === "pareja" ? "tu pareja" : "los demás"}.
        </p>
      )}

      {abierto && (
        <form onSubmit={agregar} className="flex flex-col gap-4 border-t border-borde pt-4">
          <p className="text-sm text-tinta-suave">
            Por ahora se suman a mano, para probar. Más adelante van a entrar con el código del grupo (
            <span className="font-bold">{grupo.codigo}</span>).
          </p>
          <Campo
            id="nombre-integrante"
            etiqueta="Nombre"
            placeholder="Juli"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={40}
            autoFocus
          />
          <CampoMonto
            id="ingreso-integrante"
            etiqueta="Ingreso por mes (opcional)"
            placeholder="600.000"
            valor={ingreso}
            alCambiar={setIngreso}
            ayuda="Hace falta para repartir según lo que gana cada uno."
          />
          <Campo
            id="alias-integrante"
            etiqueta="Alias o CVU (opcional)"
            placeholder="juli.mp"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            maxLength={60}
          />
          <MensajeError>{error}</MensajeError>
          <div className="flex gap-2">
            <Boton type="submit" className="flex-1">
              Sumar
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => {
                setAbierto(false);
                setError("");
              }}
            >
              Cancelar
            </Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  );
}


/**
 * Gastos ya saldados. Gratis ve los últimos 10; con Premium puede abrir el historial completo.
 * Los que no se muestran no se borran.
 */
function Saldados({
  estado,
  grupoId,
  yo,
  nombres,
}: {
  estado: Estado;
  grupoId: string;
  yo: string;
  nombres: Record<string, string>;
}) {
  const [verTodos, setVerTodos] = useState(false);
  const premium = puedeVerHistorialCompleto(estado);
  const { saldados, saldadosSinMostrar } = listaDeGastos(
    estado,
    grupoId,
    premium && verTodos ? Infinity : SALDADOS_A_MOSTRAR,
  );
  if (saldados.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-titulo text-xl font-semibold">Ya saldados</h2>
      <ul className="flex flex-col gap-3">
        {saldados.map((g) => (
          <ItemGasto key={g.id} estado={estado} gasto={g} yo={yo} nombres={nombres} saldado />
        ))}
      </ul>
      {premium && saldadosSinMostrar > 0 && (
        <Boton variante="secundario" onClick={() => setVerTodos(true)}>
          Ver todos ({saldadosSinMostrar} más)
        </Boton>
      )}
      {premium && verTodos && saldados.length > SALDADOS_A_MOSTRAR && (
        <Boton variante="suave" onClick={() => setVerTodos(false)}>
          Ver solo los últimos {SALDADOS_A_MOSTRAR}
        </Boton>
      )}
      {!premium && saldadosSinMostrar > 0 && (
        <p className="text-center text-sm text-tinta-suave">
          Se muestran los últimos {SALDADOS_A_MOSTRAR}.{" "}
          <Link href="/perfil#premium" className="font-semibold text-frambuesa">
            Con Premium ves todo el historial ›
          </Link>
        </p>
      )}
    </section>
  );
}

function ItemGasto({
  estado,
  gasto,
  yo,
  nombres,
  saldado = false,
}: {
  estado: Estado;
  gasto: GastoGuardado;
  yo: string;
  nombres: Record<string, string>;
  /** El gasto ya se pagó completo: se muestra apagado y con el monto tachado. */
  saldado?: boolean;
}) {
  const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" }).format(new Date(gasto.fecha));
  const quienPago = gasto.pagadoPor === yo ? "Pagaste vos" : `Pagó ${nombres[gasto.pagadoPor] ?? "alguien"}`;
  const situacion: SituacionGasto = saldado ? { tipo: "saldado" } : situacionPara(estado, gasto, yo);

  let etiqueta: { texto: string; destacada: boolean };
  switch (situacion.tipo) {
    case "saldado":
      etiqueta = { texto: "✓ Saldado", destacada: false };
      break;
    case "me_tienen_que_pasar":
      etiqueta = { texto: `Falta que te pasen ${formatearPesos(situacion.montoCentavos)}`, destacada: true };
      break;
    case "tengo_que_pasar":
      etiqueta = situacion.avisado
        ? { texto: "Avisaste que pagaste", destacada: false }
        : { texto: `Te toca pasar ${formatearPesos(situacion.montoCentavos)}`, destacada: true };
      break;
    default:
      etiqueta = { texto: "Pendiente entre otros", destacada: false };
  }

  return (
    <li>
      <Link
        href={`/grupos/${gasto.grupoId}/gastos/${gasto.id}`}
        className={`block rounded-3xl border p-4 transition hover:border-frambuesa ${
          saldado ? "border-borde/60 bg-superficie/40" : "border-borde bg-superficie"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`truncate font-bold ${saldado ? "text-tinta-suave" : ""}`}>{gasto.descripcion}</p>
            <p className="text-sm text-tinta-suave">
              {gasto.categoria} · {fecha} · {quienPago}
            </p>
          </div>
          <p
            className={`font-titulo text-xl font-semibold whitespace-nowrap ${
              saldado ? "text-tinta-suave line-through decoration-2" : ""
            }`}
          >
            {saldado && <span className="sr-only">Saldado: </span>}
            {formatearPesos(gasto.montoCentavos)}
          </p>
        </div>
        <p className={`mt-2 text-sm font-semibold ${etiqueta.destacada ? "text-frambuesa" : "text-tinta-suave"}`}>
          {etiqueta.texto}
        </p>
      </Link>
    </li>
  );
}
