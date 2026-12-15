import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonGoogle } from "@/components/boton-google";
import { BotonLink, Cargando, Encabezado, Pantalla } from "@/components/ui";
import { esCodigoValido, limpiarCodigo, rutaDeInvitacion } from "@/lib/datos/modelo";
import { leerInvitacion, leerSesion, type Invitacion } from "@/lib/datos/sesion";
import { FormularioCodigo } from "../formulario-codigo";
import { Aceptar } from "./aceptar";

/**
 * Adonde lleva el link de invitación (/unirse/CÓDIGO). Corre en el servidor: según quién lo
 * abre, pide entrar, completar el perfil, o muestra el grupo para aceptar.
 */
export default function PaginaInvitacion({ params }: PageProps<"/unirse/[codigo]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Invitacion params={params} />
    </Suspense>
  );
}

async function Invitacion({ params }: Pick<PageProps<"/unirse/[codigo]">, "params">) {
  const codigo = limpiarCodigo((await params).codigo);
  const sesion = await leerSesion();

  if (sesion.tipo === "sin_sesion") {
    return (
      <Pantalla centrada>
        <Encabezado
          titulo="Te invitaron a un grupo"
          bajada="Convive lleva las cuentas de la casa, en pareja o con amigos. Entrá con tu cuenta de Google para ver la invitación."
        />
        <BotonGoogle despues={rutaDeInvitacion(codigo)} />
      </Pantalla>
    );
  }
  // Primero el perfil: los demás tienen que ver tu nombre y tu alias. Después vuelve acá.
  if (sesion.tipo === "sin_perfil") redirect(`/empezar?unirse=${codigo}`);

  const invitacion: Invitacion = esCodigoValido(codigo) ? await leerInvitacion(codigo) : { tipo: "no_existe" };
  if (invitacion.tipo === "ya_sos_parte") redirect(`/grupos/${invitacion.grupoId}`);

  if (invitacion.tipo === "no_existe") {
    return (
      <Pantalla>
        <Encabezado
          volverA="/inicio"
          titulo="No encontramos ese grupo"
          bajada="Puede que el código esté mal escrito. Fijate y probá de nuevo."
        />
        <FormularioCodigo />
        <BotonLink href="/inicio" variante="secundario">
          Ir al inicio
        </BotonLink>
      </Pantalla>
    );
  }

  return <Aceptar codigo={codigo} nombre={invitacion.nombre} tipo={invitacion.tipoGrupo} invita={invitacion.invita} />;
}
