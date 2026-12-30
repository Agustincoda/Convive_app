"use server";

/**
 * La cuenta: entrar con Google, salir, el perfil y borrarla.
 *
 * Una acción del servidor es una función que la pantalla llama como si fuera local, pero corre acá
 * (parecido a un método de un @RestController, sin escribir la URL ni el JSON). Cualquiera puede
 * llamarla sin pasar por la pantalla: por eso cada una valida lo que recibe y saca de la sesión
 * quién es la persona; nunca se lo pregunta al navegador.
 */
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cookiesDeSesion } from "@/back/supabase/configuracion";
import { conectar } from "@/back/supabase/servidor";
import { esRutaDeInvitacion, validarPerfil, type DatosPerfil } from "@/reglas/modelo";
import { conSesion, NO_SE_GUARDO, rechazo, revisar, type Resultado } from "./comun";

/** Adónde volver después de Google, si se estaba aceptando una invitación. La lee auth/callback. */
const COOKIE_DESTINO = "convive-despues-de-entrar";

/** `despues`: una invitación (/unirse/CÓDIGO) a la que volver al terminar. Cualquier otra cosa se ignora. */
export async function entrarConGoogle(despues?: string): Promise<Resultado> {
  if (esRutaDeInvitacion(despues)) {
    (await cookies()).set(COOKIE_DESTINO, despues, { ...cookiesDeSesion, maxAge: 10 * 60 });
  }
  const supabase = await conectar();
  const origen = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // Supabase solo acepta volver a las direcciones que tiene en su lista.
    options: { redirectTo: `${origen}/auth/callback` },
  });
  if (error || !data.url) return { ok: false, error: "No pudimos conectar con Google. Probá de nuevo." };
  redirect(data.url);
}

export async function cerrarSesion(): Promise<void> {
  const supabase = await conectar();
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

/** Primera vez: crea el perfil. El plan no se manda: la base pone «gratis». */
export async function crearPerfil(entrada: DatosPerfil): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarPerfil, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { error } = await supabase.from("perfiles").insert({
    id,
    nombre: r.datos.nombre,
    ingreso_centavos: r.datos.ingresoCentavos,
    alias: r.datos.alias,
  });
  // 23505 = ya existía (por ejemplo, tocó dos veces el botón): seguimos igual.
  if (error && error.code !== "23505") return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function editarPerfil(entrada: DatosPerfil): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarPerfil, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { data, error } = await supabase
    .from("perfiles")
    .update({ nombre: r.datos.nombre, ingreso_centavos: r.datos.ingresoCentavos, alias: r.datos.alias })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Borra la cuenta de quien la pide: la función de la base no recibe de quién, lo saca de la sesión.
 * Si le falta pasar un pago, la base dice que no.
 */
export async function borrarMiCuenta(): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const { error } = await supabase.rpc("borrar_mi_cuenta");
  if (error) return rechazo(error.message);
  await supabase.auth.signOut({ scope: "local" }); // la cuenta ya no está: esto limpia las cookies
  revalidatePath("/", "layout");
  redirect("/");
}

/** «Saltear la guía»: no vuelve a aparecer. (Cargar el primer gasto también la completa, en la base.) */
export async function marcarTutorialVisto(): Promise<Resultado> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const { error } = await supabase.from("perfiles").update({ tutorial_visto: true }).eq("id", id);
  if (error) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true };
}
