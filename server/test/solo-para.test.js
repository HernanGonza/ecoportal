import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers.js';
import { validarSistemas } from '../src/sistemas.js';

let t;
before(async () => { t = await crearEntorno({}); });
after(async () => { await t.cerrar(); });

const ids = (r) => r.json.tarjetas.map((x) => x.id);

test('una tarjeta con solo_para la ven únicamente esas personas', async () => {
  await t.pool.query(
    `INSERT INTO sso_sistemas (id,nombre,descripcion,icono,url_login,url_acceso,siempre_visible,activo,solo_enlace,solo_para)
     VALUES ('correo','ECOcorreo','Correo','mail','https://ecocorreo.invalid/','https://ecocorreo.invalid/',true,true,true,$1)`,
    [['ana.perez@ecologia.test']]);
  const ana = await t.sesion('ana.perez@ecologia.test');
  const luis = await t.sesion('luis.gomez@ecologia.test');
  assert.ok(ids(await t.get('/api/tarjetas', ana)).includes('correo'));
  assert.equal(ids(await t.get('/api/tarjetas', luis)).includes('correo'), false);
  assert.equal(ids(await t.get('/api/tarjetas/estado', luis)).includes('correo'), false);
  assert.equal((await t.get('/api/tarjetas/correo/estado', luis)).status, 404);
  assert.equal((await t.get('/api/tarjetas/correo/estado', ana)).status, 200);
});

test('validarSistemas: solo_para se normaliza y se valida', () => {
  const base = { id: 'x', nombre: 'X', url_login: 'https://x.invalid/', url_acceso: 'https://x.invalid/' };
  assert.deepEqual(validarSistemas([{ ...base, solo_para: [' A@B.com ', 'a@b.com'] }], { produccion: true })[0].solo_para, ['a@b.com']);
  assert.equal(validarSistemas([base], { produccion: true })[0].solo_para, null);
  assert.throws(() => validarSistemas([{ ...base, solo_para: [] }], { produccion: true }));
  assert.throws(() => validarSistemas([{ ...base, solo_para: ['no-es-correo'] }], { produccion: true }));
});
