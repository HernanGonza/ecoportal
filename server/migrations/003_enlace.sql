-- Sistemas sin ingreso único (ECOclaves): la tarjeta es un enlace; no se consulta acceso ni se emite pase.
ALTER TABLE sso_sistemas ADD COLUMN IF NOT EXISTS solo_enlace boolean NOT NULL DEFAULT false;
