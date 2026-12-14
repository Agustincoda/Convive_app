"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useSesion } from "@/components/useSesion";
import {
  Boton,
  BotonLink,
  Campo,
  Cargando,
  Encabezado,
  MensajeError,
  Opciones,
  Pantalla,
  textoDeError,
} from "@/components/ui";
import { aplicar } from "@/lib/datos/almacen";
import { crearGrupo, puedeCrearGrupo, type Grupo } from "@/lib/datos/modelo";
import type { TipoEspacio } from "@/lib/reparto";

export default function NuevoGrupo() {
  const sesion = useSesion();
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoEspacio>("pareja");
  const [error, setError] = useState("");
  const [creado, setCreado] = useState(false);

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
    try {
      let nuevo: Grupo | undefined = undefined as Grupo | undefined;
      aplicar((s, ent) => {
        const r = crearGrupo(s, { nombre, tipo }, ent);
        nuevo = r.grupo;
        return r.estado;
      });
      if (nuevo) {
        setCreado(true);
        router.replace(`/grupos/${nuevo.id}`);
      }
    } catch (err) {
      setError(textoDeError(err));
    }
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
        <Boton type="submit">Crear grupo</Boton>
      </form>
    </Pantalla>
  );
}
