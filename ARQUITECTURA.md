# Cómo está armado Convive

Todo vive en un solo proyecto de Next.js, dividido en carpetas según quién ejecuta el código.

| Carpeta | Qué tiene | Dónde corre |
|---|---|---|
| `src/app/` | Las pantallas y sus direcciones. Next obliga a que estén acá. | Servidor y navegador |
| `src/front/` | Piezas de interfaz que usan varias pantallas | Navegador, casi todo |
| `src/back/` | Lo que habla con la base y con Mercado Pago | Solo el servidor |
| `src/reglas/` | Cuentas y validaciones, sin pantallas ni base | Los dos |
| `supabase/` | Tablas, permisos y tests de la base | Postgres |

## Quién puede usar a quién

```
app  ──►  front  ──►  back/acciones  ──►  base de datos
 │                         │
 └──────►  back            │
                           ▼
            reglas  (la usan todos, no usa a nadie)
```

- `reglas` no importa nada del resto.
- `front` llega al back solo por `@/back/acciones/…`.
- `back` no importa pantallas.

Si un `import` cruza una de estas fronteras, `npm run lint` falla. Están en `eslint.config.mjs`.

## Qué hay en cada lugar

### `src/app/`: una carpeta por dirección

| Dirección | Qué es |
|---|---|
| `/` | Bienvenida |
| `/empezar`, `/ingresar` | Crear la cuenta y volver a entrar |
| `/auth/callback` | Vuelta de Google |
| `/inicio` | Mis grupos y pagos para confirmar |
| `/perfil` | Datos, plan y compra de Premium (`plan.tsx`) |
| `/grupos/nuevo`, `/unirse`, `/unirse/[codigo]` | Crear un grupo o sumarse |
| `/grupos/[id]` | Saldo, integrantes y gastos |
| `/grupos/[id]/gastos/nuevo`, `/grupos/[id]/gastos/[gastoId]` | Cargar un gasto y saldarlo |
| `/premium/vuelta` | Espera la confirmación del pago. No activa nada |
| `/terminos`, `/privacidad`, `/arrepentimiento` | Páginas legales, se ven sin cuenta |
| `/api/mercadopago` | Recibe los avisos de Mercado Pago |

Cuando una pantalla necesita datos del servidor, `page.tsx` los lee y `vista.tsx` la dibuja.

### `src/front/`

- `ui.tsx`: botones, campos, tarjetas y demás piezas básicas.
- `boton-enviar.tsx`: el botón de todos los formularios. Espera a que la pantalla esté lista.
- `confirmar.tsx`: el cartel que pregunta antes de algo que no se puede deshacer.
- `gasto-cargado.tsx`: el aviso «Listo, cargamos…» que aparece en el grupo después de guardar.
- `intentar.ts`: llama a una acción y, si se corta la conexión, devuelve un mensaje.
- `proveedor-sesion.tsx`, `useSesion.ts`: reparten los datos de la cuenta entre las pantallas.
- `tema.ts`, `interruptor-tema.tsx`: modo claro y oscuro. Los colores de los dos están en `src/app/globals.css`.
- `legales.tsx`: formato de las páginas legales y sus links.

### `src/back/`

- `acciones/`: lo que una pantalla puede pedir, separado en `cuenta`, `grupos`, `gastos` y `premium`. Es parecido a un *controller* de Java: revisa los datos, llama a la base y traduce el error. `comun.ts` tiene lo compartido.
- `lecturas/`: lee la sesión, los grupos y los gastos.
- `premium/`: configuración, pedidos a Mercado Pago y qué hacer con sus avisos.
- `supabase/`: la conexión. `servidor.ts` entra en nombre de la persona; `con-clave-secreta.ts`, en nombre del servidor, y la usa solo Premium. `tipos.ts` se genera con `npm run base:tipos`: no se edita a mano.

En un archivo que empieza con `"use server"`, **cada función exportada se puede llamar desde internet**. Los auxiliares van en `comun.ts`, que no lleva esa marca.

### `src/reglas/`

- `reparto.ts`: cómo se divide un gasto y los saldos. Toda cuenta de reparto pasa por acá.
- `modelo.ts`: tipos (grupo, gasto, parte), validaciones y límites del plan gratis.
- `moneda.ts`: cómo se muestran los montos.
- `legales.ts`: datos del responsable, para los textos legales.

### `supabase/`

- `migrations/`: los cambios de la base, en orden. Una migración ya publicada no se edita: se agrega otra.
- `tests/`: entran con cuentas de prueba e intentan lo que no deberían poder hacer.

## Dos recorridos de ejemplo

**Cargar un gasto**

1. `grupos/[id]/gastos/nuevo/formulario.tsx` junta los datos.
2. `back/acciones/gastos.ts` los valida con `reglas/modelo.ts` y reparte con `reglas/reparto.ts`.
3. La función `cargar_gasto` de la base revisa que la persona sea del grupo y que las partes sumen el total.
4. Las pantallas se vuelven a leer.

**Comprar Premium**

1. `perfil/plan.tsx` llama a `comprarPremium`. El precio sale del servidor, nunca de la pantalla.
2. El servidor anota la compra como pendiente y manda a la persona a Mercado Pago.
3. Mercado Pago avisa en `/api/mercadopago`.
4. `back/premium/avisos.ts` revisa la firma y le pregunta a Mercado Pago cómo está el pago.
5. `aprobar_compra`, en la base, compara el monto y activa Premium.
6. `/premium/vuelta` espera a que la base diga que ya es Premium.

## Reglas que se mantienen siempre

- Los montos van en **centavos enteros**. Solo se pasan a pesos al mostrarlos y al mandárselos a Mercado Pago.
- Las partes de un gasto se guardan al cargarlo. Si cambia un ingreso, los gastos viejos no se recalculan.
- Los permisos los decide la base, no la pantalla. Ver [SEGURIDAD.md](SEGURIDAD.md).

## Dónde tocar

| Para… | Empezar por |
|---|---|
| Cambiar un texto o un diseño | `src/app/`, o `src/front/` si se repite |
| Cambiar cómo se reparte | `src/reglas/reparto.ts` y sus tests |
| Agregar una acción | una migración si toca la base, después `src/back/acciones/` |
| Agregar un dato a la base | migración nueva, `npm run base:tipos`, `src/back/lecturas/` |
| Cambiar el precio de Premium | la variable `PREMIUM_PRECIO_CENTAVOS`, sin tocar código |
| Completar los datos legales | `src/reglas/legales.ts` |
