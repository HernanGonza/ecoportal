-- Rol que recibe quien no tiene fila en Personal. NULL = el sistema no recibe rol en el pase.
ALTER TABLE sso_sistemas ADD COLUMN IF NOT EXISTS rol_base text;
