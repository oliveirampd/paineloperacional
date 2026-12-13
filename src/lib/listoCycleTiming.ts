/** Listo wall-clock dates have no zone unless explicitly suffixed; use Brasília. */
function sourceTime(raw: string | null | undefined, nowMs: number, rejectMidnight: boolean): string | null {
  const value = raw?.trim().replace(" ", "T");
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  if (rejectMidnight && /T00:00(?::00(?:\.0+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(value)) return null;
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + "-03:00";
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) && ms <= nowMs + 60_000 ? new Date(ms).toISOString() : null;
}

/** Preserve only source timestamps from this answer/cycle, never cron detection time. */
export function listoCycleTiming(input: {
  answerId: string; availableRaw: string | null; startedRaw: string | null; nowMs: number;
  previous?: { last_answer_id: string | null; source_available_at: string | null; cleaning_started_at: string | null };
}) {
  const sameCycle = input.previous?.last_answer_id === input.answerId;
  let available = sourceTime(input.availableRaw, input.nowMs, true) ??
    (sameCycle ? input.previous?.source_available_at ?? null : null);
  const started = sourceTime(input.startedRaw, input.nowMs, false) ??
    (sameCycle ? input.previous?.cleaning_started_at ?? null : null);
  // Contradictory source dates cannot produce a negative/fabricated waiting time.
  if (available && started && Date.parse(available) > Date.parse(started)) available = null;
  return { source_available_at: available, cleaning_started_at: started };
}

export function minutesUntilCleaning(available: string | null | undefined, started: string | null | undefined): number | null {
  if (!available || !started) return null;
  const ms = Date.parse(started) - Date.parse(available);
  return Number.isFinite(ms) && ms >= 0 ? Math.floor(ms / 60_000) : null;
}

export function isBedForTerminalCounts(row: { bed_number: string; external_id: string | null }): boolean {
  return /^leito(?:\s|$)/i.test(row.bed_number.trim()) && !(row.external_id ?? "").startsWith("listo:box:");
}

/** Mean wait from Listo availability to cleaning start, for current bed cycles started this shift. */
export function averageDirtyVacancyMinutes(rows: readonly {
  external_id: string | null;
  bed_number: string;
  source_available_at: string | null;
  cleaning_started_at: string | null;
}[], shiftStart: number, now: number): number | null {
  let sum = 0;
  let count = 0;
  for (const row of rows) {
    if (!row.external_id?.startsWith("listo:answer:") || !isBedForTerminalCounts(row)) continue;
    const a = row.source_available_at, b = row.cleaning_started_at;
    if (!a || !b || !a.includes("T") || !b.includes("T")) continue;
    const start = Date.parse(a), end = Date.parse(b);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || end < shiftStart || end > now) continue;
    sum += end - start;
    count++;
  }
  return count ? Math.round(sum / count / 60000) : null;
}
