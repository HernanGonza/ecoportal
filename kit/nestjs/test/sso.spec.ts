import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AuditService } from '../src/audit/audit.service';
import { Role } from '../src/auth/role.enum';
import { User } from '../src/auth/user.entity';
import { Employee } from '../src/employees/employee.entity';
import { AuthModule } from '../src/auth/auth.module';
import { AuditModule } from '../src/audit/audit.module';
import { SsoModule } from '../src/sso/sso.module';

// Vectores del contrato (ecoportal/docs/sso/vectores): tokens reales firmados con la clave de PRUEBA y reloj fijo.
const dir = path.join(__dirname, '../../../docs/sso/vectores');
const V = JSON.parse(readFileSync(path.join(dir, 'vectores.PRUEBA.json'), 'utf8'));
const JWKS = readFileSync(path.join(dir, V.jwks), 'utf8');
const SECRETO = 'secreto-de-prueba-de-personal';
const PORTAL = 'https://portal.prueba.invalid';
const EMAIL = 'ana.perez@ecologia.test'; // el del vector

let jwks: http.Server;
let jwksUrl: string;
beforeAll(async () => {
  jwks = http.createServer((_q, r) => { r.setHeader('content-type', 'application/json'); r.end(JWKS); });
  await new Promise<void>((ok) => jwks.listen(0, '127.0.0.1', ok));
  jwksUrl = `http://127.0.0.1:${(jwks.address() as { port: number }).port}/.well-known/jwks.json`;
});
afterAll(() => { jwks.close(); });
beforeEach(() => { jest.spyOn(Date, 'now').mockReturnValue(V.ahora * 1000); });
afterEach(() => { jest.restoreAllMocks(); });

async function crear(env: Record<string, string> = {}) {
  const base = { JWT_SECRET: SECRETO, SSO_ISSUER: V.iss, SSO_AUDIENCE: V.aud_esperada, SSO_JWKS_URL: jwksUrl, SSO_PORTAL_URL: `${PORTAL}/`, SSO_INICIO_URL: '/inicio', ...env };
  const mod = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => base] }),
      TypeOrmModule.forRoot({ type: 'sqljs', entities: [User, Employee], synchronize: true }),
      AuthModule, AuditModule, SsoModule,
    ],
  }).compile();
  const app: INestApplication = mod.createNestApplication();
  await app.init();
  const db = mod.get(DataSource);
  const emp = db.getRepository(Employee);
  const usr = db.getRepository(User);
  const alta = async (email: string, opciones: { activo?: boolean; role?: Role; username?: string } = {}) => {
    const e = await emp.save(emp.create({ firstName: 'Ana', lastName: 'Pérez', email, dni: '28907937', isActive: opciones.activo ?? true }));
    return usr.save(usr.create({ username: opciones.username ?? `u-${e.id}`, passwordHash: 'x', role: opciones.role ?? Role.EMPLOYEE, employee: e }));
  };
  return { app, mod, alta, auditoria: mod.get(AuditService) };
}

const login = (app: INestApplication, token: string, origen: string | null = PORTAL) => {
  const r = request(app.getHttpServer()).post('/sso/login').type('form').send({ token });
  return origen ? r.set('Origin', origen) : r;
};
const acceso = (app: INestApplication, token: string) =>
  request(app.getHttpServer()).get('/sso/acceso').set('Authorization', `Bearer ${token}`);

