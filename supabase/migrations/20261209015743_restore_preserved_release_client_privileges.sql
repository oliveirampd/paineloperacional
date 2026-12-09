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
