# Convive

**Cuentas claras, amor largo.** App web para parejas que conviven y grupos de amigos: reparte cada gasto según lo que gana cada uno (o en partes iguales), muestra quién le tiene que pasar cuánto a quién y se salda con una transferencia al alias, sin comisión.

## Estado

**Front: hecho.** Guía de primeros pasos, grupos en pareja o con amigos, gastos repartidos según ingresos, en partes iguales o a mano, saldo, saldar gasto por gasto e historial.

**Back: en curso**, por etapas:

1. Login con Google y perfiles: **hecho**
2. Grupos e invitaciones: **hecho**
3. Gastos, partes, confirmaciones, salir y borrar grupos: **hecho**
4. Publicar y pagar una parte abriendo Mercado Pago
5. Premium con Mercado Pago
6. Login con mail y puesta a punto antes de cobrar

Todo se guarda en la base. La campanita de avisos vuelve cuando haya notificaciones; mientras, los pagos para confirmar se ven en el inicio y en cada gasto.

## Stack

- [Next.js](https://nextjs.org) (App Router, Cache Components) + TypeScript
- [Supabase](https://supabase.com): login y base de datos (Postgres)
- Tailwind CSS 4, con la paleta de Convive como tokens (`bg-frambuesa`, `bg-vino`, `text-tinta`, …)
- Fraunces (títulos y montos) y Nunito (texto), vía `next/font`

## Para correrlo

Hace falta Node y Docker Desktop abierto.

```bash
npm install
npm run base            # prende la base local (la primera vez descarga varias imágenes)
npm run dev             # http://localhost:3000
```

Antes, copiá `.env.example` como `.env.local` y completalo. Ese archivo no se sube a GitHub. Si cambiás los valores de Google, corré `npm run base:apagar` y `npm run base`.

```bash
npm test                # reglas de reparto y del modelo
npm run test:base       # privacidad y permisos, contra la base local
npm run base:tipos      # vuelve a generar los tipos de TypeScript después de una migración
npm run base:de-cero    # borra los datos locales y arma la base de nuevo
npm run base:apagar
npm run lint
npm run build
```

Las tablas se ven en http://127.0.0.1:54323.

## Estructura

```
src/
  app/                  pantallas (App Router):
                          /            bienvenida
                          /empezar     crear cuenta con Google + perfil
                          /ingresar    volver a entrar
                          /auth/callback   vuelta de Google
                          /inicio      mis grupos, pagos para confirmar y la guía de primeros pasos
                          /perfil      datos, plan Gratis / Premium y cerrar sesión
                          /grupos/nuevo
                          /unirse      escribir el código de un grupo
                          /unirse/[codigo]   la invitación: entrar, completar el perfil y unirse
                          /grupos/[id]                    saldo, integrantes, gastos, salir y borrar
                          /grupos/[id]/gastos/nuevo       cargar gasto
                          /grupos/[id]/gastos/[gastoId]   detalle y saldar cada parte
  components/           piezas de interfaz (ui.tsx), campo de monto, barra, guía de primeros pasos, sesión
  lib/reparto.ts        reparto proporcional / partes iguales / a mano, saldos
  lib/moneda.ts         monedas y formato de montos (hoy pesos; preparado para dólares)
  proxy.ts              corre antes de cada pantalla y renueva la sesión
  lib/supabase/         conexión a la base y tipos generados
  lib/datos/sesion.ts   quién está usando la app: perfil, grupos, gastos y partes
  lib/datos/acciones.ts lo que la pantalla le pide al servidor (entrar, perfil, grupos, gastos, pagos)
  lib/datos/modelo.ts   reglas puras: validar, repartir, listas de gastos, salir, guía,
                        plan gratis = 1 grupo administrado y últimos 10 saldados
```

Los montos se manejan siempre en **centavos enteros**; `repartir()` usa el método del mayor resto para que las partes sumen exacto.
