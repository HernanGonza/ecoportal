// Adaptador de MySQL contra una base temporal con la forma de la de Personal y datos inventados.
// Se salta sin TEST_MYSQL_URL (usuario administrador de un MySQL DESCARTABLE: crea y borra la base rrhh_personal):
//   docker run --rm -d --name mysql-prueba -e MYSQL_ROOT_PASSWORD=prueba -p 127.0.0.1:33999:3306 mysql:8.0
//   TEST_MYSQL_URL=mysql://root:prueba@127.0.0.1:33999 npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { decodeJwt } from 'jose';
import { crearEntorno } from './helpers.js';
import { crearPersonalMysql, crearPoolPersonalMysql } from '../src/personal/mysql.js';
import { crearPersonal } from '../src/personal/index.js';

const origen = process.env.TEST_MYSQL_URL;
const opciones = { skip: origen ? false : 'sin TEST_MYSQL_URL' };
const CLAVE = 'una-clave-propia';
let admin, pool, personal, t;

before(async () => {
  if (!origen) return;
  admin = await mysql.createConnection({ uri: origen, multipleStatements: true });
  await admin.query(`
    DROP DATABASE IF EXISTS rrhh_personal; DROP USER IF EXISTS 'ecoportal'@'172.%';
    CREATE DATABASE rrhh_personal;
    CREATE TABLE rrhh_personal.employee (id varchar(36) PRIMARY KEY, dni varchar(255) UNIQUE, firstName varchar(255) NOT NULL,
      lastName varchar(255) NOT NULL, email varchar(255), phone varchar(255), isActive tinyint NOT NULL DEFAULT 1,
      functionAreaId varchar(36));
    CREATE TABLE rrhh_personal.function_area (id varchar(36) PRIMARY KEY, name varchar(255) NOT NULL, isActive tinyint NOT NULL DEFAULT 1);
    INSERT INTO rrhh_personal.function_area (id, name) VALUES ('a-1', 'Dirección de Informática');
    CREATE TABLE rrhh_personal.\`user\` (id varchar(36) PRIMARY KEY, username varchar(255) NOT NULL UNIQUE,
      passwordHash varchar(255) NOT NULL, role varchar(20) NOT NULL DEFAULT 'EMPLOYEE', employeeId varchar(36) UNIQUE)`);
  const personas = [
    // id, dni, correo, activo, clave (null = sin usuario)
    ['e-1', '30111222', ' Uno@Ecologia.test ', 1, CLAVE],
    ['e-2', '9222333', 'dni@ecologia.test', 1, '9222333'],
    ['e-3', '30333444', 'baja@ecologia.test', 0, CLAVE],
    ['e-4', '30444555', 'sinusuario@ecologia.test', 1, null],
    ['e-5', '30555666', 'repetido@ecologia.test', 0, CLAVE],
    ['e-6', '30666777', 'repetido@ecologia.test', 1, CLAVE],
  ];
  for (const [id, dni, email, activo, clave] of personas) {
    await admin.query('INSERT INTO rrhh_personal.employee (id,dni,firstName,lastName,email,isActive,functionAreaId) VALUES (?,?,?,?,?,?,?)',
      [id, dni, 'Nombre', 'Apellido', email, activo, id === 'e-1' ? 'a-1' : null]);
    if (clave) {
      await admin.query('INSERT INTO rrhh_personal.`user` (id,username,passwordHash,employeeId) VALUES (?,?,?,?)',
        [`u-${id}`, `usuario-${id}`, await bcrypt.hash(clave, 4), id]);
    }
  }
  // El mismo SQL del despliegue, abierto a cualquier origen solo en esta base descartable.
  const permisos = readFileSync(new URL('../../deploy/personal-mysql.sql', import.meta.url), 'utf8');
  await admin.query("DROP USER IF EXISTS 'ecoportal'@'%'");
  await admin.query(permisos.replaceAll("'172.%'", "'%'").replaceAll('<generar>', 'solo-lectura'));
  const u = new URL(origen);
  u.username = 'ecoportal'; u.password = 'solo-lectura'; u.pathname = '/rrhh_personal';
  pool = crearPoolPersonalMysql(u.toString());
  personal = crearPersonalMysql(pool);
  t = await crearEntorno({ envolverPersonal: () => personal });
});
after(async () => {
  if (!origen) return;
  await pool?.end();
  await t?.cerrar();
  await admin.query("DROP DATABASE rrhh_personal; DROP USER IF EXISTS 'ecoportal'@'%'");
  await admin.end();
});

