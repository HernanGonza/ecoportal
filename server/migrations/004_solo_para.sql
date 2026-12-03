-- Tarjetas visibles solo para algunas personas (correos en minúscula). NULL = las ve todo el mundo.
ALTER TABLE sso_sistemas ADD COLUMN IF NOT EXISTS solo_para text[];
