// Adaptador real de Personal (PostgreSQL, solo lectura). Lee únicamente las vistas de deploy/PLAN_MIERCOLES.md:
//   portal.empleados (id, email, nombre, apellido, activo boolean, clave_hash)
//   portal.sistema_roles (empleado_id, sistema, rol)
// Si las columnas reales difieren, se ajustan las vistas, no este código.
import pg from 'pg';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';

let hashRelleno;
const relleno = async () => (hashRelleno ??= await argon2.hash('relleno-sin-significado'));

/** Admite argon2 y bcrypt. Cualquier otro formato se rechaza. */
export async function verificarHash(hash, clave) {
  try {
    if (/^\$argon2(id|i|d)\$/.test(hash)) return await argon2.verify(hash, clave);
    if (/^\$2[aby]\$/.test(hash)) return await bcrypt.compare(clave, hash);
  } catch { /* hash mal formado */ }
  return false;
}

export function crearPersonalPostgres(pool) {
  return {
    async buscarPorCorreo(email) {
      const e = String(email ?? '').trim().toLowerCase();
      if (!e) return [];
      const { rows } = await pool.query(
        `SELECT id::text AS id, lower(trim(email)) AS email, nombre, apellido, activo IS TRUE AS activo
           FROM portal.empleados WHERE lower(trim(email)) = $1 ORDER BY id LIMIT 20`, [e]);
      return rows;
    },

    /** Gasta un costo similar al de una verificación real (correo inexistente/duplicado/vacío). */
    async igualarTiempo(clave) {
      await argon2.verify(await relleno(), typeof clave === 'string' && clave ? clave : 'x').catch(() => false);
    },

    async verificarClave(empleado, clave) {
      if (typeof clave !== 'string' || !clave) return false;
      const { rows } = await pool.query(
        'SELECT clave_hash FROM portal.empleados WHERE id::text = $1', [empleado?.id]);
      if (rows.length !== 1) return false;
      return verificarHash(String(rows[0].clave_hash ?? ''), clave);
    },

    /** Rol cargado para ese sistema, o null si no tiene. */
    async rol(empleado, sistema) {
      const { rows } = await pool.query(
        'SELECT rol FROM portal.sistema_roles WHERE empleado_id::text = $1 AND sistema = $2', [empleado.id, sistema]);
      return rows.length === 1 ? rows[0].rol : null;
    },
  };
}

/** Pool que abre todas las sesiones en modo de solo lectura. */
export function crearPoolPersonal(connectionString) {
  const pool = new pg.Pool({
    connectionString, max: 5, connectionTimeoutMillis: 5000, query_timeout: 6000,
    statement_timeout: 5000, options: '-c default_transaction_read_only=on',
  });
  pool.on('error', () => {});
  return pool;
}
