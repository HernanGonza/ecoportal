import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers.js';
import { normalizarDireccion, idDesde } from '../src/admin.js';

let t; let ana; let luis;
before(async () => {
  t = await crearEntorno({ env: { PORTAL_ADMINS: ' Ana.Perez@ecologia.test ' } });
  ana = await t.sesion('ana.perez@ecologia.test');
  luis = await t.sesion('luis.gomez@ecologia.test');
});
after(async () => { await t.cerrar(); });

const pedir = async (metodo, ruta, cookie, cuerpo, extra = {}) => {
  const r = await fetch(`${t.url}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...extra },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
};

test('normalizarDireccion: IP → http, nombre → https, esquema respetado, basura rechazada', () => {
  assert.equal(normalizarDireccion('10.0.0.5:8080'), 'http://10.0.0.5:8080/');
  assert.equal(normalizarDireccion('ecowiki.ecologia.misiones.gob.ar'), 'https://ecowiki.ecologia.misiones.gob.ar/');
  assert.equal(normalizarDireccion('http://10.0.0.9/app'), 'http://10.0.0.9/app');
  for (const malo of ['', 'javascript:alert(1)', 'ftp://x.com', 'https://u:p@x.com', 'ht tp://x']) {
    assert.throws(() => normalizarDireccion(malo), malo);
  }
  assert.equal(idDesde('ECOtrámites — Pagos'), 'ecotramites-pagos');
});

test('/api/sesion informa si la persona es administradora', async () => {
  assert.equal((await t.get('/api/sesion', ana)).json.admin, true);
  assert.equal((await t.get('/api/sesion', luis)).json.admin, false);
});

test('solo administradores: sin sesión 401, otra persona 403, en todas las rutas', async () => {
  assert.equal((await pedir('GET', '/api/admin/sistemas')).status, 401);
  assert.equal((await pedir('GET', '/api/admin/sistemas', luis)).status, 403);
  assert.equal((await pedir('POST', '/api/admin/sistemas', luis, { nombre: 'X', url: 'https://x.invalid' })).status, 403);
  assert.equal((await pedir('PUT', '/api/admin/sistemas/wiki', luis, { nombre: 'Y' })).status, 403);
  assert.equal((await pedir('DELETE', '/api/admin/sistemas/wiki', luis)).status, 403);
});

test('PUT/DELETE entre sitios se rechazan (mismo control que POST)', async () => {
  const r = await pedir('DELETE', '/api/admin/sistemas/wiki', ana, null, { Origin: 'https://otro.invalid' });
  assert.equal(r.status, 403);
  assert.equal(r.json.error, 'origen');
});

test('alta con solo una IP: aparece como tarjeta para todos y se puede ocultar y borrar', async () => {
  const alta = await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'Cámara del vivero', url: '10.0.0.77:8080', descripcion: 'Vista en vivo', icono: 'sol' });
  assert.equal(alta.status, 201);
  assert.equal(alta.json.sistema.id, 'camara-del-vivero');
  assert.equal(alta.json.sistema.url, 'http://10.0.0.77:8080/');
  const tarj = (await t.get('/api/tarjetas', luis)).json.tarjetas.find((x) => x.id === 'camara-del-vivero');
  assert.equal(tarj.enlace, 'http://10.0.0.77:8080/');
  assert.equal(tarj.estado, 'disponible');

  assert.equal((await pedir('PUT', '/api/admin/sistemas/camara-del-vivero', ana, { activo: false })).status, 200);
  assert.equal((await t.get('/api/tarjetas', luis)).json.tarjetas.some((x) => x.id === 'camara-del-vivero'), false);

  assert.equal((await pedir('PUT', '/api/admin/sistemas/camara-del-vivero', ana, { activo: true, solo_para: ['ana.perez@ecologia.test'] })).status, 200);
  assert.equal((await t.get('/api/tarjetas', luis)).json.tarjetas.some((x) => x.id === 'camara-del-vivero'), false);
  assert.ok((await t.get('/api/tarjetas', ana)).json.tarjetas.some((x) => x.id === 'camara-del-vivero'));

  assert.equal((await pedir('DELETE', '/api/admin/sistemas/camara-del-vivero', ana)).status, 200);
  assert.equal((await pedir('DELETE', '/api/admin/sistemas/camara-del-vivero', ana)).status, 404);
});

test('alta inválida o repetida: 400 con mensaje', async () => {
  assert.equal((await pedir('POST', '/api/admin/sistemas', ana, { nombre: '', url: 'https://x.invalid' })).status, 400);
  assert.equal((await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'Algo', url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'Algo', url: 'https://a.invalid', icono: 'hack' })).status, 400);
  assert.equal((await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'Algo', url: 'https://a.invalid', solo_para: ['no-es-correo'] })).status, 400);
  assert.equal((await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'Uno', url: 'https://a.invalid' })).status, 201);
  const dup = await pedir('POST', '/api/admin/sistemas', ana, { nombre: 'uno', url: 'https://b.invalid' });
  assert.equal(dup.status, 400);
  assert.match(dup.json.mensaje, /Ya existe/);
});

test('un sistema con ingreso único: se edita lo visible, pero no su dirección y no se borra', async () => {
  const u = await pedir('PUT', '/api/admin/sistemas/wiki', ana, { url: 'https://malo.invalid/' });
  assert.equal(u.status, 400);
  const n = await pedir('PUT', '/api/admin/sistemas/wiki', ana, { descripcion: 'Documentación' });
  assert.equal(n.status, 200);
  const d = await pedir('DELETE', '/api/admin/sistemas/wiki', ana);
  assert.equal(d.status, 404);
  const fila = (await t.pool.query("SELECT url_login FROM sso_sistemas WHERE id='wiki'")).rows[0];
  assert.equal(fila.url_login, 'http://wiki.invalid/sso/login');
});
