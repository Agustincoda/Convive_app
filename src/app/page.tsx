import { Suspense } from "react";
import { precioPremium } from "@/back/premium/configuracion";
import { PieLegal } from "@/front/legales";
import { BotonLink, MontoGrande, Pantalla } from "@/front/ui";
import { formatearPesos, repartir, saldos, transferenciasParaSaldar } from "@/reglas/reparto";
import { SiHayCuentaIrAInicio } from "@/front/si-hay-cuenta";

// Ejemplo fijo para la portada, calculado con la misma lógica que usa la app.
const ingresos = { vos: 900_000, juli: 600_000 };
const gastos = [
  { id: "alquiler", montoCentavos: 500_000_00, pagadoPor: "vos", partes: repartir(500_000_00, ingresos) },
  { id: "super", montoCentavos: 62_000_00, pagadoPor: "juli", partes: repartir(62_000_00, ingresos) },
];
const [transferencia] = transferenciasParaSaldar(saldos(["vos", "juli"], gastos));

export default function Bienvenida() {
  return (
    <Pantalla centrada>
      <Suspense fallback={null}>
        <SiHayCuentaIrAInicio />
      </Suspense>
      <header className="flex flex-col gap-3">
        <p className="font-semibold text-frambuesa">Convive</p>
        <h1 className="font-titulo text-4xl leading-tight font-semibold">
          Las cuentas claras de la casa, en pareja o con amigos.
        </h1>
        <p className="text-lg text-tinta-suave">
          Cada uno pone lo que le toca, y siempre saben cómo están.
        </p>
      </header>

      {transferencia && (
        <section className="rounded-3xl bg-vino p-6 text-sobre-vino" aria-label="Ejemplo de saldo">
          <p className="text-sm opacity-80">Ejemplo</p>
          <p className="mt-1">Juli te tiene que pasar</p>
          <MontoGrande texto={formatearPesos(transferencia.montoCentavos)} />
          <p className="mt-3 text-sm opacity-80">Vos ponés el 60 % · Juli el 40 %</p>
        </section>
      )}

      <div className="flex flex-col gap-3">
        <BotonLink href="/empezar">Empezar</BotonLink>
        <BotonLink href="/ingresar" variante="secundario">
          Ya tengo cuenta
        </BotonLink>
      </div>

      <PieLegal seVendePremium={precioPremium() !== null} />
    </Pantalla>
  );
}
