import { expect, test } from "bun:test";
import { daytimeCompletions } from "../src/lib/terminalCompletions.ts";

const day = "2026-11-05";
const at = (clock, date = day) => date + "T" + clock + "-03:00";
const row = (answer, end, extra = {}) => ({
  id: "row-" + answer,
  external_id: "snapshot:last-completed:unit|1114",
  last_answer_id: answer,
  unit: "BLOCO D 11 ANDAR",
  bed_number: "Leito 1114",
  status: "completed",
  completed_at: end,
  status_updated_at: at("15:00"),
  created_at: at("14:00"),
  ...extra,
});
const ids = (rows, now = at("21:59:59")) =>
  daytimeCompletions(rows, Date.parse(now)).map((r) => r.last_answer_id);

test("BRT calendar day, inclusive start, shift transition and exclusive end", () => {
  const events = [
    row("early", at("06:19:59")),
    row("morning", at("06:20")),
    row("afternoon", at("13:40")),
    row("evening", "2026-11-06T00:59:59Z"),
    row("night", "2026-11-06T01:00:00Z"),
  ];
  expect(ids(events, at("06:19:59"))).toEqual([]);
  expect(ids(events, at("13:39:59"))).toEqual(["morning"]);
  expect(ids(events, at("13:40"))).toEqual(["afternoon", "morning"]);
  expect(ids(events, at("22:00"))).toEqual(["evening", "afternoon", "morning"]);
  expect(ids(events, at("23:59:59"))).toEqual(["evening", "afternoon", "morning"]);
  expect(ids(events, at("00:00", "2026-11-06"))).toEqual([]);
});

test("actual completion, never creation, release, start or resync", () => {
  const yesterday = at("16:00", "2026-11-04");
  const today = row("overnight", at("06:48"), {
    created_at: yesterday,
    source_available_at: yesterday,
    cleaning_started_at: yesterday,
  });
  expect(ids([today, row("old", yesterday), row("older", at("11:11", "2026-11-01"))])).toEqual([
    "overnight",
  ]);
  expect(ids([])).toEqual([]);
  for (const bad of [
    null,
    "",
    "not-a-date",
    day,
    at("06:19"),
    at("11:00", "2026-11-06"),
    at("17:00"),
  ]) {
    expect(ids([row("bad", bad)], at("16:00"))).toEqual([]);
  }
  expect(ids([row("bad", "2026-02-30T15:00:00Z")], at("17:00", "2026-03-02"))).toEqual([]);
});

test("same source answer deduplicated, different cycles at the same bed retained", () => {
  const morning = row("1", at("09:10"));
  const afternoon = row("2", at("15:10"));
  const live = {
    ...afternoon,
    id: "live",
    external_id: "listo:answer:bed:unit|1114",
    cleaning_started_at: at("14:00"),
    status_updated_at: afternoon.completed_at,
  };
  expect(ids([morning, live, afternoon, { ...morning, id: "copy" }])).toEqual(["2", "1"]);
  expect(ids([row(null, at("08:00")), row(null, at("08:00")), row(null, at("10:00"))])).toEqual([
    null,
    null,
  ]);
  expect(ids([row("1", at("11:00", "2026-11-04")), morning])).toEqual(["1"]);
  expect(ids([morning, live])).toEqual(["2", "1"]);
  const legacy = { ...morning, last_answer_id: null };
  expect(ids([morning, legacy])).toEqual(["1"]);
  expect(ids([legacy, morning])).toEqual(["1"]);
});

test("only eligible completed terminals, including boxes with a distinct end", () => {
  const box = row("box", at("11:30"), {
    external_id: "listo:box:bed:3e|box-69",
    bed_number: "Box 69",
    unit: "BLOCO E 3 ANDAR",
    status_updated_at: at("11:30"),
    cleaning_started_at: at("10:10"),
  });
  expect(ids([box])).toEqual(["box"]);
  for (const extra of [
    { unit: "BLOCO D 11 ANDAR" },
    { cleaning_started_at: null },
    { cleaning_started_at: box.completed_at },
    { source_available_at: box.completed_at },
    { status_updated_at: at("10:10") },
    { last_answer_id: null },
  ]) {
    expect(ids([{ ...box, ...extra }])).toEqual([]);
  }
  for (const extra of [
    { unit: "BLOCO C 3 ANDAR" },
    { external_id: "listo:desmont:1" },
    { external_id: null },
    { status: "paused" },
    { status: "completed_with_issues" },
    { status: "in_progress" },
  ]) {
    expect(ids([row("other", at("12:10"), extra)])).toEqual([]);
  }
});
