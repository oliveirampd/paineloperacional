
CREATE TYPE public.discharge_status AS ENUM ('waiting_cleaning','en_route','in_progress','paused','maintenance','completed','completed_with_issues');
CREATE TYPE public.staff_status AS ENUM ('available','assigned','coffee_break','lunch_break','dinner_break','off_duty');

CREATE TABLE public.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status public.staff_status NOT NULL DEFAULT 'available',
  status_updated_at timestamptz NOT NULL DEFAULT now(),
  current_discharge_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff TO anon, authenticated;
GRANT ALL ON public.staff TO service_role;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read staff" ON public.staff FOR SELECT USING (true);
CREATE POLICY "public write staff" ON public.staff FOR INSERT WITH CHECK (true);
CREATE POLICY "public update staff" ON public.staff FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "public delete staff" ON public.staff FOR DELETE USING (true);

CREATE TABLE public.discharges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bed_number text NOT NULL,
  unit text NOT NULL,
  status public.discharge_status NOT NULL DEFAULT 'waiting_cleaning',
  priority boolean NOT NULL DEFAULT false,
  pause_reason text,
  assigned_staff_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  status_updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.discharges TO anon, authenticated;
GRANT ALL ON public.discharges TO service_role;
ALTER TABLE public.discharges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read discharges" ON public.discharges FOR SELECT USING (true);
CREATE POLICY "public write discharges" ON public.discharges FOR INSERT WITH CHECK (true);
CREATE POLICY "public update discharges" ON public.discharges FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "public delete discharges" ON public.discharges FOR DELETE USING (true);

ALTER TABLE public.staff ADD CONSTRAINT staff_current_discharge_fk FOREIGN KEY (current_discharge_id) REFERENCES public.discharges(id) ON DELETE SET NULL;

-- Auto-update status_updated_at
CREATE OR REPLACE FUNCTION public.touch_status_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER discharges_touch_status BEFORE UPDATE ON public.discharges
  FOR EACH ROW EXECUTE FUNCTION public.touch_status_updated_at();
CREATE TRIGGER staff_touch_status BEFORE UPDATE ON public.staff
  FOR EACH ROW EXECUTE FUNCTION public.touch_status_updated_at();

-- Realtime
ALTER TABLE public.discharges REPLICA IDENTITY FULL;
ALTER TABLE public.staff REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.discharges;
ALTER PUBLICATION supabase_realtime ADD TABLE public.staff;



CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog; CREATE EXTENSION IF NOT EXISTS pg_net;

ALTER TABLE public.discharges ADD COLUMN IF NOT EXISTS last_answer_id text;


ALTER TABLE public.discharges ADD COLUMN IF NOT EXISTS external_id TEXT UNIQUE;
ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS external_id TEXT UNIQUE;
ALTER TABLE public.discharges REPLICA IDENTITY FULL;
ALTER TABLE public.staff REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.discharges; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.staff; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;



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


ALTER TABLE public.discharges ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE OR REPLACE FUNCTION public.touch_status_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Marca o momento real da conclusão, se ainda não estiver preenchido.
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at = now();
  END IF;
  -- Linhas sincronizadas do Listo trazem o timestamp real da rotina;
  -- não sobrescrever status_updated_at.
  IF NEW.external_id IS NOT NULL AND NEW.external_id LIKE 'listo:%' THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_updated_at = now();
  END IF;
  RETURN NEW;
END;
$function$;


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



REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE
  public.discharges, public.staff, public.discharge_predictions
  FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.last_completed_discharges') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
      ON TABLE public.last_completed_discharges FROM PUBLIC, anon, authenticated;
  END IF;
END $$;



create table public.panel_access_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  revision bigint not null default 0 check (revision >= 0),
  owner_email text,
  updated_at timestamptz not null default now()
);
insert into public.panel_access_settings (id) values (1);
alter table public.panel_access_settings enable row level security;
revoke all on public.panel_access_settings from public, anon, authenticated;
grant select, update on public.panel_access_settings to service_role;

create table public.panel_access_events (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  enabled boolean not null,
  revision bigint not null,
  created_at timestamptz not null default now()
);
alter table public.panel_access_events enable row level security;
revoke all on public.panel_access_events from public, anon, authenticated;
grant select on public.panel_access_events to service_role;

