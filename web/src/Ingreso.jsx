import { useCallback, useState } from 'react';
import Altcha from './Altcha.jsx';
import Logo, { Flor } from './Logo.jsx';
import BotonTema from './BotonTema.jsx';
import { conEnlace, mensaje } from './mensajes.js';

const CONTACTO = 'desarrollo@ecologia.misiones.gob.ar';

export default function Ingreso({ api, config, volver, onIngreso }) {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [altcha, setAltcha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ronda, setRonda] = useState(0); // la solución ALTCHA es de un solo uso: tras cada envío se remonta el widget
  const alAltcha = useCallback((p) => setAltcha(p), []);

  // Un mensaje por cada motivo de rechazo. `info` trae los datos que manda el servidor.
  function avisar(motivo, info = {}) {
    if (motivo === 'no_encontrado') {
      return mensaje('No encontramos tu correo', conEnlace('Revisá que esté bien escrito.', info.registroUrl || config?.registroUrl, 'Registrate acá'));
    }
    if (motivo === 'duplicado') {
      return mensaje('Tu correo figura más de una vez', conEnlace('Contactate con el equipo de desarrollo:', `mailto:${CONTACTO}`, CONTACTO));
    }
    if (motivo === 'credenciales') return mensaje('Revisá los datos', 'Correo o contraseña incorrectos.');
    if (motivo === 'cambiar_clave') {
      return mensaje('Cambiá tu contraseña', conEnlace('Todavía es la inicial. Cambiala en el sistema de Personal y volvé a ingresar.', info.cambioUrl || config?.recuperoUrl, 'Ir a Personal'), { icono: 'warning' });
    }
    if (motivo === 'captcha') return mensaje('Falta un paso', 'Completá la verificación de seguridad.', { icono: 'warning' });
    if (motivo === 'limite') {
      const espera = info.espera ? `${Math.ceil(info.espera / 60)} min` : 'unos minutos';
      return mensaje('Demasiados intentos', `Probá de nuevo en ${espera}.`, { icono: 'warning' });
    }
    return mensaje('No pudimos conectar', 'Probá de nuevo.');
  }

  async function enviar(e) {
    e.preventDefault();
    if (!email.trim()) return avisar('no_encontrado');
    if (!altcha) return avisar('captcha');
    setEnviando(true);
    try {
      const r = await api.ingreso(email.trim().toLowerCase(), clave, altcha, volver);
      if (r.ok) return await onIngreso(r.data);
      const cod = r.data?.error;
      let motivo = 'red';
      if (r.status === 400) motivo = cod === 'correo_vacio' ? 'no_encontrado' : 'captcha';
      else if (r.status === 404) motivo = 'no_encontrado';
      else if (r.status === 409) motivo = 'duplicado';
      else if (r.status === 401) motivo = 'credenciales';
      else if (r.status === 429) motivo = 'limite';
      else if (cod === 'cambiar_clave') motivo = 'cambiar_clave';
      avisar(motivo, { registroUrl: r.data?.registroUrl, cambioUrl: r.data?.cambioUrl, espera: r.retryAfter || r.data?.reintentarSeg });
      setAltcha('');
      setRonda((n) => n + 1);
    } catch {
      avisar('red');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="ingreso">
      <section className="panel-verde">
        <div className="patron" aria-hidden="true" />
        <Flor className="panel-flor" />
        <div>
          <p className="panel-etiqueta">Ecología Misiones · ECOportal</p>
          <h1>Todos los sistemas del <span>Ministerio</span>, con un solo ingreso.</h1>
          <p className="panel-bajada">Un único usuario para los sistemas internos.</p>
        </div>
      </section>
      <section className="panel-form">
        <BotonTema className="tema-ingreso" />
        <form onSubmit={enviar} noValidate>
          <Logo className="logo-ingreso" />
          <h2>Ingresar</h2>
          <p className="sub">Con tu cuenta del Ministerio.</p>

          <label htmlFor="email">Correo electrónico</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />

          <label htmlFor="clave">Contraseña</label>
          <input id="clave" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />

          <Altcha key={ronda} onChange={alAltcha} />

          <button type="submit" className="primario" disabled={enviando}>Ingresar</button>
          {config?.recuperoUrl && (
            <p className="enlace"><a href={config.recuperoUrl}>Olvidé mi contraseña</a></p>
          )}
        </form>
      </section>
    </main>
  );
}
