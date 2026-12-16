# Convive

**Cuentas claras, amor largo.** App web para parejas que conviven y grupos de amigos: reparte cada gasto según lo que gana cada uno (o en partes iguales), muestra quién le tiene que pasar cuánto a quién y se salda con una transferencia al alias, sin comisión.

## Estado

**Front: hecho.** Guía de primeros pasos, grupos en pareja o con amigos, gastos repartidos según ingresos, en partes iguales o a mano, saldo, saldar gasto por gasto e historial.

**Back: en curso**, por etapas:

1. Login con Google y perfiles: **hecho**
2. Grupos e invitaciones: **hecho**
3. Gastos, partes, confirmaciones, salir y borrar grupos: **hecho**
4. Publicar en internet y armar la APK (el botón «Abrir Mercado Pago» ya está)
5. Premium con Mercado Pago: **hecho el código**, falta probarlo con credenciales de prueba
6. Login con mail y puesta a punto antes de cobrar

Todo se guarda en la base. La campanita de avisos vuelve cuando haya notificaciones; mientras, los pagos para confirmar se ven en el inicio y en cada gasto.

## Stack

- [Next.js](https://nextjs.org) (App Router, Cache Components) + TypeScript
- [Supabase](https://supabase.com): login y base de datos (Postgres)
- Tailwind CSS 4, con la paleta de Convive como tokens (`bg-frambuesa`, `bg-vino`, `text-tinta`, …)
- [Mercado Pago](https://www.mercadopago.com.ar/developers) (Checkout Pro) para comprar Premium
- Fraunces (títulos y montos) y Nunito (texto), vía `next/font`

## Para correrlo

Hace falta Node y Docker Desktop abierto.

```bash
npm install
npm run base            # prende la base local (la primera vez descarga varias imágenes)
npm run dev             # http://localhost:3000
```

Antes, copiá `.env.example` como `.env.local` y completalo. Ese archivo no se sube a GitHub. Las variables de Premium son opcionales: sin ellas la app anda igual y Premium figura como «todavía no se puede comprar». Si cambiás los valores de Google, corré `npm run base:apagar` y `npm run base`.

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
src/app/       pantallas y direcciones
src/front/     piezas de interfaz
src/back/      servidor: acciones, lecturas, Premium y conexión a la base
src/reglas/    cuentas y validaciones, las usan los dos
supabase/      tablas, permisos y tests de la base
```

- [ARQUITECTURA.md](ARQUITECTURA.md): qué hay en cada carpeta, cómo se conectan y dónde tocar.
- [SEGURIDAD.md](SEGURIDAD.md): qué se cuida, dónde van las claves y qué revisar al agregar código.

Los montos se manejan siempre en **centavos enteros**; `repartir()` usa el método del mayor resto para que las partes sumen exacto.
