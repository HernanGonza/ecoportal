// Emisión de pases RS256. `rol` solo para los sistemas que lo toman de Personal; `area` solo en pases de ingreso. exp = iat + 60 s. jti único.
import { SignJWT } from 'jose';
import { randomUUID } from 'node:crypto';

export const VIDA_PASE_SEG = 60;

/** Área del empleado en Personal: texto corto sin caracteres de control; vacío = no se informa. */
// eslint-disable-next-line no-control-regex
const areaLimpia = (a) => (typeof a === 'string' ? a.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120) : '');

export function crearEmisor({ claves, issuer, ahora = () => Math.floor(Date.now() / 1000), pool }) {
  return {
    /** @param {{empleado:object, aud:string, use:'acceso'|'login', rol?:string}} p */
    async emitir({ empleado, aud, use, rol }) {
      if (use !== 'acceso' && use !== 'login') throw new Error('use inválido');
      if (!aud) throw new Error('aud requerido');
      const iat = ahora();
      const jti = randomUUID();
      const token = await new SignJWT({
        email: String(empleado.email).trim().toLowerCase(),
        name: `${empleado.nombre} ${empleado.apellido}`.trim(),
        use,
        ...(rol ? { rol } : {}),
        ...(use === 'login' && areaLimpia(empleado.area) ? { area: areaLimpia(empleado.area) } : {}),
      })
        .setProtectedHeader({ alg: 'RS256', kid: claves.kid, typ: 'JWT' })
        .setIssuer(issuer)
        .setAudience(aud)
        .setSubject(String(empleado.id))
        .setIssuedAt(iat)
        .setExpirationTime(iat + VIDA_PASE_SEG)
        .setJti(jti)
        .sign(claves.privada);
      if (use === 'login' && pool) {
        // Solo auditoría (ids, nunca el pase).
        await pool.query('INSERT INTO jti_usados (jti, aud, sub) VALUES ($1,$2,$3)', [jti, aud, String(empleado.id)]);
      }
      return token;
    },
  };
}
