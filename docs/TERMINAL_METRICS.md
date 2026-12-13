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

## Compact Terminal (2026-12-13)

The rejected design commit `c20ebf2673af0297df2d5bae3370f65e1031a512`
was already reverted by `9cb0132d17ddbc4a8e23b962890b13e9e2143464`.
This change starts from that restored tree. The original CSS, typography,
card grid, gaps and paddings remain untouched. The operation summary,
completion strip, shift footer and color legend no longer consume space.
KPI trends are removed; five informational indicators remain.

“Média de vago sujo” follows the operational definition recorded in the
previous change: availability in Listo to cleaning start, for current bed
cycles whose cleaning start is within the current Brasília shift. Excludes
boxes, dismantles, excluded units and last-completion snapshots; only valid
source timestamp pairs contribute. Zero wait is valid; absent data displays
an em dash. The mean is rounded once to the nearest minute. Replaced cycles
are not available in the current row; this is not a complete historical series.
No extra query, subscription or change in collection cadence is introduced.

Finalizados lists the latest available conclusion per operational location
within the shift, preserving existing deduplication and newest-first order.
The button counts this list, not a historical count of all procedures.
The consultation uses already-loaded data and pauses the bed scroll while open.

Waiting cards show the source availability as Saída, without location or the
repeated waiting label. Removed start labels remain available in details and
staff. Overdue cleaning retains its normal green card; only its progress bar
uses red. Existing oldest-case marker remains for non-overdue cards.

### Selective card restoration

The operator requested the exact previous Terminal bed cards and original gray
secondary timings. Restored card presentation from `9cb0132d`, including the
original location, status, Registro/Início labels and overdue color. The compact
header, five KPIs, Finalizados dialog, paused strip, Listo detail timestamps and
all backend behavior remain from the newer version. Staff retains the negotiated
word Estourado while gray timings return to the original typography. The earlier
cleanup/polish notes above describe historical iterations, not current card styling.
