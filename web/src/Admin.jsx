import { useCallback, useEffect, useState } from 'react';
import Logo, { Cargando } from './Logo.jsx';
import MenuCabecera from './MenuCabecera.jsx';
import Icono from './Iconos.jsx';
import { mensaje } from './mensajes.js';

const ICONOS = [
  ['', 'Flor del Lapacho'], ['users', 'Personas'], ['book', 'Libro'], ['soporte', 'Soporte'], ['llave', 'Llave'],
  ['correo', 'Correo'], ['sol', 'Sol'], ['barras', 'Barras'], ['fish', 'Pez'],
  ['peso', 'Pesos'], ['doc', 'Documento'], ['calendario', 'Calendario'], ['mapa', 'Mapa'], ['hoja', 'Hoja'],
  ['engranaje', 'Engranaje'], ['campana', 'Campana'], ['escudo', 'Escudo'],
];
const VACIO = { url: '', nombre: '', descripcion: '', icono: '', solo_para: '' };

// Si no se escribe nombre, sale del sitio: "ecowiki.ecologia.misiones.gob.ar" → "Ecowiki".
function nombreDesde(direccion) {
  const host = direccion.trim().replace(/^[a-z]+:\/\//i, '').split(/[/:?#]/)[0];
  const parte = /^\d+(\.\d+){3}$/.test(host) ? host : host.split('.')[0];
  return parte ? parte[0].toUpperCase() + parte.slice(1) : '';
}

export default function Admin({ api, onVolver, onSalir }) {
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState(null); // sistema que se está editando
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    const r = await api.adminLista().catch(() => null);
    if (r?.ok) setLista(r.data.sistemas);
    else { setLista([]); mensaje('No pudimos cargar los sistemas', 'Revisá tu conexión y probá de nuevo.'); }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const campo = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const correos = () => form.solo_para.split(/[\s,;]+/).filter(Boolean);

  function editar(s) {
    setEditando(s);
    setError('');
    setForm({ url: s.url, nombre: s.nombre, descripcion: s.descripcion, icono: s.icono, solo_para: s.solo_para.join(', ') });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }
  function cancelar() { setEditando(null); setForm(VACIO); setError(''); }

  async function guardar(e) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const datos = {
        nombre: form.nombre.trim() || nombreDesde(form.url), descripcion: form.descripcion, icono: form.icono,
        solo_para: correos(),
      };
      let r;
      if (editando) r = await api.adminCambio(editando.id, editando.solo_enlace ? { ...datos, url: form.url } : datos);
      else r = await api.adminAlta({ ...datos, url: form.url });
      if (!r.ok) { setError(r.data?.mensaje || 'No se pudo guardar. Probá de nuevo.'); return; }
      cancelar();
      await cargar();
    } catch { setError('No se pudo guardar. Revisá tu conexión.'); } finally { setEnviando(false); }
  }

  async function alternar(s) {
    const r = await api.adminCambio(s.id, { activo: !s.activo }).catch(() => null);
    if (!r?.ok) return mensaje('No se pudo cambiar', 'Probá de nuevo.');
    cargar();
  }

  async function borrar(s) {
    const c = await mensaje(`¿Quitar ${s.nombre}?`, 'Deja de aparecer en el portal para todas las personas.', { icono: 'warning', boton: 'Quitar', cancelar: 'Cancelar' });
    if (!c.isConfirmed) return;
    const r = await api.adminBaja(s.id).catch(() => null);
    if (!r?.ok) return mensaje('No se pudo quitar', r?.data?.mensaje || 'Probá de nuevo.');
    if (editando?.id === s.id) cancelar();
    cargar();
  }

  const ingresoUnico = editando && !editando.solo_enlace;

  return (
    <div className="botonera-pagina">
      <header className="cabecera">
        <Logo className="logo-cabecera" />
        <MenuCabecera>
          <button type="button" className="secundario" onClick={onVolver}>Volver a mis sistemas</button>
          <button type="button" className="secundario" onClick={onSalir}>Cerrar sesión</button>
        </MenuCabecera>
      </header>
      <main className="botonera admin">
        <div className="saludo">
          <h1>Administrar sistemas</h1>
          <p className="sub">Agregá un sistema con solo su dirección web o su IP. Aparece como tarjeta para todas las personas, o solo para quienes elijas.</p>
        </div>

        <form className="admin-form" onSubmit={guardar} aria-label={editando ? 'Editar sistema' : 'Agregar sistema'}>
          <h2>{editando ? `Editar ${editando.nombre}` : 'Agregar un sistema'}</h2>
          <label htmlFor="ad-url">Dirección web o IP</label>
          <input id="ad-url" value={form.url} onChange={campo('url')} disabled={ingresoUnico} required={!editando}
            placeholder="ecowiki.ecologia.misiones.gob.ar  ·  10.0.0.50:8080" autoComplete="off" autoCapitalize="none" spellCheck="false" />
          {ingresoUnico && <p className="ayuda">Este sistema tiene ingreso único: su dirección no se cambia desde acá.</p>}
          <label htmlFor="ad-nombre">Nombre <span className="opcional">(si lo dejás vacío, sale de la dirección)</span></label>
          <input id="ad-nombre" value={form.nombre} onChange={campo('nombre')} maxLength={100} autoComplete="off" />
          <span className="admin-etiqueta" id="ad-icono">Ícono</span>
          <div className="admin-iconos" role="radiogroup" aria-labelledby="ad-icono">
            {ICONOS.map(([v, n]) => (
              <button key={v || 'flor'} type="button" role="radio" aria-checked={form.icono === v} title={n}
                className={form.icono === v ? 'elegido' : ''} onClick={() => setForm((f) => ({ ...f, icono: v }))}>
                <Icono icono={v} />
                <span>{n}</span>
              </button>
            ))}
          </div>
          <label htmlFor="ad-desc">Descripción <span className="opcional">(opcional)</span></label>
          <input id="ad-desc" value={form.descripcion} onChange={campo('descripcion')} maxLength={500} autoComplete="off" />
          <label htmlFor="ad-solo">Visible solo para <span className="opcional">(correos separados por coma; vacío = todas las personas)</span></label>
          <input id="ad-solo" value={form.solo_para} onChange={campo('solo_para')} autoComplete="off" autoCapitalize="none" spellCheck="false" />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="admin-botones">
            <button type="submit" className="primario" disabled={enviando}>{editando ? 'Guardar cambios' : 'Agregar'}</button>
            {editando && <button type="button" className="secundario" onClick={cancelar}>Cancelar</button>}
          </div>
        </form>

        <h2 className="admin-titulo">Sistemas cargados</h2>
        {!lista && <Cargando />}
        <ul className="admin-lista">
          {(lista || []).map((s) => (
            <li key={s.id} className={s.activo ? '' : 'inactivo'}>
              <Icono icono={s.icono} />
              <div className="admin-datos">
                <strong>{s.nombre}</strong>
                <span className="admin-url">{s.solo_enlace ? s.url : 'Ingreso único'}</span>
                {s.solo_para.length > 0 && <span className="admin-url">Solo para: {s.solo_para.join(', ')}</span>}
              </div>
              <label className="admin-activo">
                <input type="checkbox" checked={s.activo} onChange={() => alternar(s)} aria-label={`${s.nombre} visible`} /> Visible
              </label>
              <button type="button" className="secundario" onClick={() => editar(s)}>Editar</button>
              {s.solo_enlace && <button type="button" className="secundario peligro" onClick={() => borrar(s)}>Quitar</button>}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
