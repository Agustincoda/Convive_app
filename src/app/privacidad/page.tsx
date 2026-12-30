import type { Metadata } from "next";
import { PaginaLegal, Seccion } from "@/front/legales";
import { RESPONSABLE } from "@/reglas/legales";

export const metadata: Metadata = { title: "Política de privacidad · Convive" };

export default function Privacidad() {
  return (
    <PaginaLegal titulo="Política de privacidad">
      <Seccion titulo="1. Quién guarda tus datos">
        <p>
          El responsable es {RESPONSABLE.nombre}, CUIT {RESPONSABLE.cuit}, con domicilio en {RESPONSABLE.domicilio}.
          Contacto: {RESPONSABLE.mail}.
        </p>
      </Seccion>

      <Seccion titulo="2. Qué datos usamos y para qué">
        <ul>
          <li>
            <strong>De tu cuenta de Google:</strong> mail, nombre, foto y un identificador, para que puedas entrar. No
            recibimos tu contraseña ni leemos tus correos.
          </li>
          <li>
            <strong>Nombre y alias o CVU:</strong> para que los demás sepan quién sos y adónde transferirte. El alias es
            opcional.
          </li>
          <li>
            <strong>Ingreso mensual:</strong> para repartir según lo que gana cada uno. Es opcional.
          </li>
          <li>
            <strong>Grupos, gastos y pagos avisados:</strong> es lo que hace la app.
          </li>
          <li>
            <strong>Compras de Premium:</strong> monto, fecha, estado y número de pago. Nunca los datos de la tarjeta.
          </li>
          <li>
            <strong>Datos técnicos:</strong> la dirección IP y el tipo de navegador quedan en los registros de los
            servidores, por seguridad.
          </li>
        </ul>
        <p>No vendemos tus datos, no mostramos publicidad y no usamos herramientas que te sigan por internet.</p>
      </Seccion>

      <Seccion titulo="3. Qué ven los demás">
        <ul>
          <li>Los integrantes de tus grupos ven tu nombre, tu alias y los gastos de ese grupo.</li>
          <li>
            <strong>Tu ingreso no se muestra.</strong> Sí ven el porcentaje que ponés. Ojo: en un grupo de dos, quien
            conoce su propio ingreso puede calcular el tuyo a partir del porcentaje.
          </li>
          <li>Quien tiene el código de un grupo ve su nombre y el de quien lo administra antes de unirse.</li>
          <li>
            Si te vas de un grupo, tu nombre queda en los gastos en los que estabas. Si borrás la cuenta, en su lugar
            dice «Cuenta borrada».
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="4. Con quién los compartimos">
        <p>Solo con las empresas que hacen andar la app, y solo para eso:</p>
        <ul>
          <li>Google, para entrar con tu cuenta.</li>
          <li>Supabase, que guarda la base de datos.</li>
          <li>Vercel, que aloja la app.</li>
          <li>Mercado Pago, si comprás Premium.</li>
        </ul>
        <p>
          Algunos de sus servidores están fuera de Argentina, por ejemplo en Brasil y Estados Unidos. Al usar la app
          aceptás esa transferencia. También podemos entregar datos si lo ordena un juez.
        </p>
      </Seccion>

      <Seccion titulo="5. Cookies">
        <p>
          Usamos solo las necesarias para mantener tu sesión abierta y para volver a una invitación después de entrar.
          Como no hay cookies de publicidad ni de estadísticas, no te pedimos elegir. Si cambiás entre modo claro y
          oscuro, eso queda guardado solo en tu dispositivo.
        </p>
      </Seccion>

      <Seccion titulo="6. Cuánto tiempo los guardamos">
        <p>
          Mientras tengas la cuenta. Si la borrás, se borran tu mail, tu nombre, tu ingreso y tu alias. Los gastos que
          compartiste siguen en el grupo, sin tu nombre, para no cambiarles las cuentas a los demás. De las compras conservamos el registro del pago, sin tu nombre, el tiempo que exigen las normas
          contables e impositivas.
        </p>
      </Seccion>

      <Seccion titulo="7. Cómo los cuidamos">
        <p>
          La conexión va cifrada y la base solo le entrega a cada persona lo de sus propios grupos. Ningún sistema es
          infalible: si hubiera un problema que te afecte, te avisamos.
        </p>
      </Seccion>

      <Seccion titulo="8. Tus derechos">
        <p>
          Podés ver y corregir tu nombre, tu ingreso y tu alias, y borrar la cuenta, desde tu perfil. Para pedir una
          copia de tus datos o corregir otros, escribinos a {RESPONSABLE.mail} desde el mail con el que entrás.
        </p>
        <p>
          El acceso a tus datos es gratuito una vez cada seis meses, salvo que demuestres un interés legítimo para
          pedirlo antes (artículo 14 de la Ley 25.326). Respondemos dentro de los 10 días corridos; las correcciones y
          el borrado, dentro de los 5 días hábiles.
        </p>
        <p>
          LA AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene
          la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos
          por incumplimiento de las normas vigentes en materia de protección de datos personales.
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
