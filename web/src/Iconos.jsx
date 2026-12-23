import { Flor } from './Logo.jsx';

// Íconos de línea en el verde institucional (currentColor) para los nombres que manda el servidor.
const TRAZOS = {
  users: (<><circle cx="9" cy="8" r="3.2" /><path d="M2.8 19c.4-3.4 3-5.2 6.2-5.2s5.8 1.8 6.2 5.2" /><circle cx="17" cy="9" r="2.5" /><path d="M17.2 13.9c2.3.2 3.9 1.7 4.2 4.1" /></>),
  book: (<><path d="M4 5.5C6.8 4.6 9.6 4.8 12 6.5c2.4-1.7 5.2-1.9 8-1v13c-2.8-.9-5.6-.7-8 1-2.4-1.7-5.2-1.9-8-1z" /><path d="M12 6.5V19.5" /></>),
  soporte: (<><path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2" /><rect x="3" y="13.5" width="4" height="6" rx="1.6" /><rect x="17" y="13.5" width="4" height="6" rx="1.6" /><path d="M19 19.5c0 1.4-2 2-5 2" /></>),
  llave: (<><circle cx="8" cy="12" r="4.5" /><path d="M12.5 12H21M18 12v3.5M15 12v2.5" /></>),
  correo: (<><rect x="3" y="5.5" width="18" height="13" rx="2.2" /><path d="M3.8 7.2 12 13l8.2-5.8" /></>),
  sol: (<><path d="M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" /><path d="M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7" /></>),
  barras: (<><path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M4 20h14" /></>),
  peso: (<><circle cx="12" cy="12" r="9" /><path d="M14.8 9.2a2.6 2.6 0 0 0 -2.3 -1.2h-1.4a2.2 2.2 0 0 0 0 4.4h1.8a2.2 2.2 0 0 1 0 4.4h-1.4a2.6 2.6 0 0 1 -2.3 -1.2" /><path d="M12 6v2m0 8v2" /></>),
  doc: (<><path d="M14 3v4a1 1 0 0 0 1 1h4" /><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z" /><path d="M9 13h6M9 17h6M9 9h1" /></>),
  calendario: (<><path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z" /><path d="M16 3v4M8 3v4M4 11h16" /></>),
  mapa: (<><path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" /><path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z" /></>),
  hoja: (<><path d="M5 21c.5 -4.5 2.5 -8 7 -10" /><path d="M9 18c6.218 0 10.5 -3.288 11 -12v-2h-4.014c-9 0 -11.986 4 -12 9c0 1 0 3 2 5h3z" /></>),
  engranaje: (<><path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" /><circle cx="12" cy="12" r="3" /></>),
  campana: (<><path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6" /><path d="M9 17v1a3 3 0 0 0 6 0v-1" /></>),
  escudo: (<path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />),
  fish: (<><path d="M3 12c3-4.5 8-5.5 12-3l3.5-2.5v11L15 15c-4 2.5-9 1.5-12-3z" /><circle cx="8.5" cy="11" r=".8" fill="currentColor" /></>),
};

// Si el servidor manda una URL se muestra como imagen; si no se conoce el nombre, se usa la flor del Lapacho.
export default function Icono({ icono }) {
  if (icono && /^(https?:\/\/|\/)/.test(icono)) return <img src={icono} alt="" className="icono" />;
  const t = TRAZOS[icono] ?? TRAZOS[{ sun: 'sol', 'chart-bar': 'barras' }[icono]];
  if (!t) return <Flor className="icono icono-flor" aria-hidden="true" />;
  return (
    <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t}</svg>
  );
}
