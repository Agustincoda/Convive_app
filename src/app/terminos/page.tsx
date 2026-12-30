import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal, Seccion } from "@/front/legales";
import { RESPONSABLE } from "@/reglas/legales";

export const metadata: Metadata = { title: "Términos y condiciones · Convive" };

export default function Terminos() {
  return (
    <PaginaLegal titulo="Términos y condiciones">
      <Seccion titulo="1. Quiénes somos">
        <p>
          Convive es un servicio de {RESPONSABLE.nombre}, CUIT {RESPONSABLE.cuit}, con domicilio en{" "}
          {RESPONSABLE.domicilio}. Para consultas o reclamos, escribinos a {RESPONSABLE.mail}.
        </p>
        <p>Al crear una cuenta aceptás estos términos. Si no estás de acuerdo, no uses la app.</p>
      </Seccion>

      <Seccion titulo="2. Qué hace Convive">
        <p>
          Lleva las cuentas de los gastos que comparten una pareja o un grupo: cada uno los carga, la app calcula
          cuánto pone cada persona y muestra quién le tiene que pasar cuánto a quién.
        </p>
        <p>
          <strong>Convive no mueve plata.</strong> Las transferencias entre integrantes las hacen ustedes, por fuera,
          con su banco o billetera. No guardamos ni administramos dinero, no damos préstamos ni cobramos por cuenta de
          nadie.
        </p>
      </Seccion>

      <Seccion titulo="3. Tu cuenta">
        <ul>
          <li>Tenés que ser mayor de 18 años.</li>
          <li>Entrás con tu cuenta de Google. Cuidala: lo que se haga desde ella corre por tu cuenta.</li>
          <li>Los datos que cargás tienen que ser tuyos y verdaderos, sobre todo el alias o CVU.</li>
          <li>
            Podés borrar la cuenta desde tu perfil si no te falta pasar ningún pago. Lo que te tenían que pasar queda
            como saldado en la app, y si tenías Premium, se pierde.
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="4. Los grupos y lo que cargan">
        <ul>
          <li>
            El código de invitación deja entrar a quien lo tenga. Compartilo solo con quienes quieras en el grupo.
          </li>
          <li>
            Los cálculos salen de lo que carga cada integrante. No verificamos que un gasto exista ni que una
            transferencia se haya hecho.
          </li>
          <li>Antes de transferir, revisá en tu banco que el nombre del destinatario sea el que esperás.</li>
          <li>Quien administra el grupo lo puede borrar, con todos sus gastos, para todos. No se puede deshacer.</li>
          <li>
            Las diferencias entre integrantes las resuelven entre ustedes. Lo que muestra la app es una ayuda, no un
            comprobante de pago.
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="5. Uso correcto">
        <p>
          No está permitido usar Convive para estafar o hacerse pasar por otra persona, intentar entrar a datos ajenos,
          afectar el funcionamiento del servicio o cargar contenido ilegal. Si pasa, podemos suspender la cuenta.
        </p>
      </Seccion>

      <Seccion titulo="6. Plan gratis y Premium">
        <ul>
          <li>El plan gratis permite crear un grupo. Unirse a grupos de otros, o pasar a administrarlos, no tiene límite.</li>
          <li>
            Premium es una <strong>compra única</strong>: no es una suscripción y no se renueva ni se debita sola. Vale
            para la cuenta que lo compra.
          </li>
          <li>El precio se muestra en pesos, con impuestos incluidos, antes de pagar.</li>
          <li>
            El pago lo procesa Mercado Pago, con sus propias condiciones. No vemos ni guardamos los datos de tu tarjeta.
          </li>
          <li>Premium se activa cuando Mercado Pago nos confirma el pago. Puede demorar si pagás en efectivo.</li>
        </ul>
      </Seccion>

      <Seccion titulo="7. Arrepentimiento y devolución">
        <p>
          Podés arrepentirte de la compra dentro de los <strong>10 días corridos</strong>, sin dar explicaciones y sin
          costo (artículo 34 de la Ley 24.240 y artículo 1110 del Código Civil y Comercial). Pedilo en el{" "}
          <Link href="/arrepentimiento" className="underline underline-offset-2">
            botón de arrepentimiento
          </Link>
          : te damos un código en el momento. Te devolvemos el total por el mismo medio de pago y tu cuenta vuelve al
          plan gratis. Tus grupos y gastos no se borran.
        </p>
      </Seccion>

      <Seccion titulo="8. Disponibilidad y cambios">
        <p>
          Hacemos lo posible para que la app funcione siempre, pero puede haber cortes o errores. Si cambiamos estos
          términos en algo importante, lo avisamos en la app antes de que empiece a valer. Nada de lo que dice acá
          limita los derechos que te da la ley como consumidor.
        </p>
      </Seccion>

      <Seccion titulo="9. Ley y reclamos">
        <p>
          Se aplica la ley argentina. Podés reclamar ante Defensa del Consumidor o ante los tribunales de tu domicilio.
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