describe('POST /sso/login', () => {
  it('abre la sesión con el MISMO JWT y la MISMA cookie que el login normal, y redirige al inicio', async () => {
    const t = await crear();
    const u = await t.alta(EMAIL, { role: Role.ADMINISTRATIVE, username: '28907937' });
    const r = await login(t.app, V.casos.valido_login.token);
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/inicio');
    expect(r.headers['cache-control']).toContain('no-store');
    const cookie = (r.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/Max-Age=28800/i);
    const jwt = cookie.split(';')[0].slice('token='.length);
    const payload = t.mod.get(JwtService).verify(jwt, { secret: SECRETO });
    expect(payload).toMatchObject({ username: '28907937', sub: u.id, role: 'ADMINISTRATIVE', employeeId: u.employee.id });
    expect(Object.keys(payload).sort()).toEqual(['employeeId', 'exp', 'iat', 'role', 'sub', 'username']);
    expect(t.auditoria.entradas[0]).toMatchObject({ username: '28907937', action: 'LOGIN', details: { via: 'sso' } });
    await t.app.close();
  });

  it('el pase es de un solo uso', async () => {
    const t = await crear();
    await t.alta(EMAIL);
    expect((await login(t.app, V.casos.jti_repetido.token)).status).toBe(302);
    const otra = await login(t.app, V.casos.jti_repetido.token);
    expect(otra.status).toBe(403);
    expect(otra.headers['set-cookie']).toBeUndefined();
    await t.app.close();
  });

  it('el correo del pase se busca sin distinguir mayúsculas ni espacios', async () => {
    const t = await crear();
    await t.alta(`  ${EMAIL.toUpperCase()} `);
    expect((await login(t.app, V.casos.email_mayusculas.token)).status).toBe(302);
    await t.app.close();
  });

  it.each(['vencido', 'iss_ajeno', 'aud_ajeno', 'firma_ajena', 'kid_desconocido', 'use_cambiado', 'alg_none', 'hs256', 'basura'])(
    'rechaza el vector %s con la página «sin acceso» (403), sin cookie y sin decir el motivo', async (caso) => {
      const t = await crear();
      await t.alta(EMAIL);
      const r = await login(t.app, V.casos[caso].token);
      expect(r.status).toBe(403);
      expect(r.headers['set-cookie']).toBeUndefined();
      expect(r.text).toContain('Sin acceso');
      expect(r.text).not.toMatch(/firma|alg|iss|aud|exp|jti/i);
      await t.app.close();
    });

  it('sin usuario, con empleado inactivo o con el correo repetido: 403', async () => {
    let t = await crear();
    expect((await login(t.app, V.casos.valido_login.token)).status).toBe(403); // el correo no existe
    await t.app.close();

    t = await crear();
    await t.alta(EMAIL, { activo: false });
    expect((await login(t.app, V.casos.valido_login.token)).status).toBe(403);
    await t.app.close();

    t = await crear();
    await t.alta(EMAIL);
    await t.alta(EMAIL.toUpperCase()); // dos empleados con usuario y el mismo correo: no se adivina cuál
    expect((await login(t.app, V.casos.valido_login.token)).status).toBe(403);
    await t.app.close();
  });

  it('rechaza un POST que viene de otro origen (aunque el pase sea válido y no quede consumido)', async () => {
    const t = await crear();
    await t.alta(EMAIL);
    expect((await login(t.app, V.casos.valido_login.token, 'https://malo.invalid')).status).toBe(403);
    expect((await login(t.app, V.casos.valido_login.token, 'null')).status).toBe(403);
    const sinOrigen = await login(t.app, V.casos.valido_login.token, null).set('Sec-Fetch-Site', 'cross-site');
    expect(sinOrigen.status).toBe(403);
    expect((await login(t.app, V.casos.valido_login.token)).status).toBe(302); // el pase seguía sin usar
    await t.app.close();
  });
});

describe('GET /sso/acceso', () => {
  it('pase válido con usuario → {acceso:true}; sin usuario → {acceso:false}; no consume el pase', async () => {
    const t = await crear();
    let r = await acceso(t.app, V.casos.valido_acceso.token);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ acceso: false });
    await t.alta(EMAIL);
    for (let i = 0; i < 2; i++) {
      r = await acceso(t.app, V.casos.valido_acceso.token);
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ acceso: true });
    }
    expect(r.headers['cache-control']).toContain('no-store');
    await t.app.close();
  });

  it('401 sin pase, con pase de login, vencido o con firma ajena', async () => {
    const t = await crear();
    await t.alta(EMAIL);
    expect((await request(t.app.getHttpServer()).get('/sso/acceso')).status).toBe(401);
    expect((await acceso(t.app, V.casos.valido_login.token)).status).toBe(401); // use=login no sirve para consultar
    expect((await acceso(t.app, V.casos.vencido.token)).status).toBe(401);
    expect((await acceso(t.app, V.casos.firma_ajena.token)).status).toBe(401);
    await t.app.close();
  });
});

describe('configuración', () => {
  it('sin SSO_JWKS_URL el ingreso único queda desactivado (404)', async () => {
    const t = await crear({ SSO_JWKS_URL: '' });
    expect((await login(t.app, V.casos.valido_login.token)).status).toBe(404);
    expect((await acceso(t.app, V.casos.valido_acceso.token)).status).toBe(404);
    await t.app.close();
  });

  it('rechaza un JWKS por http fuera de localhost al arrancar', async () => {
    await expect(crear({ SSO_JWKS_URL: 'http://portal.invalid/.well-known/jwks.json' })).rejects.toThrow(/https/);
  });
});
