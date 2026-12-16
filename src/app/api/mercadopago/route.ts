import { atenderAviso } from "@/back/premium/avisos";
import { configuracionPremium } from "@/back/premium/configuracion";
import { conectarConClaveSecreta } from "@/back/supabase/con-clave-secreta";

/** Acá avisa Mercado Pago cuando cambia un pago. Todo lo que hace está en back/premium/avisos.ts. */
export async function POST(pedido: Request) {
  const config = configuracionPremium();
  if (!config) return new Response(null, { status: 404 });
  const status = await atenderAviso(pedido, {
    base: conectarConClaveSecreta(config.claveSecretaBase),
    token: config.tokenMercadoPago,
    secreto: config.secretoAvisos,
  });
  return new Response(null, { status });
}
