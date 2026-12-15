import { useEffect, useRef, useState } from 'react';
import BotonTema from './BotonTema.jsx';

// Acciones de la cabecera. En pantalla ancha van en fila; en el celular se juntan en un menú hamburguesa
// (el botón de tema queda afuera). Los botones están siempre en el DOM: solo cambia cómo se muestran.
export default function MenuCabecera({ children }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (caja.current && !caja.current.contains(e.target)) setAbierto(false); };
    const tecla = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);

  return (
    <div className="acciones" ref={caja}>
      <BotonTema />
      <button type="button" className="hamburguesa" aria-label="Menú" aria-expanded={abierto} aria-controls="menu-acciones"
        onClick={() => setAbierto((a) => !a)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {abierto ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      <div id="menu-acciones" className={'menu-acciones' + (abierto ? ' abierto' : '')} onClick={() => setAbierto(false)}>
        {children}
      </div>
    </div>
  );
}
