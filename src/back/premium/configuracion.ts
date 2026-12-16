import "server-only";

/** Todo lo que hace falta para vender Premium. */
export interface ConfiguracionPremium {
  precioCentavos: number;
  sitio: string;
  tokenMercadoPago: string;
  secretoAvisos: string;
  claveSecretaBase: string;
}

/**
 * Lee las variables de Premium, o null si falta alguna: en ese caso la app anda igual y la pantalla
 * dice que todavía no se puede comprar. Son secretas (menos el precio y el sitio): se cargan en
 * .env.local o en el panel de Vercel, nunca en el código, y no llevan NEXT_PUBLIC_.
 */
export function configuracionPremium(): ConfiguracionPremium | null {
  const precio = process.env.PREMIUM_PRECIO_CENTAVOS ?? "";
  const sitio = (process.env.URL_DEL_SITIO ?? "").replace(/\/+$/, "");
  const tokenMercadoPago = process.env.MERCADOPAGO_ACCESS_TOKEN;
  const secretoAvisos = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  const claveSecretaBase = process.env.SUPABASE_SECRET_KEY;
  if (!/^[1-9][0-9]{2,13}$/.test(precio) || !/^https?:\/\/[^/\s]+$/.test(sitio)) return null;
  if (!tokenMercadoPago || !secretoAvisos || !claveSecretaBase) return null;
  return { precioCentavos: Number(precio), sitio, tokenMercadoPago, secretoAvisos, claveSecretaBase };
}

/** Lo único que necesita saber la pantalla: cuánto sale, o null si todavía no se vende. */
export function precioPremium(): number | null {
  return configuracionPremium()?.precioCentavos ?? null;
}
