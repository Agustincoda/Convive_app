import "server-only";

/** Lee una variable de entorno y corta con un mensaje claro si falta. */
function variable(nombre: "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY"): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta ${nombre}. Cargala en .env.local (los nombres están en .env.example).`);
  return valor;
}

export function configuracion() {
  return { url: variable("SUPABASE_URL"), clavePublica: variable("SUPABASE_PUBLISHABLE_KEY") };
}

/**
 * Cómo se guardan las cookies de la sesión. Con httpOnly el código que corre en el navegador
 * no puede leerlas: solo viajan al servidor.
 */
export const cookiesDeSesion = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
