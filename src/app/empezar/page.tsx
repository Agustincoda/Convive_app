"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { BotonGoogle } from "@/front/boton-google";
import { CampoMonto } from "@/front/campo-monto";
import { intentar } from "@/front/intentar";
import { useSesionDelServidor } from "@/front/proveedor-sesion";
import { BotonEnviar } from "@/front/boton-enviar";
import { Boton, Campo, Cargando, Encabezado, MensajeError, Pantalla } from "@/front/ui";
import { crearPerfil } from "@/back/acciones/cuenta";
import { esCodigoValido, rutaDeInvitacion } from "@/reglas/modelo";
import { parsearMonto } from "@/reglas/reparto";

/**
 * Alta de cuenta. Primero entra con Google; al volver, como todavía no tiene perfil, completa
 * su nombre, su ingreso y su alias, que después se usan en todos los grupos.
 * Si llegó por una invitación (?unirse=CÓDIGO), al terminar vuelve a ella.
 */
export default function Empezar() {
  const sesion = useSesionDelServidor();
  const router = useRouter();
  const unirse = useSearchParams().get("unirse") ?? "";
  const invitacion = esCodigoValido(unirse) ? rutaDeInvitacion(unirse) : undefined;

  // Con el perfil listo no hay nada que hacer acá. /inicio muestra la guía de primeros pasos.
  const listo = sesion.tipo === "lista";
  useEffect(() => {
    if (listo) router.replace(invitacion ?? "/inicio");
  }, [listo, invitacion, router]);

  if (sesion.tipo === "lista") return <Cargando />;
  if (sesion.tipo === "sin_perfil") return <CompletarPerfil nombreSugerido={sesion.nombreSugerido} />;
  return (
    <Pantalla>
      <Encabezado
        volverA="/"
        titulo="Creá tu cuenta"
        bajada="Entrás con tu cuenta de Google, así no tenés que acordarte de otra contraseña."
      />
      <BotonGoogle despues={invitacion} />
    </Pantalla>
  );
}

function CompletarPerfil({ nombreSugerido }: { nombreSugerido: string }) {
  const [paso, setPaso] = useState<1 | 2>(1);
  const [nombre, setNombre] = useState(nombreSugerido);
  const [ingreso, setIngreso] = useState("");
  const [alias, setAlias] = useState("");
  const [error, setError] = useState("");
  const [creando, empezar] = useTransition();

  const ingresoCentavos = ingreso.trim() ? parsearMonto(ingreso) : null;

  function seguir(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Contanos cómo te llamás.");
    setError("");
    setPaso(2);
  }

  function crear(e: FormEvent) {
    e.preventDefault();
    if (ingreso.trim() && ingresoCentavos === null) {
      return setError("Escribí el ingreso como un monto, por ejemplo 900.000.");
    }
    setError("");
    empezar(async () => {
      // Si sale bien, la sesión pasa a «lista» y Empezar sigue solo a /inicio.
      const r = await intentar(() => crearPerfil({ nombre, ingresoCentavos, alias }));
      if (!r.ok) setError(r.error);
    });
  }

  if (paso === 1) {
    return (
      <Pantalla>
        <Encabezado titulo="¡Hola! Arranquemos" />
        <form onSubmit={seguir} className="flex flex-col gap-5">
          <Campo
            id="nombre"
            etiqueta="¿Cómo te llamás?"
            placeholder="Juli"
            autoComplete="given-name"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={40}
            autoFocus
          />
          <MensajeError>{error}</MensajeError>
          <BotonEnviar>Seguir</BotonEnviar>
        </form>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Encabezado
        titulo={`Un gusto, ${nombre.trim()}`}
        bajada="Esto lo cargás una sola vez y se usa en todos tus grupos. Lo podés cambiar cuando quieras desde tu perfil."
      />
      <form onSubmit={crear} className="flex flex-col gap-5">
        <CampoMonto
          id="ingreso"
          etiqueta="¿Cuánto ganás por mes?"
          placeholder="900.000"
          valor={ingreso}
          alCambiar={setIngreso}
          autoFocus
          ayuda="Sirve para repartir según lo que gana cada uno; los demás ven solo el porcentaje (quien conoce su propio ingreso podría calcular el tuyo). Si preferís, dejalo para después."
        />
        <Campo
          id="alias"
          etiqueta="Tu alias o CVU"
          placeholder="juli.casa.mp"
          autoComplete="off"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          maxLength={30}
          ayuda="Para que te transfieran cuando les toca pasarte plata. Convive no mueve plata."
        />
        <MensajeError>{error}</MensajeError>
        <div className="flex flex-col gap-2">
          <BotonEnviar disabled={creando}>
            {creando ? "Creando tu cuenta…" : "Crear mi cuenta"}
          </BotonEnviar>
          <Boton variante="suave" onClick={() => setPaso(1)}>
            ‹ Cambiar mi nombre
          </Boton>
        </div>
      </form>
    </Pantalla>
  );
}
