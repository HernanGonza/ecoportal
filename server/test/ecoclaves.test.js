import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { crearEntorno } from './helpers.js';

// Vaultwarden simulado: POST /admin (login con token) y POST /admin/invite (cookie VW_ADMIN; 409 si ya está invitado).
const TOKEN = 'token-admin-de-prueba';
const vw = { logins: 0, invitados: new Set(), registrados: new Set(), pedidos: [], vencer: false, caido: false, sinConsulta: false };
let servidorVw;
let t; let sinAlta;

before(async () => {
  servidorVw = http.createServer(async (req, res) => {
    let cuerpo = '';
    for await (const c of req) cuerpo += c;
    if (vw.caido) { res.statusCode = 500; return res.end('x'); }
    if (req.method === 'POST' && req.url === '/admin') {
      if (new URLSearchParams(cuerpo).get('token') !== TOKEN) { res.statusCode = 200; return res.end('<html>login</html>'); }
      vw.logins++;
      res.setHeader('Set-Cookie', `VW_ADMIN=sesion${vw.logins}; Path=/admin; HttpOnly`);
      return res.end('');
    }
    if (req.method === 'POST' && req.url === '/admin/invite') {
      if (vw.vencer) { vw.vencer = false; res.statusCode = 401; return res.end(''); }
      if (!/VW_ADMIN=sesion\d+/.test(req.headers.cookie ?? '')) { res.statusCode = 401; return res.end(''); }
      const { email } = JSON.parse(cuerpo);
      vw.pedidos.push(email);
      if (vw.invitados.has(email)) { res.statusCode = 409; return res.end('{"message":"User already exists"}'); }
      vw.invitados.add(email);
      return res.end(JSON.stringify({ email }));
    }
    const m = req.method === 'GET' && req.url.match(/^\/admin\/users\/by-mail\/(.+)$/);
    if (m) {
      const correo = decodeURIComponent(m[1]);
      if (vw.sinConsulta || !vw.invitados.has(correo)) { res.statusCode = vw.sinConsulta ? 500 : 404; return res.end(''); }
      return res.end(JSON.stringify({ email: correo, _status: vw.registrados.has(correo) ? 0 : 1 }));
    }
    res.statusCode = 404; res.end('');
  });
  await new Promise((ok) => servidorVw.listen(0, '127.0.0.1', ok));
  const adminUrl = `http://127.0.0.1:${servidorVw.address().port}`;
  t = await crearEntorno({ env: {
    ECOCLAVES_ADMIN_URL: adminUrl, ECOCLAVES_ADMIN_TOKEN: TOKEN, ECOCLAVES_URL: 'https://ecoclaves.prueba.invalid',
    LIMITE_ALTA_MIN: '6',
  } });
  sinAlta = await crearEntorno({});
});
after(async () => { await t.cerrar(); await sinAlta.cerrar(); await new Promise((ok) => servidorVw.close(ok)); servidorVw.closeAllConnections?.(); });

const alta = (cookie, cuerpo) => t.post('/api/ecoclaves/alta', cuerpo, cookie);

test('sin ECOCLAVES_ADMIN_URL la función está apagada', async () => {
  const c = await sinAlta.sesion('ana.perez@ecologia.test');
  assert.equal((await sinAlta.post('/api/ecoclaves/alta', {}, c)).status, 404);
});

test('exige sesión', async () => {
  assert.equal((await alta(undefined, {})).status, 401);
});

test('invita al correo de la sesión, aunque el cuerpo traiga otro', async () => {
  const c = await t.sesion('ana.perez@ecologia.test');
  const r = await alta(c, { email: 'intruso@ecologia.test', correo: 'intruso@ecologia.test' });
  assert.equal(r.status, 200);
  assert.equal(r.json.estado, 'invitado');
  assert.equal(r.json.url, 'https://ecoclaves.prueba.invalid/#/signup?email=ana.perez%40ecologia.test&emailReadonly=true');
  assert.deepEqual([...vw.invitados], ['ana.perez@ecologia.test']);
});

const tarjeta = async (entorno, c) => (await entorno.get('/api/tarjetas/ecoclaves/estado', c)).json.tarjeta;

