import type { Discharge, Staff } from "./hospital";
import { formatClockTime } from "./hospital";
import { isBedForTerminalCounts } from "./listoCycleTiming";
import {
  completionWithTiming,
  confirmedEnd,
  instant,
  localTime,
  sameAnswer,
} from "./terminalCompletions";

export const isDismantle = (d: Discharge) => !!d.external_id?.startsWith("listo:desmont:");

export function resolveCycle(previous: Discharge, rows: readonly Discharge[], now: number) {
  if (previous.status === "completed") return previous;
  const same = rows.filter((d) => d === previous || sameAnswer(previous, d));
  const snapshot = same.find(
    (d) =>
      d.external_id?.startsWith("snapshot:last-completed:") &&
      !isDismantle(previous) &&
      confirmedEnd(d, now) != null,
  );
  const live = same.find((d) => d.id === previous.id && d.external_id === previous.external_id);
  if (snapshot) return completionWithTiming(snapshot, live ?? previous);
  if (
    !live ||
    live.status === "completed_with_issues" ||
    (live.status === "completed" && confirmedEnd(live, now) == null)
  )
    return null;
  return live;
}

export function shift(ms: number) {
  const { minutes } = localTime(ms);
  return minutes < 380 || minutes >= 1320 ? "noite" : minutes < 820 ? "manhã" : "tarde";
}

export function within(value: string | null, max: number) {
  const t = instant(value);
  return t <= max ? t : null;
}

export function duration(ms: number | null) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—";
  const m = Math.floor(ms / 60000);
  return m < 60 ? m + "m" : Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
}

export function clock(ms: number | null, reference: number) {
  if (ms == null) return "—";
  const day = localTime(ms).day;
  const prefix =
    day === localTime(reference).day ? "" : day.slice(5).split("-").reverse().join("/") + " ";
  return prefix + formatClockTime(new Date(ms).toISOString());
}

export function timings(row: Discharge, now: number) {
  const done = row.status === "completed";
  const end = confirmedEnd(row, now);
  const boundary = done ? end : now;
  const waiting = row.status === "waiting_cleaning" || row.status === "en_route";
  const terminal = !isDismantle(row);
  const start =
    terminal && !waiting && boundary != null ? within(row.cleaning_started_at, boundary) : null;
  // Match listoCycleTiming: contradictory release is discarded, execution remains valid.
  const release =
    terminal && boundary != null ? within(row.source_available_at, start ?? boundary) : null;
  const waitEnd = waiting ? now : start;
  return {
    release,
    start,
    end,
    wait: release != null && waitEnd != null ? waitEnd - release : null,
    execution: start != null && boundary != null ? boundary - start : null,
    total: release != null && boundary != null ? boundary - release : null,
  };
}

export function locationLabel(unit: string) {
  return unit
    ?.trim()
    .replace(
      /^BLOCO\s+([A-Z])\s+(\d+)\s+ANDAR\b/i,
      (_, block, floor) => "Bloco " + block.toUpperCase() + " · " + Number(floor) + "º andar",
    )
    .replace(/\s+ALA\s+/i, " · Ala ");
}

export function completionItems(rows: Discharge[], staff: Map<string, Staff>, now: number) {
  return rows.map((row) => {
    const times = timings(row, now);
    const key = row.last_answer_id ? "answer:" + row.last_answer_id : row.id + "|" + times.end;
    const name = staff.get(row.assigned_staff_id ?? "")?.name || "Não informado";
    return {
      key,
      row,
      name,
      times,
      period: shift(times.end!),
      bed: isBedForTerminalCounts(row),
      block: row.unit?.match(/BLOCO\s+([A-Z])/i)?.[1].toUpperCase() ?? "Não informado",
    };
  });
}
export type Completion = ReturnType<typeof completionItems>[number];
export const orders = {
  end: "Mais recentes",
  wait: "Maior vago sujo",
  execution: "Maior execução",
  total: "Maior tempo total",
};
export type Filters = {
  period: string;
  query: string;
  block: string;
  staff: string;
  order: keyof typeof orders;
};
export const initialFilters: Filters = {
  period: "Todos",
  query: "",
  block: "",
  staff: "",
  order: "end",
};

export function selectCompletions(items: Completion[], f: Filters) {
  const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");
  const visible = items.filter(
    (i) =>
      (f.period === "Todos" || f.period === i.period) &&
      (!f.block || i.block === f.block) &&
      (!f.staff || i.name === f.staff) &&
      normalize(i.row.bed_number).includes(normalize(f.query)),
  );
  visible.sort(
    (a, b) => (b.times[f.order] ?? -1) - (a.times[f.order] ?? -1) || b.times.end! - a.times.end!,
  );
  const beds = visible.filter((i) => i.bed);
  function mean(key: "wait" | "execution") {
    const values = beds.map((i) => i.times[key]).filter((v) => v != null);
    return {
      count: values.length,
      value: values.length
        ? Math.round(values.reduce((a, b) => a + b, 0) / values.length / 60000) * 60000
        : null,
    };
  }
  return {
    visible,
    count: beds.length,
    boxes: visible.length - beds.length,
    wait: mean("wait"),
    execution: mean("execution"),
  };
}
