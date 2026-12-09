-- Recovery bridge for the pre-existing eofkwbbpltslfuyzcalj schema only.
-- Requires existing staff/discharges tables and status enums; preserves their rows.
-- Remove permissive public write policies (writes now go through trusted server code)
DROP POLICY IF EXISTS "public write discharges" ON public.discharges;
DROP POLICY IF EXISTS "public update discharges" ON public.discharges;
DROP POLICY IF EXISTS "public delete discharges" ON public.discharges;

DROP POLICY IF EXISTS "public write staff" ON public.staff;
DROP POLICY IF EXISTS "public update staff" ON public.staff;
DROP POLICY IF EXISTS "public delete staff" ON public.staff;

-- Revoke write privileges from the Data API roles; keep read-only access for the panel
REVOKE INSERT, UPDATE, DELETE ON public.discharges FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.staff FROM anon, authenticated;

GRANT SELECT ON public.discharges TO anon, authenticated;
GRANT SELECT ON public.staff TO anon, authenticated;
GRANT ALL ON public.discharges TO service_role;
GRANT ALL ON public.staff TO service_role;

-- Corrige trigger compartilhado por staff e discharges.
-- 'completed' pertence a discharge_status, nunca a staff_status.
-- Mantem os horarios recebidos do Listo e o comportamento das atualizacoes.
CREATE OR REPLACE FUNCTION public.touch_status_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Apenas leitos tem status 'completed' e coluna completed_at.
  IF TG_RELID = 'public.discharges'::regclass THEN
    IF NEW.status = 'completed'::public.discharge_status
       AND OLD.status IS DISTINCT FROM 'completed'::public.discharge_status
       AND NEW.completed_at IS NULL THEN
      NEW.completed_at = now();
    END IF;
  END IF;

  -- Horarios sincronizados do Listo nao podem ser sobrescritos.
  IF NEW.external_id IS NOT NULL AND NEW.external_id LIKE 'listo:%' THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_updated_at = now();
  END IF;

  RETURN NEW;
END;
$function$;


-- Previsoes operacionais de alta: somente leito/setor/probabilidade, sem dados pessoais.
-- Um novo lote substitui integralmente o anterior dentro de uma unica transacao.
CREATE TABLE IF NOT EXISTS public.discharge_predictions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bed_number text NOT NULL,
  unit text NOT NULL,
  source_sector text NOT NULL,
  probability_text text NOT NULL,
  probability_value numeric(5,2),
  predicted_time text,
  imported_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CONSTRAINT discharge_predictions_probability_range
    CHECK (probability_value IS NULL OR (probability_value >= 0 AND probability_value <= 100)),
  CONSTRAINT discharge_predictions_one_bed UNIQUE (unit, bed_number)
);

CREATE INDEX IF NOT EXISTS discharge_predictions_expires_idx
  ON public.discharge_predictions (expires_at);

ALTER TABLE public.discharge_predictions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read discharge predictions" ON public.discharge_predictions;
CREATE POLICY "public read discharge predictions" ON public.discharge_predictions
  FOR SELECT TO anon, authenticated USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.discharge_predictions FROM anon, authenticated;
GRANT SELECT ON public.discharge_predictions TO anon, authenticated;
GRANT ALL ON public.discharge_predictions TO service_role;