create schema if not exists panel_private;
revoke all on schema panel_private from public;
grant usage on schema panel_private to anon, authenticated, service_role;

-- Deliberately reveals only the availability bit, never owner configuration.
-- A private-schema definer lookup avoids exposing the configuration table.
create function panel_private.panel_is_enabled() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select enabled from public.panel_access_settings where id = 1), false) $$;
revoke all on function panel_private.panel_is_enabled() from public;
grant execute on function panel_private.panel_is_enabled() to anon, authenticated, service_role;

-- Restrictive policies remain effective even if an additional permissive read
-- policy is added later. They also apply to Realtime row authorization.
create policy panel_availability on public.staff as restrictive for select to anon, authenticated
using ((select panel_private.panel_is_enabled()));
create policy panel_availability on public.discharges as restrictive for select to anon, authenticated
using ((select panel_private.panel_is_enabled()));
create policy panel_availability on public.discharge_predictions as restrictive for select to anon, authenticated
using ((select panel_private.panel_is_enabled()));

-- Serializes in-flight operational writes with the availability switch.
create function panel_private.require_enabled_for_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare available boolean;
begin
  select enabled into available from public.panel_access_settings where id = 1 for share;
  if available is distinct from true then raise exception 'Painel temporariamente indisponível.' using errcode = '42501'; end if;
  return null;
end $$;
revoke all on function panel_private.require_enabled_for_write() from public, anon, authenticated;
create trigger panel_availability_write before insert or update or delete on public.staff
for each statement execute function panel_private.require_enabled_for_write();
create trigger panel_availability_write before insert or update or delete on public.discharges
for each statement execute function panel_private.require_enabled_for_write();
create trigger panel_availability_write before insert or update or delete on public.discharge_predictions
for each statement execute function panel_private.require_enabled_for_write();

-- Only the Worker service role can invoke this atomic operation. The actor is
-- independently checked against verified Auth data, not user-editable metadata.
create function public.set_panel_availability(p_enabled boolean, p_expected_revision bigint, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare config public.panel_access_settings; scheduler_id bigint;
begin
  select * into strict config from public.panel_access_settings where id = 1 for update;
  if not exists (select 1 from auth.users u where u.id = p_actor_id
    and u.email_confirmed_at is not null and u.is_anonymous = false
    and lower(u.email) = lower(config.owner_email)) then
    raise exception 'Acesso não autorizado.' using errcode = '42501';
  end if;
  if config.revision <> p_expected_revision then raise exception 'Estado alterado em outra sessão.' using errcode = '40001'; end if;
  if p_enabled is null then raise exception 'Estado inválido.'; end if;
  select jobid into scheduler_id from cron.job where jobname = 'listo-terminal-sync';
  if scheduler_id is null then raise exception 'Agendador indisponível.'; end if;
  perform cron.alter_job(scheduler_id, active := p_enabled);
  if config.enabled <> p_enabled then
    update public.panel_access_settings set enabled = p_enabled, revision = revision + 1, updated_at = clock_timestamp()
    where id = 1 returning * into config;
    insert into public.panel_access_events (actor_id, enabled, revision) values (p_actor_id, config.enabled, config.revision);
  end if;
  return jsonb_build_object('enabled', config.enabled, 'revision', config.revision, 'updated_at', config.updated_at);
end $$;
revoke all on function public.set_panel_availability(boolean,bigint,uuid) from public, anon, authenticated;
grant execute on function public.set_panel_availability(boolean,bigint,uuid) to service_role;


CREATE SCHEMA recovery_archive;
REVOKE ALL ON SCHEMA recovery_archive FROM PUBLIC,anon,authenticated;
CREATE TABLE recovery_archive.staff (LIKE public.staff INCLUDING ALL);
CREATE TABLE recovery_archive.discharges (LIKE public.discharges INCLUDING ALL);
ALTER TABLE recovery_archive.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_archive.discharges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA recovery_archive FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA recovery_archive TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA recovery_archive TO service_role;
alter table public.discharges add column if not exists source_available_at timestamptz, add column if not exists cleaning_started_at timestamptz;
comment on column public.discharges.source_available_at is 'Explicit Listo answer registration date/time for the current answer. Not patient discharge time or cron detection.';
comment on column public.discharges.cleaning_started_at is 'Listo startTime for the current answer, preserved across status changes. No clock-based fallback.';
