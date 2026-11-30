// Todos los mensajes pasan por acá (SweetAlert2 con la marca, igual que en los demás sistemas Eco).
// Se importan la versión sin estilos incrustados y la hoja aparte: así respeta la política de seguridad del sitio.
import Swal from 'sweetalert2/dist/sweetalert2.js';
import 'sweetalert2/dist/sweetalert2.min.css';

// contenido: texto, o un nodo armado con el DOM cuando lleva un enlace (nunca HTML como texto).
export function mensaje(titulo, contenido, { icono = 'error', boton = 'Entendido', cancelar } = {}) {
  return Swal.fire({
    icon: icono,
    title: titulo,
    ...(typeof contenido === 'string' ? { text: contenido } : { html: contenido }),
    buttonsStyling: false,
    reverseButtons: true,
    heightAuto: false,
    showCancelButton: !!cancelar,
    confirmButtonText: boton,
    cancelButtonText: cancelar,
    customClass: { popup: 'eco-swal' },
  });
}

export const cerrarMensajes = () => Swal.close();

// Párrafo con un enlace al final. Solo admite direcciones web o de correo.
export function conEnlace(texto, href, etiqueta) {
  const p = document.createElement('p');
  p.append(texto);
  if (href && /^(https?:|mailto:)/i.test(href)) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = etiqueta;
    p.append(' ', a);
  }
  return p;
}
