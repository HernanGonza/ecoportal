// SIMULACRO para pruebas: copia de dist/auth/auth-cookie.js de Personal. No copiar a rrhhmini.
export const AUTH_COOKIE_NAME = 'token';
export const AUTH_COOKIE_MAX_AGE = 8 * 60 * 60 * 1000;
export function authCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return { httpOnly: true, secure: true, sameSite: (isProd ? 'lax' : 'none') as 'lax' | 'none', path: '/' };
}
