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