CREATE OR REPLACE FUNCTION public.replace_discharge_predictions(
  p_rows jsonb,
  p_expires_at timestamptz
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $body$
DECLARE
  inserted_count integer;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array'
     OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Lote de previsoes invalido';
  END IF;
  IF p_expires_at IS NULL OR p_expires_at <= now()
     OR p_expires_at > now() + interval '12 hours' THEN
    RAISE EXCEPTION 'Validade do plantao invalida';
  END IF;

  DELETE FROM public.discharge_predictions;

  INSERT INTO public.discharge_predictions
    (bed_number, unit, source_sector, probability_text,
     probability_value, predicted_time, expires_at)
  SELECT
    substr(trim(src.bed_number), 1, 60),
    substr(trim(src.unit), 1, 120),
    substr(trim(src.source_sector), 1, 120),
    substr(trim(src.probability_text), 1, 80),
    src.probability_value,
    nullif(substr(trim(src.predicted_time), 1, 40), ''),
    p_expires_at
  FROM jsonb_to_recordset(p_rows) AS src(
    bed_number text,
    unit text,
    source_sector text,
    probability_text text,
    probability_value numeric,
    predicted_time text
  );

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$body$;

REVOKE ALL ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  TO service_role;


-- Previsoes de alta persistentes ate novo CSV; somente leito, setor e tipo de alta.
-- A rotina e restrita ao service_role, e o lote e substituido em uma transacao.
ALTER TABLE public.discharge_predictions ALTER COLUMN expires_at DROP NOT NULL;
CREATE OR REPLACE FUNCTION public.replace_discharge_predictions(
  p_rows jsonb,
  p_expires_at timestamptz
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $body$
DECLARE
  inserted_count integer;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array'
     OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Lote de previsoes invalido';
  END IF;
  DELETE FROM public.discharge_predictions;

  INSERT INTO public.discharge_predictions
    (bed_number, unit, source_sector, probability_text,
     probability_value, predicted_time, expires_at)
  SELECT
    substr(trim(src.bed_number), 1, 60),
    substr(trim(src.unit), 1, 120),
    substr(trim(src.source_sector), 1, 120),
    substr(trim(src.probability_text), 1, 80),
    src.probability_value,
    nullif(substr(trim(src.predicted_time), 1, 40), ''),
    NULL::timestamptz
  FROM jsonb_to_recordset(p_rows) AS src(
    bed_number text,
    unit text,
    source_sector text,
    probability_text text,
    probability_value numeric,
    predicted_time text
  );

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$body$;

REVOKE ALL ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  TO service_role;


-- Corrige SQLSTATE 21000 no RPC: DELETE requires a WHERE clause.
-- A função anterior apagava sem filtro, bloqueado por pg_safeupdate.
-- id é a PK NOT NULL: mantém substituição integral do lote, em transação única.
CREATE OR REPLACE FUNCTION public.replace_discharge_predictions(
  p_rows jsonb,
  p_expires_at timestamptz
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $body$
DECLARE
  inserted_count integer;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array'
     OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Lote de previsoes invalido';
  END IF;
  -- Os IDs são sempre não nulos (PRIMARY KEY). O filtro evita bloquear a operação
  -- pela proteção do banco contra DELETE sem WHERE, preservando a transação atômica.
  DELETE FROM public.discharge_predictions WHERE id IS NOT NULL;

  INSERT INTO public.discharge_predictions
    (bed_number, unit, source_sector, probability_text,
     probability_value, predicted_time, expires_at)
  SELECT
    substr(trim(src.bed_number), 1, 60),
    substr(trim(src.unit), 1, 120),
    substr(trim(src.source_sector), 1, 120),
    substr(trim(src.probability_text), 1, 80),
    src.probability_value,
    nullif(substr(trim(src.predicted_time), 1, 40), ''),
    NULL::timestamptz
  FROM jsonb_to_recordset(p_rows) AS src(
    bed_number text,
    unit text,
    source_sector text,
    probability_text text,
    probability_value numeric,
    predicted_time text
  );

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$body$;

REVOKE ALL ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_discharge_predictions(jsonb, timestamptz)
  TO service_role;


-- O XLS de prioridades traz uma data/hora prevista completa.
-- Mantemos predicted_time por compatibilidade com a RPC atual e espelhamos
-- seu valor ISO 8601 em um timestamp tipado para consultas da TV.
ALTER TABLE public.discharge_predictions
  ADD COLUMN IF NOT EXISTS predicted_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_discharge_prediction_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'public'
AS $func$
BEGIN
  IF NEW.predicted_time IS NOT NULL
     AND NEW.predicted_time ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}'
     AND (NEW.predicted_time LIKE '%Z' OR NEW.predicted_time ~ '[+-]\d{2}:\d{2}$')
  THEN
    NEW.predicted_at := NEW.predicted_time::timestamptz;
  ELSE
    NEW.predicted_at := NULL;
  END IF;
  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS set_discharge_prediction_timestamp
  ON public.discharge_predictions;
CREATE TRIGGER set_discharge_prediction_timestamp
BEFORE INSERT OR UPDATE OF predicted_time
ON public.discharge_predictions
FOR EACH ROW
EXECUTE FUNCTION public.set_discharge_prediction_timestamp();

COMMENT ON COLUMN public.discharge_predictions.predicted_at
  IS 'Horário da previsão de alta trazido pelo XLS de prioridades, com timezone. Nunca é horário confirmado de saída.';


alter table public.discharges
  add column if not exists service_order text;


create table if not exists public.sync_runtime_state (
  key text primary key,
  lock_until timestamptz not null default to_timestamp(0),
  backoff_until timestamptz not null default to_timestamp(0),
  last_started_at timestamptz,
  last_finished_at timestamptz,
  last_success_at timestamptz,
  last_duration_ms integer,
  last_answers_count integer,
  last_relevant_count integer,
  last_pages integer,
  consecutive_failures integer not null default 0,
  last_error text,
  missing_external_ids jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.sync_runtime_state enable row level security;

revoke all on table public.sync_runtime_state from anon, authenticated;

insert into public.sync_runtime_state (key)
values ('listo360')
on conflict (key) do nothing;


alter table public.sync_runtime_state
  add column if not exists last_active_source jsonb not null default '[]'::jsonb;

GRANT ALL ON public.sync_runtime_state TO service_role;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discharges ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='staff' AND policyname='public read staff') THEN CREATE POLICY "public read staff" ON public.staff FOR SELECT TO anon,authenticated USING(true); END IF; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='discharges' AND policyname='public read discharges') THEN CREATE POLICY "public read discharges" ON public.discharges FOR SELECT TO anon,authenticated USING(true); END IF; END $$;