const ingresar = (email, clave) => t.ingresar(email, clave);

test('busca solo empleados con usuario y prefiere la ficha activa', opciones, async () => {
  assert.deepEqual(await personal.buscarPorCorreo('uno@ecologia.test'),
    [{ id: 'e-1', email: 'uno@ecologia.test', nombre: 'Nombre', apellido: 'Apellido', activo: true, area: 'Dirección de Informática' }]);
  assert.equal((await personal.buscarPorCorreo('dni@ecologia.test'))[0].area, null);
  assert.deepEqual(await personal.buscarPorCorreo('sinusuario@ecologia.test'), []);
  assert.deepEqual(await personal.buscarPorCorreo('únó@ecologia.test'), []);
  assert.deepEqual((await personal.buscarPorCorreo('repetido@ecologia.test')).map((e) => e.id), ['e-6']);
  assert.equal((await personal.buscarPorCorreo('baja@ecologia.test'))[0].activo, false);
});

test('ingresa con la clave propia y el pase no lleva rol', opciones, async () => {
  const r = await ingresar('uno@ecologia.test', CLAVE);
  assert.equal(r.status, 200);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  await t.pool.query("UPDATE sso_sistemas SET rol_base = 'lector' WHERE id = 'wiki'");
  const pase = decodeJwt((await t.post('/api/entrar/wiki', {}, cookie)).json.token);
  assert.equal(pase.sub, 'e-1');
  assert.equal(pase.rol, undefined);
});

test('rechaza clave mala, baja y correo sin usuario', opciones, async () => {
  assert.equal((await ingresar('uno@ecologia.test', 'otra-clave')).status, 401);
  assert.equal((await ingresar('baja@ecologia.test', CLAVE)).status, 401);
  assert.equal((await ingresar('sinusuario@ecologia.test', CLAVE)).status, 404);
});

test('con el DNI como clave no ingresa: manda a cambiarla en Personal', opciones, async () => {
  const r = await ingresar('dni@ecologia.test', '9222333');
  assert.equal(r.status, 403);
  assert.equal(r.json.error, 'cambiar_clave');
  assert.equal(r.json.cambioUrl, 'https://personal.invalid/recupero');
  assert.deepEqual(r.headers.getSetCookie(), [], 'no abre sesión');
  assert.equal(await personal.exigeCambioDeClave({ id: 'e-2' }, '9.222.333'), true);
  assert.equal(await personal.exigeCambioDeClave({ id: 'e-1' }, CLAVE), false);
  // Con una clave incorrecta no se revela nada sobre el DNI.
  assert.equal((await ingresar('dni@ecologia.test', 'cualquiera')).status, 401);
});

test('el usuario de la base solo puede leer las columnas necesarias', opciones, async () => {
  await assert.rejects(pool.query('SELECT phone FROM employee'), /denied/i);
  await assert.rejects(pool.query('SELECT username FROM `user`'), /denied/i);
  await assert.rejects(pool.query('UPDATE employee SET isActive = 0'), /denied|read.only/i);
});

test('adaptador mysql sin PERSONAL_DATABASE_URL no arranca', () => {
  assert.throws(() => crearPersonal({ personal: { adaptador: 'mysql', databaseUrl: null } }, {}), /PERSONAL_DATABASE_URL/);
});
