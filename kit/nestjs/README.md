# Ingreso único del ECOportal para Personal (NestJS)

Módulo `sso` para el backend de Personal (`rrhhmini`, NestJS 11 + TypeORM + MySQL). Permite que quien entra desde el ECOportal llegue a Personal **sin volver a escribir DNI y clave**: el portal ya verificó su identidad y le entrega un pase firmado.

- **No modifica** el login actual (`POST /auth/login`), ni el frontend, ni ninguna entidad.
- Emite **el mismo JWT y la misma cookie `token`** que el login normal, llamando a `AuthService.login()`: no hay una segunda forma de armar la sesión.
- Contrato completo: [`docs/sso/CONTRATO.md`](../../docs/sso/CONTRATO.md). Probado contra sus vectores de prueba.

## Qué copiar

Solo la carpeta **`src/sso/`** (6 archivos) a `src/sso/` de rrhhmini. Las carpetas `src/auth`, `src/employees` y `src/audit` de este kit son **simulacros** que existen solo para correr las pruebas: no se copian.

```
src/sso/
├─ sso.module.ts        módulo (se suma a AppModule)
├─ sso.controller.ts    GET /sso/acceso y POST /sso/login
├─ sso.service.ts       verificación, búsqueda por correo y apertura de sesión
├─ sso-verificador.ts   verificación del pase (solo depende de `jose`)
├─ sso-jti.store.ts     almacén de pases usados, en la base de Personal
└─ sin-acceso.ts        página «sin acceso»
```

## Pasos

1. `npm install jose@^5.10.0`  (única dependencia nueva).
2. Copiar `src/sso/` y agregar `SsoModule` a los `imports` de `AppModule`.
3. Variables de entorno del backend:

   | Variable | Valor |
   | --- | --- |
   | `SSO_ISSUER` | `https://ecoportal.ecologia.misiones.gob.ar` |
   | `SSO_JWKS_URL` | `https://ecoportal.ecologia.misiones.gob.ar/.well-known/jwks.json` |
   | `SSO_AUDIENCE` | `personal` (el id con el que se cargue en el portal) |
   | `SSO_PORTAL_URL` | `https://ecoportal.ecologia.misiones.gob.ar/` (para el anti-CSRF y el enlace «volver al portal») |
   | `SSO_INICIO_URL` | Opcional. Adónde se redirige tras entrar; por defecto `/` |

   **Con `SSO_JWKS_URL` vacío el ingreso único queda desactivado** y las rutas responden 404. Sirve como interruptor y como vuelta atrás.
4. Desplegar. La primera vez crea sola la tabla `sso_jti_usados` (pases ya usados). Si el usuario de la base no tiene permiso `CREATE`, crearla a mano:

   ```sql
   CREATE TABLE IF NOT EXISTS sso_jti_usados (jti VARCHAR(128) NOT NULL PRIMARY KEY, expira BIGINT NOT NULL);
   ```
5. Comprobar (sin pase deben dar 401 y 403, no 404 ni HTML de la web):

   ```bash
   curl -si https://personal.ecologia.misiones.gob.ar/api/sso/acceso | head -3
   curl -si -X POST -d token=x https://personal.ecologia.misiones.gob.ar/api/sso/login | head -3
   ```

Las rutas quedan bajo el mismo prefijo que `/api/auth/login` (en producción, `/api/sso/...`). Si Traefik filtra por prefijo, hay que asegurarse de que `/api/sso` llegue al backend.

## Qué hace cada ruta

| Ruta | Quién la llama | Respuesta |
| --- | --- | --- |
| `GET /sso/acceso` con `Authorization: Bearer <pase acceso>` | El portal, de servidor a servidor, para decidir si muestra la tarjeta | `200 {"acceso":true}`, `200 {"acceso":false}` o `401` |
| `POST /sso/login` con `token=<pase login>` | El navegador, por un formulario autoenviado desde el portal | `302` a `SSO_INICIO_URL` con la cookie `token`, o `403` con la página «sin acceso» |

Reglas de seguridad (todas con prueba):

- Solo RS256, firma contra el JWKS del portal (solo https), `iss`, `aud` (texto exacto), vigencia de 60 s con 60 s de tolerancia y uso (`acceso` o `login`).
- El pase `login` es de **un solo uso**: la clave primaria de `sso_jti_usados` lo hace atómico, también con varios procesos.
- El `POST` rechaza `Origin` ajeno (y `null`) y `Sec-Fetch-Site: cross-site`.
- El motivo de un rechazo **nunca** se informa al cliente: siempre 401 o 403 genéricos.
- La persona se busca por correo en `employee` (sin distinguir mayúsculas ni espacios). **Si el correo figura en más de un empleado con usuario, no hay acceso**; tampoco si el empleado está inactivo o no tiene usuario.
- Todas las respuestas llevan `Cache-Control: no-store`, y el POST tiene límite de pedidos (`@Throttle`).
- El ingreso queda en la auditoría como `LOGIN` con `details.via = "sso"`.

## Para revisar antes de integrar

- **Nombres de las propiedades de `Employee`.** El módulo usa `email` e `isActive` (salen de los nombres de columna de la base). Confirmar en `employee.entity.ts`.
- **`@Throttle({ global: … })`** usa el mismo nombre de límite que `POST /auth/login`. Si el `ThrottlerModule` no define un límite `global`, ajustar el nombre.
- **El backend tiene que poder llegar al JWKS del portal por https** (`SSO_JWKS_URL`). Si están en la misma VM y falla por la red, hay que agregar el nombre en `extra_hosts` o usar la red interna.
- **La búsqueda por correo se probó con SQLite en memoria**, no con MySQL real. Usa `LOWER(TRIM(...))`, que es estándar, pero conviene probarla una vez en el entorno de pruebas.

## Del lado del portal

Cuando el módulo esté desplegado, el portal pasa la tarjeta de «enlace directo» a ingreso único. Lo hace Hernán con un JSON (`npm run sistemas:cargar`):

```json
[{
  "id": "personal",
  "nombre": "Personal",
  "descripcion": "Legajos y datos del personal",
  "icono": "users",
  "url_login": "https://personal.ecologia.misiones.gob.ar/api/sso/login",
  "url_acceso": "https://personal.ecologia.misiones.gob.ar/api/sso/acceso",
  "siempre_visible": true
}]
```

(Ajustar nombre y descripción a como figura hoy.) Mientras `SSO_JWKS_URL` esté vacío o el módulo no esté desplegado, la tarjeta debe seguir como enlace.

## Pruebas

```bash
npm install
npm test        # 18 pruebas: los vectores del contrato, un solo uso, correo repetido, CSRF, desactivado
```

Las pruebas arman una app Nest real con TypeORM (SQLite en memoria), un servidor de JWKS local y los tokens de `docs/sso/vectores`, y comprueban que el JWT de la cookie lleve exactamente los mismos campos que el del login normal (`username`, `sub`, `role`, `employeeId`).
