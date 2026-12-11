alter table public.discharges add column if not exists source_available_at timestamptz, add column if not exists cleaning_started_at timestamptz;
comment on column public.discharges.source_available_at is 'Explicit Listo answer registration date/time for the current answer. Not patient discharge time or cron detection.';
comment on column public.discharges.cleaning_started_at is 'Listo startTime for the current answer, preserved across status changes. No clock-based fallback.';
