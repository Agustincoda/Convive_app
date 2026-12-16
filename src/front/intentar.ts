import { unstable_rethrow } from "next/navigation";
import type { Resultado } from "@/back/acciones/comun";

/**
 * Llama a una acción del servidor. Si se corta la conexión, la llamada tira un error que rompería
 * la pantalla con lo que la persona escribió: acá vuelve como un mensaje, igual que los demás.
 * No sabemos si el pedido llegó a guardarse, por eso el texto pide fijarse antes de repetir.
 */
export async function intentar<R extends Resultado>(
  accion: () => Promise<R>,
  mensaje = "Se cortó la conexión. Fijate si quedó guardado y, si no, probá de nuevo.",
): Promise<R | { ok: false; error: string }> {
  try {
    return await accion();
  } catch (e) {
    unstable_rethrow(e); // redirect() también avisa tirando un error: ese sigue su camino.
    return { ok: false, error: mensaje };
  }
}
