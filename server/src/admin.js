// Administración de tarjetas desde el front: alta de enlaces directos y edición de lo que se muestra.
// Solo personas listadas en PORTAL_ADMINS. Lo que se crea acá son "solo_enlace": no emiten pase ni consultan acceso,
// por eso se puede cargar con solo una dirección. Los sistemas con ingreso único (claves, URLs de login/acceso)
// siguen cargándose por `npm run sistemas:cargar`: una URL equivocada ahí mandaría el pase de la persona a otro sitio.
import { ErrorUso } from './usuarios.js';

const RE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ICONOS = ['users', 'book', 'soporte', 'llave', 'correo', 'sol', 'barras', 'fish',
  'peso', 'doc', 'calendario', 'mapa', 'hoja', 'engranaje', 'campana', 'escudo'];

/** "10.0.0.5:8080" → http://10.0.0.5:8080 ; "ecoclaves.ecologia.misiones.gob.ar" → https://… ; con esquema, se respeta. */
export function normalizarDireccion(valor) {
  const v = String(valor ?? '').trim();
  if (!v) throw new ErrorUso('Falta la dirección web o la IP');
  const conEsquema = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `${/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(v) ? 'http' : 'https'}://${v}`;
  let u;
  try { u = new URL(conEsquema); } catch { throw new ErrorUso('La dirección no es válida'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new ErrorUso('La dirección debe empezar con http:// o https://');
  if (u.username || u.password) throw new ErrorUso('La dirección no puede llevar usuario ni contraseña');
  if (!u.hostname) throw new ErrorUso('La dirección no es válida');
  return u.href;
}

export function idDesde(nombre) {
  return String(nombre).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/** Valida los campos editables de una tarjeta. `parcial` = solo los que vengan. */
export function validarCampos(b, { parcial = false } = {}) {
  const o = {};
  if (!parcial || b.nombre !== undefined) {
    if (typeof b.nombre !== 'string' || !b.nombre.trim()) throw new ErrorUso('Falta el nombre');
    o.nombre = b.nombre.trim().slice(0, 100);
  }
  if (b.descripcion !== undefined) {
    if (typeof b.descripcion !== 'string') throw new ErrorUso('La descripción debe ser texto');
    o.descripcion = b.descripcion.trim().slice(0, 500);
  }
  if (b.icono !== undefined) {
    if (typeof b.icono !== 'string' || (b.icono && !ICONOS.includes(b.icono))) throw new ErrorUso('Ícono desconocido');
    o.icono = b.icono;
  }
  for (const k of ['activo', 'siempre_visible']) {
    if (b[k] !== undefined) {
      if (typeof b[k] !== 'boolean') throw new ErrorUso(`${k} debe ser verdadero o falso`);
      o[k] = b[k];
    }
  }
  if (b.solo_para !== undefined) {
    if (b.solo_para === null || (Array.isArray(b.solo_para) && !b.solo_para.length)) o.solo_para = null;
    else if (Array.isArray(b.solo_para) && b.solo_para.every((c) => typeof c === 'string' && RE_CORREO.test(c.trim()))) {
      o.solo_para = [...new Set(b.solo_para.map((c) => c.trim().toLowerCase()))];
    } else throw new ErrorUso('Los correos de "visible solo para" no son válidos');
  }
  return o;
}

export function esAdmin(config, correo) {
  return config.admins.includes(String(correo ?? '').toLowerCase());
}

const vista = (s) => ({
  id: s.id, nombre: s.nombre, descripcion: s.descripcion, icono: s.icono, url: s.url_login,
  solo_enlace: s.solo_enlace, siempre_visible: s.siempre_visible, activo: s.activo, solo_para: s.solo_para ?? [],
});

export function montarAdmin(app, { pool, config, log, exigirSesion }) {
  const exigirAdmin = (req, res, next) => {
    if (!esAdmin(config, req.sesion.email)) {
      log('admin_rechazado', { empleado: req.sesion.empleado_id });
      return res.status(403).json({ error: 'sin_permiso' });
    }
    next();
  };
  const ruta = '/api/admin/sistemas';
  const errorUso = (res, e) => (e instanceof ErrorUso ? res.status(400).json({ error: 'invalido', mensaje: e.message }) : null);

  app.get(ruta, exigirSesion, exigirAdmin, async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM sso_sistemas ORDER BY solo_enlace, nombre');
    res.json({ sistemas: rows.map(vista) });
  });

  app.post(ruta, exigirSesion, exigirAdmin, async (req, res, next) => {
    try {
      const b = req.body ?? {};
      const campos = validarCampos(b);
      const url = normalizarDireccion(b.url);
      const id = idDesde(campos.nombre);
      if (!id) throw new ErrorUso('El nombre necesita letras o números');
      const r = await pool.query(
        `INSERT INTO sso_sistemas (id,nombre,descripcion,icono,url_login,url_acceso,siempre_visible,activo,solo_enlace,solo_para)
         VALUES ($1,$2,$3,$4,$5,$5,$6,$7,true,$8) ON CONFLICT (id) DO NOTHING RETURNING *`,
        [id, campos.nombre, campos.descripcion ?? '', campos.icono ?? '', url, campos.siempre_visible ?? true, campos.activo ?? true, campos.solo_para ?? null]);
      if (!r.rows[0]) throw new ErrorUso(`Ya existe un sistema con ese nombre (${id})`);
      log('admin_alta', { empleado: req.sesion.empleado_id, sistema: id });
      res.status(201).json({ sistema: vista(r.rows[0]) });
    } catch (e) { errorUso(res, e) || next(e); }
  });

  app.put(`${ruta}/:id`, exigirSesion, exigirAdmin, async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT * FROM sso_sistemas WHERE id = $1', [String(req.params.id).slice(0, 64)]);
      const actual = rows[0];
      if (!actual) return res.status(404).json({ error: 'sistema' });
      const b = req.body ?? {};
      const campos = validarCampos(b, { parcial: true });
      // Las direcciones de ingreso único no se tocan desde acá (ver arriba).
      if (b.url !== undefined) {
        if (!actual.solo_enlace) throw new ErrorUso('La dirección de un sistema con ingreso único no se cambia desde acá');
        campos.url = normalizarDireccion(b.url);
      }
      const sets = []; const vals = [actual.id];
      for (const [k, v] of Object.entries(campos)) {
        if (k === 'url') { vals.push(v); sets.push(`url_login=$${vals.length}`, `url_acceso=$${vals.length}`); }
        else { vals.push(v); sets.push(`${k}=$${vals.length}`); }
      }
      if (!sets.length) return res.json({ sistema: vista(actual) });
      const r = await pool.query(`UPDATE sso_sistemas SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, vals);
      log('admin_cambio', { empleado: req.sesion.empleado_id, sistema: actual.id });
      res.json({ sistema: vista(r.rows[0]) });
    } catch (e) { errorUso(res, e) || next(e); }
  });

  app.delete(`${ruta}/:id`, exigirSesion, exigirAdmin, async (req, res) => {
    const r = await pool.query('DELETE FROM sso_sistemas WHERE id = $1 AND solo_enlace = true RETURNING id', [String(req.params.id).slice(0, 64)]);
    if (!r.rows[0]) return res.status(404).json({ error: 'sistema', mensaje: 'No existe o tiene ingreso único (desactivalo en vez de borrarlo)' });
    log('admin_baja', { empleado: req.sesion.empleado_id, sistema: r.rows[0].id });
    res.json({ ok: true });
  });
}
