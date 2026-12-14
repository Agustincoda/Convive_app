# Convive

**Cuentas claras, amor largo.** App web para parejas que conviven y grupos de amigos: reparte cada gasto según lo que gana cada uno (o en partes iguales), muestra quién le tiene que pasar cuánto a quién y se salda con una transferencia al alias, sin comisión.

## Estado

**Front: hecho.**

- Cuenta y perfil (ingreso con Google o mail, por ahora simulado)
- Tutorial de bienvenida
- Grupos en pareja o con amigos
- Gastos repartidos según ingresos, en partes iguales o a mano
- Saldo de cada grupo
- Saldar gasto por gasto, con avisos
- Historial de gastos saldados
- Plan Gratis y Premium

**Back: falta.** Mientras tanto, los datos se guardan en el navegador (`localStorage`), así que cada dispositivo arranca vacío.

## Stack

- [Next.js](https://nextjs.org) (App Router, Cache Components) + TypeScript
- Tailwind CSS 4, con la paleta de Convive como tokens (`bg-frambuesa`, `bg-vino`, `text-tinta`, …)
- Fraunces (títulos y montos) y Nunito (texto), vía `next/font`

## Comandos

```bash
npm install     # dependencias
npm run dev     # servidor local en http://localhost:3000
npm test        # tests de la lógica (node --test)
npm run lint
npm run build
```

## Estructura

```
src/
  app/                  pantallas (App Router):
                          /            bienvenida
                          /empezar     crear cuenta (Google o mail, simulados) + perfil
                          /ingresar    volver a entrar después de cerrar sesión
                          /tutorial    6 pasos; se ve una vez y se repite desde el perfil
                          /inicio      mis grupos
                          /perfil      datos, plan Gratis / Premium (compra única) y cerrar sesión
                          /avisos      la campanita (pagos avisados, confirmados, rechazados)
                          /grupos/nuevo
                          /grupos/[id]                    saldo, integrantes y gastos
                          /grupos/[id]/gastos/nuevo       cargar gasto
                          /grupos/[id]/gastos/[gastoId]   detalle y saldar cada parte
  components/           piezas de interfaz (ui.tsx), campo de monto, barra con campanita, useSesion
  lib/reparto.ts        reparto proporcional / partes iguales / a mano, saldos
  lib/moneda.ts         monedas y formato de montos (hoy pesos; preparado para dólares)
  lib/datos/modelo.ts   modelo y reglas (cuenta, perfil, grupos, gastos, pagos por gasto, avisos,
                        plan gratis = 1 grupo)
  lib/datos/almacen.ts  guarda el estado en el navegador; es lo que se reemplaza al sumar el back
  lib/prueba.ts         MODO_PRUEBA: botones para simular a integrantes que todavía no tienen la app
```

Los montos se manejan siempre en **centavos enteros**; `repartir()` usa el método del mayor resto para que las partes sumen exacto.
