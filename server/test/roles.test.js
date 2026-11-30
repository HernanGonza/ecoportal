import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import { decodeJwt } from 'jose';
import { crearEntorno, CLAVE } from './helpers.js';
import { crearPersonalPostgres, crearPoolPersonal, verificarHash } from '../src/personal/postgres.js';
import { crearPersonal } from '../src/personal/index.js';

let t, poolPersonal, personal, url;
before(async () => {
  t = await crearEntorno({
    envolverPersonal: (p) => ({ ...p, rol: async (e, sistema) => (e.id === 'emp-1001' && sistema === 'wiki' ? 'admin' : null) }),
  });
  await t.pool.query("UPDATE sso_sistemas SET rol_base = 'lector' WHERE id = 'wiki'");
  const { rows: [{ db }] } = await t.pool.query('SELECT current_database() AS db');
  const origen = process.env.TEST_DATABASE_URL;
  if (origen.includes('host=')) url = origen.replace('/postgres?', `/${db}?`);
  else { const u = new URL(origen); u.pathname = `/${db}`; url = u.toString(); }
  await t.pool.query(`
    CREATE SCHEMA portal;
    CREATE TABLE portal.empleados (id int, email text, nombre text, apellido text, activo boolean, clave_hash text);
    CREATE TABLE portal.sistema_roles (empleado_id int, sistema text, rol text)`);
  await t.pool.query('INSERT INTO portal.empleados VALUES (1,$1,$2,$3,true,$4),(2,$5,$2,$3,NULL,$6)',
    [' Uno@Ecologia.test ', 'Uno', 'Prueba', await argon2.hash('secreta-1'), 'dos@ecologia.test', await bcrypt.hash('secreta-2', 4)]);
  await t.pool.query("INSERT INTO portal.sistema_roles VALUES (1,'ecosoporte','tecnico')");
  poolPersonal = crearPoolPersonal(url);
  personal = crearPersonalPostgres(poolPersonal);
});
after(async () => { await poolPersonal.end(); await t.cerrar(); });

const pase = async (cookie, sistema) => decodeJwt((await t.post(`/api/entrar/${sistema}`, {}, cookie)).json.token);

test('el pase lleva el rol de Personal, el rol base si no hay fila y nada sin rol_base', async () => {
  const ana = await t.sesion('ana.perez@ecologia.test');
  const luis = await t.sesion('luis.gomez@ecologia.test');
  assert.equal((await pase(ana, 'wiki')).rol, 'admin');
  assert.equal((await pase(luis, 'wiki')).rol, 'lector');
  assert.equal((await pase(ana, 'pesca')).rol, undefined);
});

test('adaptador postgres: busca, verifica argon2 y bcrypt, informa rol y es de solo lectura', async () => {
  const [uno] = await personal.buscarPorCorreo('uno@ecologia.test');
  assert.deepEqual(uno, { id: '1', email: 'uno@ecologia.test', nombre: 'Uno', apellido: 'Prueba', activo: true });
  const [dos] = await personal.buscarPorCorreo('dos@ecologia.test');
  assert.equal(dos.activo, false);
  assert.equal(await personal.verificarClave(uno, 'secreta-1'), true);
  assert.equal(await personal.verificarClave(uno, CLAVE), false);
  assert.equal(await personal.verificarClave(dos, 'secreta-2'), true);
  assert.equal(await personal.rol(uno, 'ecosoporte'), 'tecnico');
  assert.equal(await personal.rol(uno, 'wiki'), null);
  await assert.rejects(poolPersonal.query('DELETE FROM portal.empleados'), /read-only|solo lectura/i);
});

test('hash de formato desconocido se rechaza; $2y$ (PHP) se admite', async () => {
  assert.equal(await verificarHash('5f4dcc3b5aa765d61d8327deb882cf99', 'password'), false);
  const php = (await bcrypt.hash('abc', 4)).replace(/^\$2[ab]\$/, '$2y$');
  assert.equal(await verificarHash(php, 'abc'), true);
});

test('adaptador postgres sin PERSONAL_DATABASE_URL no arranca', () => {
  assert.throws(() => crearPersonal({ personal: { adaptador: 'postgres', databaseUrl: null } }, {}), /PERSONAL_DATABASE_URL/);
});