test('la tarjeta dice si falta la cuenta, sin invitar a nadie', async () => {
  await t.pool.query("INSERT INTO sso_sistemas (id, nombre, descripcion, icono, url_login, url_acceso, solo_enlace, siempre_visible) VALUES ('ecoclaves', 'ECOclaves', 'x', 'llave', 'https://ecoclaves.prueba.invalid/#/login?email={correo}', '', true, true)");
  const c = await t.sesion('luis.gomez@ecologia.test');
  const antes = vw.pedidos.length;
  const lista = (await t.get('/api/tarjetas', c)).json.tarjetas.find((x) => x.id === 'ecoclaves');
  assert.equal(lista.consultar, true);
  assert.equal((await tarjeta(t, c)).sin_cuenta, true);
  assert.equal(vw.pedidos.length, antes);
});

test('tarjeta: invitada sin terminar sigue sin cuenta; con cuenta es un enlace común; si no se sabe, también', async () => {
  const c = await t.sesion('ana.perez@ecologia.test');
  assert.equal((await tarjeta(t, c)).sin_cuenta, true);
  vw.registrados.add('ana.perez@ecologia.test');
  const con = await tarjeta(t, c);
  assert.equal(con.sin_cuenta, false);
  assert.equal(con.enlace, 'https://ecoclaves.prueba.invalid/#/login?email=ana.perez%40ecologia.test');
  vw.registrados.delete('ana.perez@ecologia.test');
  vw.sinConsulta = true;
  assert.equal((await tarjeta(t, c)).sin_cuenta, false);
  vw.sinConsulta = false;
});

test('invitada antes y sin terminar: el portal la lleva de nuevo al registro', async () => {
  const c = await t.sesion('ana.perez@ecologia.test');
  const r = await alta(c, {});
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    estado: 'invitado',
    url: 'https://ecoclaves.prueba.invalid/#/signup?email=ana.perez%40ecologia.test&emailReadonly=true',
  });
});

test('con la cuenta ya hecha: avisa y lleva al ingreso', async () => {
  vw.registrados.add('ana.perez@ecologia.test');
  const c = await t.sesion('ana.perez@ecologia.test');
  const r = await alta(c, {});
  assert.deepEqual(r.json, { estado: 'ya_existe', url: 'https://ecoclaves.prueba.invalid' });
});

test('si no se puede consultar el estado: ofrece ingresar y también terminar el registro', async () => {
  vw.sinConsulta = true;
  const c = await t.sesion('ana.perez@ecologia.test');
  const r = await alta(c, {});
  vw.sinConsulta = false;
  assert.equal(r.json.estado, 'ya_existe');
  assert.ok(r.json.registro.includes('#/signup?email=ana.perez%40ecologia.test'));
});

test('reutiliza la sesión de admin y entra de nuevo si vence', async () => {
  const antes = vw.logins;
  const c = await t.sesion('luis.gomez@ecologia.test');
  assert.equal((await alta(c, {})).json.estado, 'invitado');
  assert.equal(vw.logins, antes, 'no vuelve a entrar a /admin por cada persona');
  vw.vencer = true;
  vw.invitados.delete('luis.gomez@ecologia.test');
  assert.equal((await alta(c, {})).json.estado, 'invitado');
  assert.equal(vw.logins, antes + 1, 'renueva la sesión de admin una sola vez');
});

test('quien dejó de estar activo en Personal no puede crear su cuenta', async () => {
  const c = await t.sesion('ana.perez@ecologia.test');
  await t.pool.query("UPDATE empleados SET activo = false WHERE id = 'emp-1001'");
  const antes = vw.pedidos.length;
  const r = await alta(c, {});
  await t.pool.query("UPDATE empleados SET activo = true WHERE id = 'emp-1001'");
  assert.equal(r.status, 403);
  assert.equal(vw.pedidos.length, antes, 'no llegó nada a ECOclaves');
});

test('si ECOclaves no responde: 502 y nada se filtra', async () => {
  vw.caido = true;
  const c = await t.sesion('ana.perez@ecologia.test');
  const r = await alta(c, {});
  vw.caido = false;
  assert.equal(r.status, 502);
  assert.deepEqual(r.json, { error: 'ecoclaves' });
});

test('limita los pedidos por sesión', async () => {
  const c = await t.sesion('ana.perez@ecologia.test');
  const estados = [];
  for (let i = 0; i < 8; i++) estados.push((await alta(c, {})).status);
  assert.ok(estados.includes(429), `esperaba un 429 entre ${estados}`);
});
