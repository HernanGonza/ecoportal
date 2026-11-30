// Modo claro/oscuro, igual que en la Wiki: sigue al sistema hasta que la persona elige.
const CLAVE = 'ecoportal-tema';
const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function elegido() {
  try {
    const v = localStorage.getItem(CLAVE);
    return v === 'claro' || v === 'oscuro' ? v : null;
  } catch {
    return null;
  }
}

export const esOscuro = () => document.documentElement.classList.contains('dark');

function aplicar(tema) {
  document.documentElement.classList.toggle('dark', tema ? tema === 'oscuro' : Boolean(mq?.matches));
}

export function alternarTema() {
  const nuevo = esOscuro() ? 'claro' : 'oscuro';
  try {
    localStorage.setItem(CLAVE, nuevo);
  } catch {
    /* modo privado: vale hasta recargar */
  }
  aplicar(nuevo);
}

// Se aplica al importar, antes de montar React, para que no haya destello.
aplicar(elegido());
mq?.addEventListener('change', () => {
  if (!elegido()) aplicar(null);
});
