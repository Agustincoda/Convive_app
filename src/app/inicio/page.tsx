import { precioPremium } from "@/back/premium/configuracion";
import { PieLegal } from "@/front/legales";
import { MisGrupos } from "./vista";

export default function PaginaInicio() {
  return <MisGrupos pie={<PieLegal seVendePremium={precioPremium() !== null} />} />;
}
