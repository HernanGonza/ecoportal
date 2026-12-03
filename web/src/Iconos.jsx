import { Flor } from './Logo.jsx';

// Íconos de línea en el verde institucional (currentColor) para los nombres que manda el servidor.
const TRAZOS = {
  users: (<><circle cx="9" cy="8" r="3.2" /><path d="M2.8 19c.4-3.4 3-5.2 6.2-5.2s5.8 1.8 6.2 5.2" /><circle cx="17" cy="9" r="2.5" /><path d="M17.2 13.9c2.3.2 3.9 1.7 4.2 4.1" /></>),
  book: (<><path d="M4 5.5C6.8 4.6 9.6 4.8 12 6.5c2.4-1.7 5.2-1.9 8-1v13c-2.8-.9-5.6-.7-8 1-2.4-1.7-5.2-1.9-8-1z" /><path d="M12 6.5V19.5" /></>),
  soporte: (<><path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2" /><rect x="3" y="13.5" width="4" height="6" rx="1.6" /><rect x="17" y="13.5" width="4" height="6" rx="1.6" /><path d="M19 19.5c0 1.4-2 2-5 2" /></>),
  llave: (<><circle cx="8" cy="12" r="4.5" /><path d="M12.5 12H21M18 12v3.5M15 12v2.5" /></>),
  correo: (<><rect x="3" y="5.5" width="18" height="13" rx="2.2" /><path d="M3.8 7.2 12 13l8.2-5.8" /></>),
  fish: (<><path d="M3 12c3-4.5 8-5.5 12-3l3.5-2.5v11L15 15c-4 2.5-9 1.5-12-3z" /><circle cx="8.5" cy="11" r=".8" fill="currentColor" /></>),
};

// Si el servidor manda una URL se muestra como imagen; si no se conoce el nombre, se usa la flor del Lapacho.
export default function Icono({ icono }) {
  if (icono && /^(https?:\/\/|\/)/.test(icono)) return <img src={icono} alt="" className="icono" />;
  const t = TRAZOS[icono];
  if (!t) return <Flor className="icono icono-flor" aria-hidden="true" />;
  return (
    <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t}</svg>
  );
}
