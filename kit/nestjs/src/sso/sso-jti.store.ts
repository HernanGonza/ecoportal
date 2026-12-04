// Almacén de jti en la propia base de Personal (MySQL), compartido entre procesos. Crea su tabla sola.
import type { DataSource } from 'typeorm';
import type { AlmacenJti } from './sso-verificador';

const esDuplicado = (e: unknown) => {
  const x = e as { code?: string; errno?: number; message?: string; driverError?: { code?: string; errno?: number; message?: string } };
  const texto = `${x?.code ?? ''} ${x?.driverError?.code ?? ''} ${x?.message ?? ''} ${x?.driverError?.message ?? ''}`;
  return x?.errno === 1062 || x?.driverError?.errno === 1062 || /ER_DUP_ENTRY|duplicate|unique constraint|SQLITE_CONSTRAINT/i.test(texto);
};

export class AlmacenJtiTypeorm implements AlmacenJti {
  constructor(private readonly db: DataSource) {}

  async crearTabla(): Promise<void> {
    await this.db.query('CREATE TABLE IF NOT EXISTS sso_jti_usados (jti VARCHAR(128) NOT NULL PRIMARY KEY, expira BIGINT NOT NULL)');
  }

  async marcarUsado(jti: string, expira: number, ahora: number): Promise<boolean> {
    await this.db.query('DELETE FROM sso_jti_usados WHERE expira < ?', [ahora - 120]); // los pases vencidos ya no sirven
    try {
      await this.db.query('INSERT INTO sso_jti_usados (jti, expira) VALUES (?, ?)', [jti, expira]);
      return true; // la clave primaria hace atómico el «un solo uso»
    } catch (e) {
      if (esDuplicado(e)) return false;
      throw e;
    }
  }
}
