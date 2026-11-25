-- Read-only catalog assertions. Run after the migration in a disposable database.
DO $$
DECLARE
  client_role text;
  rel text;
  privilege text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOREACH rel IN ARRAY ARRAY['public.discharges','public.staff','public.discharge_predictions'] LOOP
      IF NOT has_table_privilege(client_role, rel, 'SELECT') THEN
        RAISE EXCEPTION 'Missing read grant: % / %', client_role, rel;
      END IF;
      FOREACH privilege IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES','INSERT','UPDATE','DELETE'] LOOP
        IF has_table_privilege(client_role, rel, privilege) THEN
          RAISE EXCEPTION 'Unexpected grant: % / % / %', client_role, rel, privilege;
        END IF;
      END LOOP;
      IF NOT has_table_privilege('service_role', rel, 'UPDATE') THEN
        RAISE EXCEPTION 'Server update grant missing: %', rel;
      END IF;
    END LOOP;
    IF to_regclass('public.last_completed_discharges') IS NOT NULL THEN
      FOREACH privilege IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES','INSERT','UPDATE','DELETE'] LOOP
        IF has_table_privilege(client_role, 'public.last_completed_discharges', privilege) THEN
          RAISE EXCEPTION 'Unexpected history grant: % / %', client_role, privilege;
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END $$;
