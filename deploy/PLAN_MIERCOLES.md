# Plan: EcoPortal en la VM de Personal (miércoles 02/12/2026)

Para quien administra el sistema de Personal. Personal está en producción: **no se modifica su aplicación ni sus
tablas**; solo se agrega una tabla de roles, dos vistas y un usuario de solo lectura, con respaldo previo.

> **01/12:** Personal usa **MySQL 8**, no PostgreSQL. Se usa el adaptador `mysql` (`PERSONAL_ADAPTER=mysql`), que lee
> `employee` y `user` sin crear nada: en la base solo se agrega el usuario de `deploy/personal-mysql.sql`. La sección 2
> y la vuelta atrás de PostgreSQL **no aplican**. No se envían roles: cada sistema conserva los suyos. Quien tenga el DNI
> como clave no ingresa hasta cambiarla en Personal.

## Estado del código (30/11/2026)

| Pieza | Estado |
|---|---|
| EcoSoporte: `/auth/portal`, `/sso/acceso`, claim `rol` | Hecho y probado en local; falta subirlo |
| EcoWiki: `/sso/login`, `/sso/acceso`, claim `rol`, `LOGIN_LOCAL=false` | Hecho y probado en local; falta subirlo |
| EcoPortal: adaptador `postgres` y claim `rol` | Hecho contra las vistas de la sección 2; **sin probar con la base real** |
| EcoPortal: compose para esta VM | Hecho; Docker sin probar |
| EcoClaves | Sin ingreso único (clave maestra propia). El portal muestra una tarjeta que abre su ingreso con el correo cargado (`solo_enlace`, migración `003`, se aplica al arrancar) |

## 1. Datos a relevar (sin enviar claves reales)

El adaptador sirve para **PostgreSQL** con claves **argon2 o bcrypt**. Con otro motor u otro formato de clave hay que
escribir otro adaptador: confirmarlo primero.

- [ ] Motor y versión de la base; nombre de base, esquema y tabla de empleados.
- [ ] Columnas: identificador (y su tipo), correo, nombre, apellido, activo, hash de la clave.
- [ ] Algoritmo del hash (argon2, bcrypt, otro) y un ejemplo generado con una clave inventada.
- [ ] ¿Hay correos vacíos o repetidos? El portal no deja ingresar en esos casos.
- [ ] ¿El sistema de Personal usa migraciones que puedan borrar objetos que no conoce?
- [ ] VM: IP interna, Docker disponible, qué ocupa los puertos 80/443 y qué puerto puede usar el portal.
- [ ] URLs de registro y de recupero de clave. El portal no cambia claves: solo enlaza a la página de Personal. Confirmar que exista.

## 2. Base de datos (propuesta para PostgreSQL; adaptar nombres y tipos)

Antes: respaldo completo y prueba en una copia.

```sql
CREATE SCHEMA IF NOT EXISTS portal;

CREATE TABLE portal.sistema_roles (
  empleado_id text NOT NULL,          -- usar el tipo real del identificador
  sistema     text NOT NULL,
  rol         text NOT NULL,
  PRIMARY KEY (empleado_id, sistema),
  CHECK ((sistema = 'ecosoporte' AND rol IN ('solicitante','tecnico','admin'))
      OR (sistema = 'wiki'       AND rol IN ('lector','admin')))
);

-- Ajustar el SELECT a la tabla y columnas reales.
CREATE VIEW portal.empleados AS
  SELECT id::text AS id, email, nombre, apellido, activo, clave_hash FROM public.empleados;

CREATE ROLE ecoportal LOGIN PASSWORD '<generar>';
GRANT USAGE ON SCHEMA portal TO ecoportal;
GRANT SELECT ON portal.empleados, portal.sistema_roles TO ecoportal;
```

Se usa una tabla y no una columna por sistema: no altera la tabla de empleados y sumar un sistema es sumar filas.
Quien no tiene fila recibe el rol base (`solicitante` / `lector`). Los administradores de un espacio de la wiki
se siguen definiendo en la wiki.

Cargar al menos un `admin` en `ecosoporte` y otro en `wiki` antes de probar.

## 3. Claim `rol`

- El portal agrega `rol` al pase (`use=login` y `use=acceso`) según `sistema_roles` para ese `aud`.
- Sin fila, envía el rol base. Así, quitar una fila quita el permiso en el siguiente ingreso.
- El rol se aplica al ingresar: una sesión ya abierta no cambia hasta que se vuelva a entrar.
- Registrado en `docs/sso/CONTRATO.md`.

## 4. DNS, certificado y HAProxy

- [ ] `ecoportal.ecologia.misiones.gob.ar`: subdominio creado; confirmar que resuelve.
- [ ] pfSense → ACME: certificado nuevo, cuenta `haproxy`, mismo método que los existentes.
- [ ] HAProxy: backend a la VM de Personal, conservando `Host` y agregando `X-Forwarded-For`.
- [ ] Ajustar `TRUST_PROXY` al número real de saltos y verificar la IP registrada en los ingresos.

## 5. Levantar el portal

- [ ] `.env`: `SSO_ISSUER` y `PORTAL_URL` = `https://ecoportal.ecologia.misiones.gob.ar`, `PORTAL_BASE_PATH=/`,
      `VITE_BASE=/`, `FORM_ACTION_ORIGINS="https://ecosoporte.ecologia.misiones.gob.ar https://ecowiki.ecologia.misiones.gob.ar https://ecotramites.ecologia.misiones.gob.ar https://ecodatos.ecologia.misiones.gob.ar https://tramites.ecologia.misiones.gob.ar"`.
      ECOclaves no se agrega ahí: su tarjeta es un enlace.
- [ ] Clave de firma **nueva** (`deploy/generar-clave.sh`); no reutilizar la de la prueba.
- [ ] `PERSONAL_ADAPTER=postgres` y `PERSONAL_DATABASE_URL` con el usuario `ecoportal`; `PORTAL_PERMITIR_ADAPTADOR_PRUEBA` vacío.
- [ ] `PORTAL_BIND` = dirección y puerto que usará HAProxy; limitar ese puerto en el firewall a su IP.
- [ ] `npm run sistemas:cargar` con `deploy/sistemas.produccion.ejemplo.json`.
- [ ] Reloj sincronizado (NTP) en las dos VM: el pase vive 60 s.
- [ ] Las apps deben alcanzar `https://ecoportal…/.well-known/jwks.json` y el portal debe alcanzar
      `https://ecosoporte…` y `https://ecowiki…` (revisar NAT hairpin en pfSense).

## 6. Pruebas

- [ ] Ingresar, ver las tarjetas con el rol correcto y entrar a cada sistema.
- [ ] Empleado inactivo: no ingresa. Correo repetido: no ingresa.
- [ ] Cambiar un rol y comprobar que se aplica al volver a entrar.
- [ ] El usuario `ecoportal` no puede escribir en la base.

## Vuelta atrás

Detener el portal y quitar su backend de HAProxy. En la base: `DROP SCHEMA portal CASCADE; DROP ROLE ecoportal;`
(solo borra lo agregado). Dejar `LOGIN_LOCAL=true` en la wiki hasta que el portal pase las pruebas; recién entonces ponerlo en `false`.
