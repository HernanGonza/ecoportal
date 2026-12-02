// Adaptador real de Personal (MySQL, solo lectura). Lee directamente `employee` y `user`, sin crear nada en esa base.
// El usuario de la base solo necesita SELECT sobre las columnas de deploy/personal-mysql.sql.
// No informa roles: sin el claim `rol`, cada sistema conserva el rol que tiene cargado.
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { verificarHash } from './postgres.js';

const COSTO_BCRYPT = 10;
let hashRelleno;
const relleno = async () => (hashRelleno ??= await bcrypt.hash('relleno-sin-significado', COSTO_BCRYPT));

const texto = (v) => (typeof v === 'string' && v ? v : 'x');
// "30.123.456", " 30123456 " y "030123456" son el mismo DNI.
const comoDni = (v) => String(v ?? '').replace(/[.\s-]/g, '').replace(/^0+/, '');

export function crearPersonalMysql(pool) {
  const consultar = async (sql, valores) => (await pool.query({ sql, timeout: 6000 }, valores))[0];

  return {
    /** Solo empleados con usuario en Personal: quien no lo tiene todavía debe registrarse. */
    async buscarPorCorreo(email) {
      const e = String(email ?? '').trim().toLowerCase();
      if (!e) return [];
      const filas = await consultar(
        `SELECT e.id AS id, LOWER(TRIM(e.email)) AS email, e.firstName AS nombre, e.lastName AS apellido, e.isActive AS activo, fa.name AS area
           FROM employee e JOIN \`user\` u ON u.employeeId = e.id
           LEFT JOIN function_area fa ON fa.id = e.functionAreaId
          WHERE LOWER(TRIM(e.email)) = ? ORDER BY e.id LIMIT 20`, [e]);
      // La comparación de MySQL ignora acentos: se exige el correo exacto.
      const mismas = filas.filter((f) => f.email === e)
        .map((f) => ({ ...f, id: String(f.id), activo: f.activo === 1 }));
      // Una ficha dada de baja no debe bloquear a la vigente con el mismo correo.
      const activas = mismas.filter((f) => f.activo);
      return activas.length ? activas : mismas;
    },

    /** Gasta un costo similar al de una verificación real (correo inexistente/duplicado/vacío). */
    async igualarTiempo(clave) {
      await bcrypt.compare(texto(clave), await relleno());
    },

    async verificarClave(empleado, clave) {
      if (typeof clave !== 'string' || !clave) return false;
      const filas = await consultar('SELECT passwordHash FROM `user` WHERE employeeId = ?', [empleado?.id]);
      if (filas.length !== 1) return false;
      return verificarHash(String(filas[0].passwordHash ?? ''), clave);
    },

    /**
     * La clave inicial de Personal es el DNI y el cambio se exige en su pantalla, que el portal no usa.
     * Se llama solo con una clave ya verificada.
     */
    async exigeCambioDeClave(empleado, clave) {
      const filas = await consultar('SELECT dni FROM employee WHERE id = ?', [empleado?.id]);
      const dni = comoDni(filas[0]?.dni);
      return dni !== '' && comoDni(clave) === dni;
    },
  };
}

/** Pool que abre todas las sesiones en modo de solo lectura. */
export function crearPoolPersonalMysql(uri) {
  // MySQL 8 exige un canal cifrado para autenticar. Su certificado es autofirmado y la base está en el mismo
  // servidor (red de Docker): se cifra sin validar el certificado.
  const pool = mysql.createPool({
    uri, connectionLimit: 5, connectTimeout: 5000, charset: 'utf8mb4', ssl: { rejectUnauthorized: false },
  });
  pool.pool.on('connection', (c) => c.query('SET SESSION TRANSACTION READ ONLY', (e) => { if (e) c.destroy(); }));
  return pool;
}
