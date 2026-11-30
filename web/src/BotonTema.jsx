import { useState } from 'react';
import { alternarTema, esOscuro } from './tema.js';

export default function BotonTema({ className = '' }) {
  const [oscuro, setOscuro] = useState(esOscuro);
  const texto = oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return (
    <button
      type="button"
      className={`boton-tema ${className}`.trim()}
      aria-label={texto}
      title={texto}
      onClick={() => {
        alternarTema();
        setOscuro(esOscuro());
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {oscuro ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </>
        ) : (
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        )}
      </svg>
    </button>
  );
}
