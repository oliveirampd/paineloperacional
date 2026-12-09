-- Everything, including synthetic Auth users and cron changes, rolls back.
begin;
do $$
declare actor uuid := gen_random_uuid(); revision_before bigint;
begin
  insert into auth.users (id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous)
  values (actor,'authenticated','authenticated','panel-fixture@example.invalid',now(),now(),now(),false);
  update public.panel_access_settings set owner_email='panel-fixture@example.invalid' where id=1;
  select revision into revision_before from public.panel_access_settings where id=1;
  perform public.set_panel_availability(false,revision_before,actor);
  if panel_private.panel_is_enabled() then raise exception 'disable failed'; end if;
  if exists(select 1 from cron.job where jobname='listo-terminal-sync' and active) then raise exception 'cron not paused'; end if;
  begin
    perform public.set_panel_availability(true,revision_before,actor);
    raise exception 'stale revision accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.set_panel_availability(true,revision_before+1,gen_random_uuid());
    raise exception 'unknown actor accepted';
  exception when insufficient_privilege then null; end;
  begin
    update public.staff set name=name where false;
    raise exception 'write allowed while off';
  exception when insufficient_privilege then null; end;
  perform set_config('panel_test.actor',actor::text,true);
end $$;
set local role anon;
do $$
begin
  if exists(select 1 from public.staff) or exists(select 1 from public.discharges)
    or exists(select 1 from public.discharge_predictions) then raise exception 'data leak while off'; end if;
  if has_table_privilege('anon','public.panel_access_settings','SELECT')
    or has_table_privilege('anon','public.panel_access_settings','UPDATE')
    or has_function_privilege('anon','public.set_panel_availability(boolean,bigint,uuid)','EXECUTE')
    then raise exception 'public administration access'; end if;
end $$;
reset role;
set local role authenticated;
do $$
begin
  if exists(select 1 from public.staff) or exists(select 1 from public.discharges)
    or exists(select 1 from public.discharge_predictions) then raise exception 'signed-in data leak while off'; end if;
  if has_function_privilege('authenticated','public.set_panel_availability(boolean,bigint,uuid)','EXECUTE')
    then raise exception 'non-owner can toggle directly'; end if;
end $$;
reset role;
do $$
begin
  perform public.set_panel_availability(true,(select revision from public.panel_access_settings where id=1),current_setting('panel_test.actor')::uuid);
  if not panel_private.panel_is_enabled() then raise exception 'enable failed'; end if;
  if not exists(select 1 from cron.job where jobname='listo-terminal-sync' and active) then raise exception 'cron not resumed'; end if;
  if (select count(*) from public.panel_access_events where actor_id=current_setting('panel_test.actor')::uuid) <> 2 then raise exception 'audit missing'; end if;
end $$;
rollback;
