const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** Página «sin acceso»: sin detalles del motivo (nunca se le dice al cliente por qué falló). */
export function paginaSinAcceso(portalUrl: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin acceso</title>
<style>body{font-family:system-ui,sans-serif;background:#f5f3ef;color:#1c2a22;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:2rem 2.5rem;border-radius:1.25rem;max-width:28rem;box-shadow:0 2px 12px #0001}a{color:#3e6c51;font-weight:600}</style></head>
<body><main><h1>Sin acceso</h1><p>No pudimos habilitar tu ingreso a este sistema.</p><p><a href="${esc(portalUrl)}">Volver al portal del Ministerio</a></p></main></body></html>`;
}
