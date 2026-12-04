import { Controller, Get, NotFoundException, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-log.entity';
import { SsoService } from './sso.service';
import { paginaSinAcceso } from './sin-acceso';

const sinCache = (res: Response) =>
  res.set({ 'Cache-Control': 'no-store, no-cache, must-revalidate, private', Pragma: 'no-cache', 'Referrer-Policy': 'no-referrer' });

/** Anti-CSRF del POST: con Origin debe ser el del portal; sin Origin se rechaza Sec-Fetch-Site: cross-site. */
function origenPermitido(req: Request, origenPortal: string): boolean {
  const origin = req.get('origin');
  if (origin !== undefined) return origin === origenPortal;
  const sfs = req.get('sec-fetch-site');
  if (sfs !== undefined) return sfs.trim().toLowerCase() !== 'cross-site';
  return true;
}

@Controller('sso')
export class SsoController {
  constructor(private readonly sso: SsoService, private readonly audit: AuditService) {}

  /** El portal pregunta (de servidor a servidor, con un pase `acceso`) si esta persona tiene acceso. Nunca responde sin pase válido. */
  @Throttle({ global: { ttl: 60_000, limit: 120 } })
  @Get('acceso')
  async acceso(@Req() req: Request, @Res() res: Response) {
    if (!this.sso.habilitado) throw new NotFoundException();
    sinCache(res);
    const m = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '');
    if (!m) return res.status(401).end();
    try {
      const r = await this.sso.verificar(m[1], 'acceso');
      if (r.ok) return res.status(200).json({ acceso: true });
      if (r.motivo === 'usuario') return res.status(200).json({ acceso: false }); // pase válido, sin usuario o inactivo
    } catch { /* cae al 401 */ }
    return res.status(401).end();
  }

  /** El navegador llega por un formulario autoenviado con `token` (pase `login`). Abre la sesión y redirige al inicio. */
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @Post('login')
  async login(@Req() req: Request, @Res() res: Response) {
    if (!this.sso.habilitado) throw new NotFoundException();
    sinCache(res);
    const denegar = () => res.status(403).type('html').send(paginaSinAcceso(this.sso.portalUrl));
    if (!origenPermitido(req, this.sso.origenPortal)) return denegar();
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    try {
      const r = await this.sso.verificar(token, 'login');
      if (!r.ok) return denegar();
      await this.sso.abrirSesion(res, r.usuario);
      this.audit.log({
        userId: r.usuario.id,
        username: r.usuario.username,
        action: AuditAction.LOGIN,
        entity: 'Auth',
        details: { role: r.usuario.role, via: 'sso' },
        ipAddress: req.ip || req.headers?.['x-forwarded-for'] || 'unknown',
        userAgent: req.headers?.['user-agent'] || 'unknown',
      });
      return res.redirect(302, this.sso.inicioUrl);
    } catch {
      return denegar();
    }
  }
}
