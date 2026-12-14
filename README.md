# ECOportal

Ingreso único del Ministerio de Ecología y Recursos Naturales Renovables de Misiones. La persona entra una vez con su correo y su clave de Personal, y desde la botonera abre cada sistema sin volver a escribir su contraseña.

Producción: <https://ecoportal.ecologia.misiones.gob.ar>

## Qué hace

- **Ingreso único.** Verifica correo y clave contra la base de Personal (solo lectura) y abre una sesión de 8 horas.
- **Botonera.** Una tarjeta por sistema. Los sistemas con ingreso único informan si la persona tiene acceso; si no lo tiene, la tarjeta no aparece.
- **Pase firmado.** Al tocar una tarjeta, el portal emite un pase JWT (RS256, 60 segundos, de un solo uso) y lo envía por POST al sistema, que abre su propia sesión. El pase nunca viaja en la URL.
- **Enlaces directos.** Sistemas sin ingreso único (ECOclaves, correo) se muestran como enlace, con visibilidad opcional por persona.
- **Panel Administrar.** Las personas listadas en `PORTAL_ADMINS` agregan, editan, ocultan y quitan tarjetas desde el propio portal, con solo la dirección web o la IP.
- **Kits** para que un sistema nuevo verifique los pases (Node, PHP y Supabase).

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `server/` | API Express: emisor de pases, JWKS, sesión, tarjetas y panel de administración |
| `web/` | Interfaz React + Vite (ingreso, botonera, Administrar) |
| `kit/node`, `kit/php`, `kit/supabase` | Verificación de pases y rutas `/sso/acceso` y `/sso/login` |
| `sistema-falso/` | Servicio de prueba que usa el kit de Node |
| `docs/sso/` | [Contrato SSO](docs/sso/CONTRATO.md) y vectores de prueba |
| `deploy/` | Guías, script de claves y ejemplo de lista de sistemas |

## Desarrollo local

Requisitos: Node 22 y un PostgreSQL local (o el que levanta `npm run dev:falsos`).

```bash
npm install
npm run dev:falsos    # Postgres propio, portal :3000, web :5173 y tres sistemas falsos
```

El entorno de prueba usa un adaptador de Personal de mentira (`PERSONAL_ADAPTER=prueba`). Las pruebas:

```bash
npm test --workspace server    # levanta su propio Postgres temporal
npm test --workspace web
```

## Configuración

Todo sale del entorno; nada de URLs ni secretos en el código. Hay un ejemplo en `.env.example` y la tabla completa en [`server/README.md`](server/README.md).

| Variable | Uso |
| --- | --- |
| `SSO_ISSUER`, `PORTAL_URL` | Dirección pública del portal (https en producción) |
| `ALTCHA_HMAC_KEY` | Clave del captcha (32+ caracteres) |
| `PERSONAL_ADAPTER`, `PERSONAL_DATABASE_URL` | Base de Personal (`mysql`) con un usuario de solo lectura |
| `PORTAL_ADMINS` | Correos que ven el panel Administrar |
| `ECOCLAVES_ADMIN_URL`, `ECOCLAVES_ADMIN_TOKEN`, `ECOCLAVES_URL` | Opcional. Activa el botón "Crear mi cuenta" de ECOclaves: el portal invita al correo de la sesión por `/admin/invite` y lleva a la persona al registro (ver abajo) |
| `TRUST_PROXY` | Cantidad exacta de proxies delante de la API |

El portal **falla cerrado**: solo `NODE_ENV=development` habilita lo inseguro (claves efímeras, http, adaptador de prueba).

## Alta de cuentas en ECOclaves

Con `ECOCLAVES_ADMIN_URL`, `ECOCLAVES_ADMIN_TOKEN` (en texto, no el hash) y `ECOCLAVES_URL`, la tarjeta de ECOclaves
pregunta si la persona ya tiene cuenta (solo lee, por su correo de la sesión):

- **Con cuenta:** es un enlace al ingreso, que igual pide la clave maestra.
- **Sin cuenta:** dice "Sin cuenta configurada"; al tocarla el portal la invita y la lleva al registro. Al volver a la
  pestaña del portal la tarjeta se actualiza sola.
- **Si ECOclaves no responde:** queda como enlace común.

La tarjeta se reconoce por el id `ecoclaves` o porque apunta a la misma dirección que `ECOCLAVES_URL`.

En ECOclaves: `SIGNUPS_ALLOWED=false`. El portal tiene que poder entrar a `/admin` (ver `ADMIN_REDES` allá).
Una invitación sin usar queda abierta hasta que la persona termina su registro.

## Despliegue

```bash
cp .env.example .env && chmod 600 .env
deploy/generar-clave.sh          # crea la clave de firma antes de levantar
docker compose up -d --build     # portal-db, portal-api y portal-web
```

Actualizar: `git pull && docker compose up -d --build`. Detalles, rotación de claves y problemas frecuentes en [`deploy/DESPLIEGUE.md`](deploy/DESPLIEGUE.md).

Los sistemas con ingreso único se cargan por consola:

```bash
docker compose exec portal-api npm run sistemas:cargar -- /deploy/sistemas.produccion.json
```

## Conectar un sistema nuevo

1. Con ingreso único: implementar `GET /sso/acceso` y `POST /sso/login` con el kit que corresponda y cargar el sistema con `sistemas:cargar`.
2. Sin ingreso único: agregarlo como enlace directo desde **Administrar**, sin tocar la consola.

El contrato completo está en [`docs/sso/CONTRATO.md`](docs/sso/CONTRATO.md).

## Seguridad

Solo RS256; límites de intento por par (correo, IP), por IP y por correo; ALTCHA auto-alojado; cookie `HttpOnly`, `Secure`, `SameSite=Lax`; CSP con `form-action` acotado a los sistemas; rechazo de pedidos que modifican datos desde otro origen; sin pases ni secretos en los registros.

## Documentación

La documentación operativa está en la ECOwiki, en *Desarrollo y Sistemas → ECOportal*.
