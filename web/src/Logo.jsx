import flor from './assets/flor-lapacho.svg';

// Logo del sistema: flor del Lapacho (vector oficial) y nombre, igual en todos los sistemas Eco. Se escala solo
// con `--logo` (alto de la flor): nunca se deforma, recolorea ni gira.
export function Flor({ className = 'flor', ...resto }) {
  return <img src={flor} alt="" className={className} {...resto} />;
}

export default function Logo({ className = '' }) {
  return (
    <span className={`logo ${className}`.trim()} role="img" aria-label="ECOportal">
      <img src={flor} alt="" className="logo-flor" aria-hidden="true" />
      <span className="logo-nombre" aria-hidden="true">
        <span className="logo-eco">ECO</span>
        <span className="logo-sufijo">portal</span>
      </span>
    </span>
  );
}

// Carga: la flor que respira, igual en todos los sistemas Eco.
export function Cargando({ texto = 'Cargando…' }) {
  return (
    <p role="status" className="cargando">
      <Flor className="cargando-flor" />
      <span>{texto}</span>
    </p>
  );
}
