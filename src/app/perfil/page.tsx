import { precioPremium } from "@/back/premium/configuracion";
import { PieLegal } from "@/front/legales";
import { Perfil } from "./vista";

// El precio lo sabe el servidor: la pantalla lo recibe ya leído.
export default function PaginaPerfil() {
  const precio = precioPremium();
  return <Perfil precioPremium={precio} pie={<PieLegal seVendePremium={precio !== null} />} />;
}
