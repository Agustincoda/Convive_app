"use server";

/**
 * Los grupos: crear, unirse con un código, salir y borrar.
 *
 * Una acción del servidor es una función que la pantalla llama como si fuera local, pero corre acá
 * (parecido a un método de un @RestController, sin escribir la URL ni el JSON). Cualquiera puede
 * llamarla sin pasar por la pantalla: por eso cada una valida lo que recibe y saca de la sesión
 * quién es la persona; nunca se lo pregunta al navegador.
 */
import { revalidatePath } from "next/cache";
import { esCodigoValido, limpiarCodigo, validarGrupo, type DatosGrupo } from "@/reglas/modelo";
import { conSesion, llamar, NO_SE_GUARDO, revisar, type Resultado } from "./comun";

/** Crea el grupo y suma a quien lo crea. El límite del plan gratis lo controla la base. */
export async function crearGrupo(entrada: DatosGrupo): Promise<Resultado<{ grupoId: string }>> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const r = revisar(validarGrupo, entrada);
  if ("error" in r) return { ok: false, error: r.error };

  const { data, error } = await supabase.rpc("crear_grupo", { p_nombre: r.datos.nombre, p_tipo: r.datos.tipo });
  if (error?.message === "limite_de_grupos") {
    return { ok: false, error: "En el plan gratis tenés un grupo. Con Premium podés tener todos los que quieras." };
  }
  if (error || !data) return { ok: false, error: NO_SE_GUARDO };
  revalidatePath("/", "layout");
  return { ok: true, grupoId: data };
}

/** Se une al grupo del código. Si ya estaba, no pasa nada. */
export async function unirseAGrupo(texto: string): Promise<Resultado<{ grupoId: string }>> {
  const { supabase, id, motivo } = await conSesion();
  if (!id) return { ok: false, error: motivo };
  const codigo = limpiarCodigo(String(texto ?? ""));
  const noExiste = { ok: false, error: "Ese código no es de ningún grupo. Revisalo y probá de nuevo." } as const;
  if (!esCodigoValido(codigo)) return noExiste;

  const { data, error } = await supabase.rpc("unirse_a_grupo", { p_codigo: codigo });
  if (error?.message === "codigo_invalido") return noExiste;
  if (error || !data) return { ok: false, error: "No pudimos sumarte al grupo. Probá de nuevo en un rato." };
  revalidatePath("/", "layout");
  return { ok: true, grupoId: data };
}

/** Sale del grupo si no le queda nada pendiente. Si era anfitrión, pasa a quien está hace más tiempo. */
export async function salirDeGrupo(grupoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("salir_de_grupo", { p_grupo: String(grupoId) }));
}

/** Borra el grupo con todos sus gastos, para todos. Solo el anfitrión. */
export async function borrarGrupo(grupoId: string): Promise<Resultado> {
  return llamar((supabase) => supabase.rpc("borrar_grupo", { p_grupo: String(grupoId) }));
}
