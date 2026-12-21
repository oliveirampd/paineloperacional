import type { Discharge } from "./hospital";
import {
  isExcludedUnit,
  isTerminalUtiBoxUnit,
  isTerminalBoxLocation,
  operationalBedKey,
} from "./operationalScope";

const localClock = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function localTime(ms: number) {
  const parts = Object.fromEntries(
    localClock.formatToParts(ms).map(({ type, value }) => [type, value]),
  );
  return {
    day: [parts.year, parts.month, parts.day].join("-"),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// Supabase returns timestamptz. Reject unzoned values and impossible dates that
// Date.parse would silently normalize (e.g. February 30).
export function instant(value: string | null) {
  if (
    !value ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/.test(
      value,
    )
  )
    return NaN;
  const date = value.slice(0, 10);
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(date).toISOString().startsWith(date) ? ms : NaN;
}

/** Same provenance checks for the open cycle, even outside the daytime window. */
export function confirmedEnd(row: Discharge, now: number): number | null {
  const end = instant(row.completed_at);
  if (row.status !== "completed" || !Number.isFinite(end) || end > now) return null;
  if (row.external_id?.startsWith("snapshot:last-completed:")) return end;
  // Live rows can copy startTime/date into completed_at. status_updated_at
  // corroborates the sync's end marker, it never substitutes for endTime.
  return /^listo:(answer|box):/.test(row.external_id ?? "") &&
    String(row.last_answer_id ?? "").trim() &&
    instant(row.cleaning_started_at) < end &&
    instant(row.source_available_at) !== end &&
    instant(row.status_updated_at) === end
    ? end
    : null;
}

export function sameAnswer(a: Discharge, b: Discharge) {
  return (
    !!String(a.last_answer_id ?? "").trim() &&
    String(a.last_answer_id) === String(b.last_answer_id) &&
    operationalBedKey(a.unit, a.bed_number) === operationalBedKey(b.unit, b.bed_number)
  );
}

/** The sync stores startTime (or endTime when absent) in status_updated_at
 * ONLY on the reserved snapshot. Mirror lastDischarge.server for this format.
 * Availability lives on the operational answer, never on an unrelated cycle. */
export function completionWithTiming(row: Discharge, answer?: Discharge): Discharge {
  if (!row.external_id?.startsWith("snapshot:last-completed:")) return row;
  const source =
    answer && sameAnswer(row, answer) && answer.external_id?.startsWith("listo:answer:")
      ? answer
      : undefined;
  const start =
    instant(row.status_updated_at) < instant(row.completed_at) ? row.status_updated_at : null;
  return {
    ...row,
    cleaning_started_at: row.cleaning_started_at ?? start ?? source?.cleaning_started_at ?? null,
    source_available_at: row.source_available_at ?? source?.source_available_at ?? null,
    assigned_staff_id: row.assigned_staff_id ?? source?.assigned_staff_id ?? null,
  };
}

/** Only for Finalizados recentes. Other consumers still need the full paginated read. */
export function daytimeCompletions(rows: readonly Discharge[], now: number): Discharge[] {
  if (!Number.isFinite(now) || now <= 0) return [];
  const today = localTime(now).day;
  const events = new Map<string, { row: Discharge; end: number; snapshot: boolean }>();
  const answers = new Map<string, Discharge>();
  const identified = new Set<string>();
  for (const row of rows) {
    if (row.status !== "completed") continue;
    const id = row.external_id ?? "";
    const snapshot = id.startsWith("snapshot:last-completed:");
    const box = id.startsWith("listo:box:");
    if (!snapshot && !box && !id.startsWith("listo:answer:")) continue;
    const unit = row.unit ?? "";
    if (
      box
        ? !isTerminalUtiBoxUnit(unit) || !isTerminalBoxLocation(row.bed_number)
        : isExcludedUnit(unit) || !/^leito\b/i.test(row.bed_number)
    )
      continue;

    const answer = String(row.last_answer_id ?? "").trim();
    // A matching snapshot can prove the end even if the raw answer lacks
    // a start. Its Listo availability is still useful for total elapsed time.
    if (!snapshot && !box && answer) answers.set(answer, row);
    const end = confirmedEnd(row, now);
    if (end == null) continue;
    const local = localTime(end);
    // Morning [06:20,13:40) and afternoon [13:40,22:00) form one continuous window.
    if (local.day !== today || local.minutes < 6 * 60 + 20 || local.minutes >= 22 * 60) continue;

    // An older snapshot can lack an ID. Match it to an identified copy only
    // at the same location and instant, never to another cycle at that bed.
    const locationTime = operationalBedKey(unit, row.bed_number) + "|" + end;
    if (answer) {
      identified.add(locationTime);
      events.delete(locationTime);
    } else if (identified.has(locationTime)) continue;
    const key = answer ? "answer:" + answer : locationTime;
    const previous = events.get(key);
    if (
      !previous ||
      (snapshot && !previous.snapshot) ||
      (snapshot === previous.snapshot && end > previous.end)
    ) {
      events.set(key, { row, end, snapshot });
    }
  }
  return Array.from(events.values())
    .sort((a, b) => b.end - a.end)
    .map(({ row, end }) => {
      const answer = answers.get(String(row.last_answer_id));
      return completionWithTiming(
        row,
        answer && instant(answer.completed_at) === end ? answer : undefined,
      );
    });
}
