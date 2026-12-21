import { expect, test } from "bun:test";
import { daytimeCompletions } from "../src/lib/terminalCompletions.ts";
import {
  clock,
  completionItems,
  duration,
  initialFilters,
  resolveCycle,
  selectCompletions,
  shift,
  timings,
} from "../src/lib/terminalDetails.ts";

const at = (s) => "2026-11-05T" + s + ":00-03:00";
const now = Date.parse(at("18:00"));
const row = (id = "1", changes = {}) => ({
  id,
  last_answer_id: id,
  assigned_staff_id: id,
  external_id: "listo:answer:" + id,
  unit: "BLOCO D 10 ANDAR",
  bed_number: "Leito 1061",
  status: "completed",
  source_available_at: at("10:02"),
  cleaning_started_at: at("10:20"),
  completed_at: at("10:56"),
  status_updated_at: at("10:56"),
  ...changes,
});
const snapshot = (id, changes = {}) =>
  row(id, {
    external_id: "snapshot:last-completed:" + id,
    source_available_at: null,
    cleaning_started_at: null,
    status_updated_at: at("10:20"),
    ...changes,
  });
test("snapshot uses only the matching answer, independent of row order", () => {
  const a = row(),
    b = snapshot("1"),
    next = row("2", { source_available_at: at("08:45") });
  for (const rows of [
    [a, b],
    [b, a],
  ]) {
    const [x] = daytimeCompletions(rows, now);
    expect(x.source_available_at).toBe(a.source_available_at);
    expect(x.cleaning_started_at).toBe(a.cleaning_started_at);
    expect(duration(timings(x, now).total)).toBe("54m");
  }
  const items = daytimeCompletions([b, next], now);
  expect(items).toHaveLength(2);
  expect(items[0].source_available_at).toBeNull();
  expect(
    daytimeCompletions([b, row("1", { unit: "BLOCO E 10 ANDAR" })], now)[0].source_available_at,
  ).toBeNull();
  expect(
    daytimeCompletions([snapshot("1", { status_updated_at: at("10:56") })], now)[0]
      .cleaning_started_at,
  ).toBeNull();
});
test("elapsed intervals, invalid and cross-day source dates", () => {
  const valid = timings(row(), now);
  expect([valid.wait, valid.execution, valid.total].map(duration)).toEqual(["18m", "36m", "54m"]);
  const metrics = (changes) =>
    timings(
      snapshot("1", {
        source_available_at: at("10:02"),
        cleaning_started_at: at("10:20"),
        ...changes,
      }),
      now,
    );
  for (const start of ["invalid", null, at("10:58"), at("18:01")]) {
    const x = metrics({ cleaning_started_at: start });
    expect([x.wait, x.execution, x.total]).toEqual([null, null, valid.total]);
  }
  for (const release of [at("10:21"), null, at("21:00"), "2026-11-01"]) {
    const x = metrics({ source_available_at: release });
    expect([x.wait, x.execution, x.total]).toEqual([null, valid.execution, null]);
  }
  const prior = metrics({ source_available_at: "2026-11-04T23:59:00-03:00" });
  expect(clock(prior.release, now)).toBe("04/11 23:59");
  expect(duration(prior.total)).toBe("10h 57m");
  expect(duration(null)).toBe("—");
  expect(shift(Date.parse(at("06:20")))).toBe("manhã");
  expect(shift(Date.parse(at("13:40")))).toBe("tarde");
  expect(shift(Date.parse(at("22:00")))).toBe("noite");
});
test("filter intersection, valid denominators, boxes and nulls last for each ordering", () => {
  const rows = [
    snapshot("4"),
    row("1"),
    row("2", {
      unit: "BLOCO C 7 ANDAR",
      bed_number: "Leito 720",
      source_available_at: at("09:40"),
      completed_at: at("13:40"),
      status_updated_at: at("13:40"),
    }),
    row("3", { bed_number: "Box 60", external_id: "listo:box:60" }),
  ];
  const items = completionItems(rows, new Map([["2", { name: "Equipe B" }]]), now);
  const select = (changes) => selectCompletions(items, { ...initialFilters, ...changes });
  const summary = select({});
  expect([summary.count, summary.boxes, summary.wait.count, summary.execution.count]).toEqual([
    3, 1, 2, 2,
  ]);
  expect(duration(summary.wait.value)).toBe("29m");
  expect(duration(summary.execution.value)).toBe("1h 58m");
  expect(select({ period: "tarde", query: "LEITO72", staff: "Equipe B", block: "C" }).count).toBe(
    1,
  );
  expect(select({ period: "manhã", block: "C" }).count).toBe(0);
  expect(select({ query: "60" }).execution.value).toBeNull();
  for (const order of ["end", "total", "wait", "execution"]) {
    const v = select({ order }).visible;
    expect(v[0].row.id).toBe("2");
    if (order !== "end") expect(v.at(-1).row.id).toBe("4");
  }
  expect(items.map((i) => i.row.id)).toEqual(["4", "1", "2", "3"]);
});
test("a reused row or different answer never replaces the open cycle", () => {
  const waiting = row("1", {
    status: "waiting_cleaning",
    completed_at: null,
    cleaning_started_at: null,
  });
  const cleaning = row("1", { status: "in_progress", completed_at: null });
  expect(timings(waiting, now).wait).toBe(now - Date.parse(at("10:02")));
  expect(duration(timings(cleaning, now).wait)).toBe("18m");
  expect(resolveCycle(waiting, [cleaning], now)).toBe(cleaning);
  expect(resolveCycle(waiting, [row("1", { last_answer_id: "2" })], now)).toBeNull();
  expect(resolveCycle(cleaning, [snapshot("2")], now)).toBeNull();
  expect(resolveCycle(cleaning, [row("1", { completed_at: at("19:00") })], now)).toBeNull();
  const final = resolveCycle(cleaning, [snapshot("1")], now);
  expect(final.source_available_at).toBe(cleaning.source_available_at);
  expect(duration(timings(final, now + 3600000).total)).toBe("54m");
  expect(resolveCycle(final, [row("2")], now)).toBe(final);
  const dismantle = { ...cleaning, external_id: "listo:desmont:1" };
  expect(timings(dismantle, now).total).toBeNull();
  expect(resolveCycle(dismantle, [snapshot("1")], now)).toBeNull();
});

test("a confirmed snapshot can use availability without pretending a start exists", () => {
  const source = row("1", { cleaning_started_at: null });
  const summary = snapshot("1", { status_updated_at: source.completed_at });
  const [item] = daytimeCompletions([source, summary], now);
  const values = timings(item, now);
  expect(duration(values.total)).toBe("54m");
  expect(values.execution).toBeNull();
  expect(values.wait).toBeNull();
});
