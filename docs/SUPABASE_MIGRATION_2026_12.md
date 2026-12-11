# Supabase migration — 11 December 2026

Destination: `oxrgzkweynrefgafnsln` (Triângulo Mecânico organization, São Paulo,
free plan). Previous production: `rbrtkkeqytvnsoypylwv` (Losango). Keep the previous
project and records intact for recovery. Hosting remains Cloudflare Workers.

## Preserved data

The operational tables contain 103 staff and 822 discharges. The private recovery
archive contains 221 staff and 734 discharges. Four availability audit events are
preserved. All five tables were compared with ordered PostgreSQL JSON checksums:
source and destination match. Predictions were empty at export. Ownership remains
assigned privately to the original Losango administrator.

`supabase/bootstrap/restore_preserved_panel.sql` records the schema used to create
the empty destination. It is a **fresh-project bootstrap only**, not a migration
to run on existing production. It excludes obsolete destructive cleanup migrations
and scheduling. No credentials or operational records are stored in that file.

Import staff with null current_discharge_id, then discharges, then restore staff
references. Copy archive and audit records separately. Restore availability only
after operational inserts. Do not copy stale locks or retry backoff to the new
project. Auth users/sessions require separate configuration; database table
migration alone does not make the administrator login ready.

## Consumption changes

- Completion snapshots compare numeric instants, so the same timestamp represented
  with `Z` and `+00:00` no longer causes repeated writes and Realtime broadcasts.
- Terminal/Control read active records and completions from the past 36 hours.
  This covers the current BRT shift, recent completions and dismantling checks;
  older bed history remains available through the existing on-demand endpoint.
- Healthy Realtime subscriptions retain immediate changes. Full repair reads remain
  every minute while visible, including disconnected-channel recovery.
- Initial loading waits for subscription, with a three-second fallback, avoiding
  the usual duplicate initial read. Each subscription instance has a unique name
  to allow safe cleanup/remount (visibility and React Strict Mode).
- Background pages stop subscriptions and repair reads; predictions stop polling.
  Returning to the page establishes a fresh subscription and read.

These changes reduce avoidable traffic; they do not guarantee that an arbitrary
number of continuously running displays will fit the free plan. Measure actual
organization egress and Realtime usage after deployment. A shared Cloudflare
snapshot is a possible further reduction if measured consumption requires it.

## Cutover checklist

1. Obtain the destination backend API key securely from its dashboard; configure
   only the Worker secret `SUPABASE_SERVICE_ROLE_KEY` (never VITE or Git).
2. Set Auth Site URL and allowed redirect to the Worker `/admin` route. Ensure
   email delivery permits the retained owner's address: default Supabase SMTP
   restricts delivery to organization team members, or configure custom SMTP.
3. Match Worker `SYNC_CRON_SECRET` to the destination Vault
   `terminal_sync_cron_secret`. Keep Listo credentials and the import key inherited.
4. Deploy the matching public URL/key build and backend bindings together. Do not
   merge these destination settings into main before backend keys are ready.
5. Run one authorized sync; verify status, current records and a second sync's
   snapshot write count (unchanged completions must report zero updates).
6. Enable only the destination `listo-terminal-sync` cron and pause the old job.
   Respect the current availability setting: a disabled panel keeps collection off.
7. Test owner login, disable/re-enable, data blocking, and cron pause/resume. Test
   mobile and TV/desktop layouts. Keep the old project for recovery.

The destination cron is prepared **inactive** until cutover. A quota-blocked
Supabase project must not be used as a live SQL proxy to bypass its restrictions.

## Preparation validation

TypeScript and production build passed; public assets passed the secret/source-map
check. Regression tests passed for timestamp equality, visibility/reconciliation,
verified ownership and bounded public/operator writes (isolated Bun processes to
avoid cross-file module mock contamination). Browser fixtures passed Terminal and
Diária at 18 viewports from 320 to 3840 px, 19 interaction/layout scenarios, and the
availability screen/administration responsive and animation checks. Development
HMR WebSocket warnings are fixture-only; no application errors remain. Database
privilege and availability switch tests passed transactionally and rolled back;
no synthetic users/events were retained. Live cutover and real owner authentication
remain pending dashboard configuration and the destination backend key.

## Live cutover

Worker version `42502260-5bc2-44fa-abbd-2c6d861d4e9a` was deployed on 11 December
2026. Backend and cron secrets were configured only as Worker secret bindings;
Listo credentials and the import key were inherited. The public status endpoint
returned 200 and preserved enabled=true/revision=4. The first authorized sync
returned 200/ok, read 5,352 Listo answers over 11 pages, and completed in 11.4s.
The live Terminal displayed current operational records. The destination cron was
enabled in accordance with the availability setting; the Losango cron was paused.

Auth Site URL and allowed redirect were configured for the Worker `/admin` route.
At the user's explicit authorization, an invitation was sent to the retained
Losango account as Developer (the minimum role offered on this free organization).
The owner must accept that invitation to permit default-SMTP login emails. This
membership acceptance and real owner sign-in still require the user's action;
do not claim those authentication checks completed until verified.
