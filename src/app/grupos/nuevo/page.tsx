"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { intentar } from "@/front/intentar";
import { useReinicioAlSalir } from "@/front/useReinicioAlSalir";
import { useSesion } from "@/front/useSesion";
import { BotonEnviar } from "@/front/boton-enviar";
import { BotonLink, Campo, Cargando, Encabezado, MensajeError, Opciones, Pantalla } from "@/front/ui";
import { crearGrupo } from "@/back/acciones/grupos";
import { puedeCrearGrupo } from "@/reglas/modelo";
import type { TipoEspacio } from "@/reglas/reparto";

export default function NuevoGrupo() {
  const [vuelta, terminar] = useReinicioAlSalir();
  return <ArmarGrupo key={vuelta} alCrear={terminar} />;
}

function ArmarGrupo({ alCrear }: { alCrear: () => void }) {
  const sesion = useSesion();
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoEspacio>("pareja");
  const [error, setError] = useState("");
  const [creado, setCreado] = useState(false);
  const [creando, empezar] = useTransition();
  const enviando = useRef(false); // frena un segundo toque antes de que se apague el botón

  // Mientras navegamos al grupo recién creado, no mostramos «Ya tenés tu grupo».
  if (!sesion || creado) return <Cargando />;

  if (!puedeCrearGrupo(sesion.estado)) {
    return (
      <Pantalla centrada>
        <Encabezado
          volverA="/inicio"
          titulo="Ya tenés tu grupo"
          bajada="En el plan gratis tenés un grupo. Con Premium vas a poder tener todos los que quieras: tu casa, tus amigos, un viaje."
        />
        <div className="flex flex-col gap-3">
          <BotonLink href="/perfil#premium">Ver Premium</BotonLink>
          <BotonLink href="/inicio" variante="secundario">
            Volver a mi grupo
          </BotonLink>
        </div>
      </Pantalla>
    );
  }

  function crear(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Ponele un nombre al grupo.");
    if (enviando.current) return;
    enviando.current = true;
    setError("");
    empezar(async () => {
      // La base lo crea y vuelve a revisar el límite del plan: la pantalla solo lo anticipa.
      const r = await intentar(() => crearGrupo({ nombre, tipo }));
      if (!r.ok) {
        enviando.current = false;
        return setError(r.error);
      }
      setCreado(true);
      alCrear();
      router.replace(`/grupos/${r.grupoId}`);
    });
  }

  return (
    <Pantalla>
      <Encabezado
        volverA="/inicio"
        titulo="Armemos el grupo"
        bajada="Después sumás a quienes comparten los gastos con vos."
      />
      <form onSubmit={crear} className="flex flex-col gap-6">
        <Opciones<TipoEspacio>
          etiqueta="¿Con quién comparten?"
          valor={tipo}
          alCambiar={setTipo}
          opciones={[
            { valor: "pareja", texto: "En pareja" },
            { valor: "grupo", texto: "Con amigos o roomies" },
          ]}
        />
        <Campo
          id="nombre-grupo"
          etiqueta="¿Cómo se llama?"
          placeholder={tipo === "pareja" ? "Nuestra casa" : "Los del asado"}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={40}
        />
        <MensajeError>{error}</MensajeError>
        <BotonEnviar disabled={creando}>
          {creando ? "Creando…" : "Crear grupo"}
        </BotonEnviar>
      </form>
    </Pantalla>
  );
}
