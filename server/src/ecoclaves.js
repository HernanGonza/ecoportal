// Alta de cuentas en ECOclaves (Vaultwarden) por invitación, sin correo.
// Vaultwarden con SIGNUPS_ALLOWED=false y sin SMTP deja registrar solo a los correos invitados desde /admin/invite.
// El portal invita únicamente al correo de la sesión (que sale de Personal): nadie invita a un tercero.
export function crearEcoclaves({ config, log, fetchImpl = fetch }) {
  const c = config.ecoclaves;
  if (!c) return null;
  const base = c.adminUrl.replace(/\/+$/, '');
  const plazo = () => AbortSignal.timeout(c.timeoutMs);
  let cookie = null; // sesión de admin reutilizada: Vaultwarden limita los ingresos a /admin y la cookie dura ~20 min

  async function entrarAdmin() {
    const r = await fetchImpl(`${base}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: c.adminToken }),
      redirect: 'manual',
      signal: plazo(),
    });
    const v = (r.headers.getSetCookie?.() ?? []).map((x) => x.split(';')[0]).find((x) => x.startsWith('VW_ADMIN='));
    if (!v) throw new Error('login_admin');
    cookie = v;
  }

  // Pedido al panel de admin; si la sesión venció (redirección o 401/403) se entra una vez más y se repite.
  async function admin(ruta, init = {}) {
    const hacer = () => fetchImpl(`${base}${ruta}`, {
      ...init,
      headers: { ...init.headers, Cookie: cookie },
      redirect: 'manual',
      signal: plazo(),
    });
    if (!cookie) await entrarAdmin();
    let r = await hacer();
    if ([301, 302, 303, 401, 403].includes(r.status)) {
      cookie = null;
      await entrarAdmin();
      r = await hacer();
    }
    return r;
  }

  // Vaultwarden crea el usuario al invitar. "Invitado" (_status 1) = todavía no eligió su clave maestra; 0 = ya tiene cuenta.
  // null = no se pudo saber. Solo lee: consultar no invita a nadie.
  async function tieneCuenta(correo) {
    try {
      const r = await admin(`/admin/users/by-mail/${encodeURIComponent(correo)}`);
      if (r.status === 404) return false;
      if (r.status !== 200) return null;
      return (await r.json())._status !== 1;
    } catch { return null; }
  }

  const origen = (u) => { try { return new URL(u).origin; } catch { return null; } };

  return {
    tieneCuenta,
    /** La tarjeta de ECOclaves: por su id o porque apunta a la misma dirección. */
    esSuTarjeta: (s) => !!s.solo_enlace && (s.id === 'ecoclaves' || origen(s.url_login) === origen(c.ingresoUrl)),

    /** @returns {Promise<{estado:'invitado'|'ya_existe', url:string, registro?:string}>} */
    async alta(correo) {
      const registro = c.registroUrl.replace('{correo}', encodeURIComponent(correo));
      const r = await admin('/admin/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: correo }),
      });
      if (r.status === 200) return { estado: 'invitado', url: registro };
      if (r.status === 409) {
        const tiene = await tieneCuenta(correo);
        if (tiene === false) return { estado: 'invitado', url: registro }; // invitada antes y sin terminar: sigue el registro
        // Cuenta hecha; o, si no se pudo consultar, se ofrecen los dos caminos.
        return tiene ? { estado: 'ya_existe', url: c.ingresoUrl } : { estado: 'ya_existe', url: c.ingresoUrl, registro };
      }
      log?.('ecoclaves_invitar_fallo', { http: r.status });
      throw new Error(`http_${r.status}`);
    },
  };
}
