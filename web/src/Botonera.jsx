import { useCallback, useEffect, useRef, useState } from 'react';
import Logo, { Cargando } from './Logo.jsx';
import BotonTema from './BotonTema.jsx';
import Icono from './Iconos.jsx';
import { mensaje } from './mensajes.js';
import misiones from './assets/misiones-gobierno.svg';

const TIMEOUT_CLIENTE = 5000; // el servidor ya corta a 3 s; esto es solo una red de seguridad

const conTimeout = (p) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), TIMEOUT_CLIENTE))]);

// Estados de tarjeta del servidor: disponible | consultando | sin_acceso (se oculta) | no_disponible (gris).
export default function Botonera({ api, sesion, enviar, onSalir, onAdministrar }) {
  const [tarjetas, setTarjetas] = useState(null); // lista en el orden del servidor
  const [pendientes, setPendientes] = useState(0);
  const [error, setError] = useState(false); // no se pudo cargar la lista
  const [creando, setCreando] = useState(false); // alta en ECOclaves en curso
  const volverHecho = useRef(false);
  const cargarRef = useRef(null);
  const ronda = useRef(0); // descarta respuestas de una ronda anterior (Actualizar)

  // Lanza una consulta por tarjeta; cada una se pinta al responder.
  const consultar = useCallback((lista, forzar) => {
    const mia = ++ronda.current;
    // Los enlaces directos no se consultan: no hay nada que actualizar y cada pedido forzado cuenta para el límite.
    // La excepción es la de ECOclaves (`consultar`): sigue siendo un enlace, pero puede no haber cuenta todavía.
    const aConsultar = lista.filter((t) => t.consultar || (!t.enlace && (forzar || t.pendiente)));
    setPendientes(aConsultar.length);
    aConsultar.forEach(async (t) => {
      let nueva;
      try {
        const r = await conTimeout(api.estado(t.id, forzar && !t.enlace));
        if (r.ok && r.data?.tarjeta) nueva = r.data.tarjeta;
        else if (r.status === 429) nueva = { ...t, pendiente: false }; // límite de pedidos: no es una falla del sistema; se conserva lo que había
      } catch { /* cae al estado de falla */ }
      if (mia !== ronda.current) return;
      if (!nueva && t.enlace) nueva = t; // sin respuesta: queda como enlace
      // Falla: las siempre_visible siguen disponibles (sin rol); el resto queda gris.
      if (!nueva) nueva = { ...t, estado: t.siempre_visible ? 'disponible' : 'no_disponible', rol: null, pendiente: false };
      setTarjetas((prev) => prev.map((x) => (x.id === t.id ? nueva : x)));
      setPendientes((n) => n - 1);
    });
  }, [api]);

  const cargar = useCallback(async () => {
    setError(false);
    const fallo = async () => {
      setError(true);
      const r = await mensaje('No pudimos cargar tus sistemas', 'Revisá tu conexión y probá de nuevo.', { boton: 'Reintentar', cancelar: 'Cerrar' });
      if (r.isConfirmed) cargarRef.current();
    };
    try {
      const r = await api.tarjetas();
      if (!r.ok || !Array.isArray(r.data?.tarjetas)) return fallo();
      setTarjetas(r.data.tarjetas);
      consultar(r.data.tarjetas, false);
    } catch {
      fallo();
    }
  }, [api, consultar]);
  cargarRef.current = cargar;

  useEffect(() => { cargar(); }, [cargar]);

  // nueva=true (clic del usuario): cada sistema se abre en su propia pestaña y la botonera queda abierta.
  // La pestaña se abre ANTES del await (si no, el navegador la toma por ventana emergente y la bloquea).
  // Nombre fijo por sistema: un segundo clic reutiliza su pestaña. Sin opener: el sistema no controla al portal.
  // `?volver` (nueva=false) no es un clic: se queda en la misma pestaña.
  const abrir = useCallback(async (id, nueva = false) => {
    const destino = nueva ? `sso-${id}` : undefined;
    let ventana = null;
    if (destino) {
      try { ventana = window.open('', destino); if (ventana) ventana.opener = null; } catch { ventana = null; }
    }
    const fallo = () => { try { ventana?.close(); } catch { /* nada */ } mensaje('No pudimos abrir el sistema', 'Probá de nuevo.'); };
    try {
      const r = await api.entrar(id);
      if (!r.ok || !r.data?.token) return fallo();
      // Si el navegador bloqueó la pestaña, se abre en la actual (como antes).
      if (ventana) enviar(r.data.url_login, r.data.token, destino);
      else enviar(r.data.url_login, r.data.token);
    } catch {
      fallo();
    }
  }, [api, enviar]);

  // Alta en ECOclaves: el servidor invita al correo de la sesión y devuelve a dónde seguir. ECOclaves pide su clave maestra aparte.
  const crearCuenta = useCallback(async () => {
    const abrirWeb = (url) => { if (/^https?:\/\//i.test(url)) window.open(url, 'sso-ecoclaves', 'noopener,noreferrer'); };
    setCreando(true);
    try {
      const r = await api.ecoclavesAlta();
      if (r.status === 429) return mensaje('Demasiados intentos', 'Esperá un momento y probá de nuevo.');
      if (!r.ok || !r.data?.url) return mensaje('No pudimos crear tu cuenta', 'Probá de nuevo en unos minutos.');
      if (r.data.estado === 'ya_existe') {
        const q = await mensaje('Ya tenés una cuenta', 'Ingresá a ECOclaves con tu correo y tu clave maestra. Si empezaste a crearla y no la terminaste, retomá el registro.', {
          icono: 'info', boton: 'Ingresar', cancelar: 'Terminar mi registro',
        });
        if (q.isConfirmed) abrirWeb(r.data.url);
        else if (q.dismiss === 'cancel' && r.data.registro) abrirWeb(r.data.registro);
        return;
      }
      const q = await mensaje('Creá tu cuenta de ECOclaves', 'Te llevamos al registro con tu correo ya cargado. Elegí una clave maestra que puedas recordar: nadie más la conoce y no se puede recuperar.', {
        icono: 'info', boton: 'Continuar', cancelar: 'Cancelar',
      });
      if (q.isConfirmed) abrirWeb(r.data.url);
    } catch {
      mensaje('No pudimos crear tu cuenta', 'Revisá tu conexión y probá de nuevo.');
    } finally {
      setCreando(false);
    }
  }, [api]);

  // El registro se hace en otra pestaña: al volver al portal se pregunta de nuevo.
  useEffect(() => {
    const sinCuenta = tarjetas?.find((t) => t.sin_cuenta);
    if (!sinCuenta) return undefined;
    const revisar = async () => {
      try {
        const r = await conTimeout(api.estado(sinCuenta.id, false));
        if (r.ok && r.data?.tarjeta) setTarjetas((prev) => prev.map((x) => (x.id === sinCuenta.id ? r.data.tarjeta : x)));
      } catch { /* se prueba la próxima vez */ }
    };
    window.addEventListener('focus', revisar);
    return () => window.removeEventListener('focus', revisar);
  }, [tarjetas, api]);

  // `sesion.volver` ya viene validado por el servidor (id activo); aun así solo se abre si está en la lista
  // y disponible. Un sistema sin acceso/no disponible no se abre (y su enlace "sin acceso" no trae ?volver: sin bucles).
  useEffect(() => {
    const volver = sesion.volver;
    if (!volver || volverHecho.current || !tarjetas) return;
    const t = tarjetas.find((x) => x.id === volver);
    if (t && t.estado === 'disponible') {
      volverHecho.current = true;
      abrir(t.id);
    }
  }, [sesion.volver, tarjetas, abrir]);

  const visibles = (tarjetas || []).filter((t) => t.estado === 'disponible' || t.estado === 'no_disponible');
  const nombre = sesion.empleado?.nombre;

  return (
    <div className="botonera-pagina">
      <header className="cabecera">
        <Logo className="logo-cabecera" />
        <div className="acciones">
          <BotonTema />
          {onAdministrar && <button type="button" className="secundario" onClick={onAdministrar}>Administrar</button>}
          <button type="button" className="secundario" onClick={() => tarjetas && consultar(tarjetas, true)} disabled={pendientes > 0}>Actualizar</button>
          <button type="button" className="secundario" onClick={onSalir}>Cerrar sesión</button>
        </div>
      </header>
    <main className="botonera">
      <div className="saludo">
        <h1>Hola, {nombre}</h1>
        <p className="sub">Estos son tus sistemas</p>
      </div>

      {!tarjetas && !error && <Cargando />}

      <ul className="grilla">
        {visibles.map((t) => {
          const gris = t.estado === 'no_disponible';
          const titulo = t.rol ? `${t.nombre} · ${t.rol}` : t.nombre;
          const contenido = (
            <>
              <Icono icono={t.icono} />
              <span className="nombre">{titulo}</span>
              <span className="desc">{t.descripcion}</span>
              {gris && <span className="nodisp">No disponible</span>}
              {t.sin_cuenta && <span className="sincuenta">Sin cuenta configurada</span>}
            </>
          );
          return (
            <li key={t.id}>
              {t.sin_cuenta ? (
                <button type="button" className="tarjeta" disabled={creando} onClick={crearCuenta}>{contenido}</button>
              ) : t.enlace ? (
                // Sin ingreso único: se abre el sistema, que pide su propia contraseña.
                <a className="tarjeta" href={t.enlace} target={`sso-${t.id}`} rel="noopener noreferrer">{contenido}</a>
              ) : (
                <button type="button" className={`tarjeta${gris ? ' gris' : ''}`} disabled={gris} onClick={() => abrir(t.id, true)}>
                  {contenido}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {pendientes > 0 && <p className="buscando" role="status">Buscando más sistemas…</p>}
    </main>
    <footer className="pie">
      <p><strong>ECOportal</strong> · Ministerio de Ecología y Recursos Naturales Renovables de Misiones</p>
      <img src={misiones} alt="Misiones, Gobierno de la Provincia" className="pie-misiones" />
    </footer>
    </div>
  );
}
