import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service';
import { AUTH_COOKIE_MAX_AGE, AUTH_COOKIE_NAME, authCookieOptions } from '../auth/auth-cookie';
import { User } from '../auth/user.entity';
import { AlmacenJtiTypeorm } from './sso-jti.store';
import { crearVerificador, type Claims, type MotivoSso, type UsoPase } from './sso-verificador';

export type ResultadoSso = { ok: true; usuario: User; claims: Claims } | { ok: false; motivo: MotivoSso | 'usuario' };

@Injectable()
export class SsoService implements OnModuleInit {
  private readonly log = new Logger('SSO');
  /** Con SSO_JWKS_URL vacío el ingreso único queda desactivado y las rutas responden 404. */
  readonly habilitado: boolean;
  readonly inicioUrl: string;
  readonly portalUrl: string;
  readonly origenPortal: string;
  private readonly store: AlmacenJtiTypeorm;
  private readonly verificador?: ReturnType<typeof crearVerificador>;

  constructor(
    config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
    db: DataSource,
    private readonly authService: AuthService,
  ) {
    this.store = new AlmacenJtiTypeorm(db);
    this.habilitado = !!config.get<string>('SSO_JWKS_URL');
    this.inicioUrl = config.get<string>('SSO_INICIO_URL') || '/';
    this.portalUrl = config.get<string>('SSO_PORTAL_URL') || '';
    this.origenPortal = this.portalUrl ? new URL(this.portalUrl).origin : '';
    if (!this.habilitado) { this.log.warn('Ingreso único desactivado (falta SSO_JWKS_URL)'); return; }
    const issuer = config.getOrThrow<string>('SSO_ISSUER');
    const audience = config.getOrThrow<string>('SSO_AUDIENCE');
    if (!this.portalUrl) throw new Error('Falta SSO_PORTAL_URL');
    this.verificador = crearVerificador({ issuer, audience, jwksUrl: config.getOrThrow<string>('SSO_JWKS_URL'), jtiStore: this.store });
  }

  async onModuleInit() {
    if (this.habilitado) await this.store.crearTabla();
  }

  /** Pase válido (pasos 1 a 7 del contrato) y paso 8: la misma búsqueda por correo para acceso y login. */
  async verificar(token: unknown, uso: UsoPase): Promise<ResultadoSso> {
    const r = await this.verificador!(token, uso);
    if (!r.ok) return r;
    const usuario = await this.buscarUsuarioPorCorreo(r.claims.email);
    return usuario ? { ok: true, usuario, claims: r.claims } : { ok: false, motivo: 'usuario' };
  }

  /**
   * Una persona con usuario, empleado activo y ese correo (sin distinguir mayúsculas ni espacios).
   * Si el correo figura más de una vez (o en más de un empleado con usuario) no hay acceso: nunca se adivina a quién corresponde.
   */
  async buscarUsuarioPorCorreo(email: string): Promise<User | null> {
    const filas = await this.users.createQueryBuilder('u')
      .innerJoinAndSelect('u.employee', 'e')
      .where('LOWER(TRIM(e.email)) = :email', { email: email.trim().toLowerCase() })
      .getMany();
    if (filas.length !== 1) return null;
    return filas[0].employee?.isActive ? filas[0] : null;
  }

  /** Abre la sesión igual que POST /auth/login: mismo JWT (lo firma AuthService.login) y misma cookie. */
  async abrirSesion(res: Response, usuario: User): Promise<void> {
    const r = await this.authService.login(usuario);
    if (!r) throw new Error('login sin resultado');
    res.cookie(AUTH_COOKIE_NAME, r.access_token, { ...authCookieOptions(), maxAge: AUTH_COOKIE_MAX_AGE });
  }
}
