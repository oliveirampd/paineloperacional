# Terminal bed counters and Listo timing

“Em Limpeza” and “Altas Paradas” count bed records only. Operational box cards
remain visible. Waiting-by-block totals, queue history/alerts and cleaning-time
averages use the same bed-only scope. Staff assignment, concluded totals and source
synchronization retain their existing scopes. Queue history uses a new local key
to avoid comparing bed-only figures with old figures that included boxes.

The bed detail shows “Disponível no Listo”, “Início da limpeza” and “Tempo até
iniciar”. `source_available_at` stores an explicit Listo answer `date` timestamp;
`cleaning_started_at` stores its explicit `startTime`. Both timestamps belong to
`last_answer_id` and reset for a new answer/cycle. Status transitions preserve them.
Wait is the non-negative difference between these timestamps, including overnight
cycles. These are Listo registration times, not the patient's discharge time.

Date-only values, synthetic midnight availability, future dates and contradictory
availability after start do not establish a waiting interval. Missing source time
is shown as missing; neither `created_at`, cron time nor a status-change time is
substituted. While waiting, the detail says “Aguardando início”. The selected row
refreshes from current data while its modal remains open.

The technical divergence banner has been removed from the operational screen.
Backend integrity monitoring and the compact header status continue to function.
