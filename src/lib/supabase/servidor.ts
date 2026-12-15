import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configuracion, cookiesDeSesion } from "./configuracion";
import type { Database } from "./tipos";

/**
 * Conexión a Supabase para el código que corre en el servidor.
 *
 * Actúa en nombre de quien hizo el pedido: la sesión viaja en sus cookies y con eso la base
 * aplica sus permisos (RLS). No usa ninguna clave que se saltee esos permisos.
 * Se crea una por pedido; nunca se comparte entre personas.
 */
export async function conectar() {
  const galletas = await cookies();
  const { url, clavePublica } = configuracion();
  return createServerClient<Database>(url, clavePublica, {
    cookieOptions: cookiesDeSesion,
    cookies: {
      getAll: () => galletas.getAll(),
      setAll: (nuevas) => {
        try {
          for (const { name, value, options } of nuevas) galletas.set(name, value, options);
        } catch {
          // Mientras se dibuja una pantalla, Next no deja escribir cookies.
          // No pasa nada: la sesión ya la renovó proxy.ts antes de llegar acá.
        }
      },
    },
  });
}
