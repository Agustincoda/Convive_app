import "server-only";
import { createClient } from "@supabase/supabase-js";
import { configuracion } from "./configuracion";
import type { Database } from "./tipos";

/**
 * Conexión del servidor en nombre propio, no de una persona. Solo la usa Premium: la base le deja
 * llamar a las funciones de compras y a nada más de Convive. Todo lo demás va con conectar(), que
 * respeta lo que puede ver cada persona.
 */
export function conectarConClaveSecreta(clave: string) {
  return createClient<Database>(configuracion().url, clave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
