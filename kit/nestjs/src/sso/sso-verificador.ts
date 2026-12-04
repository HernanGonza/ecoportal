// Verificación del pase del ECOportal (contrato: docs/sso/CONTRATO.md, secciones 1, 2 y 2b).
// Sin dependencias de Nest: solo `jose`. Los motivos de rechazo son para el código llamador y los registros; nunca se envían al cliente.
import { compactVerify, createRemoteJWKSet, decodeProtectedHeader, type CompactVerifyGetKey } from 'jose';

const TOLERANCIA_S = 60;
const VIDA_MAX_S = 60 + TOLERANCIA_S; // 60 s de vida + 60 s de tolerancia de reloj
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export type UsoPase = 'acceso' | 'login';
export type MotivoSso = 'formato' | 'alg' | 'firma' | 'iss' | 'aud' | 'exp' | 'use' | 'jti';

export interface Claims { email: string; name?: string; sub?: string; jti?: string; [k: string]: unknown }
export type ResultadoPase = { ok: true; claims: Claims } | { ok: false; motivo: MotivoSso };

/** Almacén de jti usados. Debe ser atómico y compartido entre procesos: de dos pedidos simultáneos con el mismo jti, solo uno recibe true. */
export interface AlmacenJti {
  marcarUsado(jti: string, expira: number, ahora: number): Promise<boolean>;
}

export interface OpcionesVerificador {
  issuer: string;
  audience: string;
  jwksUrl?: string;
  jwks?: CompactVerifyGetKey; // resolvedor de claves (pruebas)
  jtiStore: AlmacenJti;
  ahora?: () => number; // epoch en segundos
  cooldownJwks?: number;
}

/** El JWKS solo por https (salvo localhost): una URL http permitiría suplantar las claves del portal. */
export function validarJwksUrl(jwksUrl: string): URL {
  let u: URL;
  try { u = new URL(jwksUrl); } catch { throw new Error('SSO_JWKS_URL no es una URL válida'); }
  if (u.protocol === 'https:' || (u.protocol === 'http:' && HOSTS_LOCALES.has(u.hostname))) return u;
  throw new Error('SSO_JWKS_URL debe ser https:// (http solo en localhost)');
}

export function crearVerificador(op: OpcionesVerificador) {
  if (!op.issuer || !op.audience) throw new Error('sso: faltan issuer/audience');
  if (!op.jwks && !op.jwksUrl) throw new Error('sso: falta jwksUrl');
  const ahora = op.ahora ?? (() => Math.floor(Date.now() / 1000));
  const resolver = op.jwks ?? createRemoteJWKSet(validarJwksUrl(op.jwksUrl!), {
    cacheMaxAge: 60 * 60 * 1000, cooldownDuration: op.cooldownJwks ?? 30_000, timeoutDuration: 5000,
  });
  const fallo = (motivo: MotivoSso): ResultadoPase => ({ ok: false, motivo });

  return async function verificar(token: unknown, uso: UsoPase): Promise<ResultadoPase> {
    // 1. formato y algoritmo: solo RS256
    if (typeof token !== 'string' || token.length > 8192 || token.split('.').length !== 3) return fallo('formato');
    let header;
    try { header = decodeProtectedHeader(token); } catch { return fallo('formato'); }
    if (header.alg !== 'RS256') return fallo('alg');

    // 2. firma contra el JWKS del portal
    let payload: Record<string, unknown>;
    try {
      const r = await compactVerify(token, resolver, { algorithms: ['RS256'] });
      payload = JSON.parse(new TextDecoder().decode(r.payload));
    } catch (e) {
      return fallo(e instanceof SyntaxError ? 'formato' : 'firma');
    }
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return fallo('formato');

    // 3 a 6. emisor, destinatario, vigencia y uso
    if (payload.iss !== op.issuer) return fallo('iss');
    if (payload.aud !== op.audience) return fallo('aud'); // string exacto, no se acepta arreglo
    const t = ahora();
    const { exp, iat } = payload as { exp?: unknown; iat?: unknown };
    if (typeof exp !== 'number' || !Number.isFinite(exp) || t > exp + TOLERANCIA_S) return fallo('exp');
    if (typeof iat !== 'number' || !Number.isFinite(iat) || iat > t + TOLERANCIA_S) return fallo('exp');
    if (exp - iat > VIDA_MAX_S) return fallo('exp');
    if (payload.use !== uso) return fallo('use');
    if (typeof payload.email !== 'string' || !payload.email.trim()) return fallo('formato');

    // 7. un solo uso (solo login)
    if (uso === 'login') {
      if (typeof payload.jti !== 'string' || !payload.jti || payload.jti.length > 128) return fallo('jti');
      if (!(await op.jtiStore.marcarUsado(payload.jti, exp, t))) return fallo('jti');
    }

    return { ok: true, claims: { ...payload, email: payload.email.trim().toLowerCase() } as Claims };
  };
}
