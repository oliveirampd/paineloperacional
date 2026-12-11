import { afterEach, expect, mock, test } from "bun:test";

let effects = [], visible = true, reads = [], channels = [], removed = [], timers = new Map(), nextTimer = 1;
let now = Date.parse("2026-12-11T15:00:00Z");
const realNow = Date.now;
const originalWindow = globalThis.window, originalDocument = globalThis.document;
Date.now = () => now;
globalThis.document = { visibilityState: "visible" };
globalThis.window = {
  setTimeout(fn, ms) { const id = nextTimer++; timers.set(id, {fn, ms}); return id; },
  clearTimeout(id) { timers.delete(id); },
  setInterval(fn, ms) { const id = nextTimer++; timers.set(id, {fn, ms}); return id; },
  clearInterval(id) { timers.delete(id); }, addEventListener() {}, removeEventListener() {},
};
mock.module("react", () => ({ useEffect(fn) { effects.push(fn); }, useState(value) { return [value, () => {}]; } }));
mock.module("@/hooks/usePageVisible", () => ({ usePageVisible: () => visible }));
mock.module("@/integrations/supabase/client", () => ({ supabase: {
  from(table) {
    const query = { table };
    const chain = {
      select(fields) { query.fields = fields; return chain; },
      or(filter) { query.filter = filter; return chain; },
      in(field, values) { query.active = values; return chain; },
      order() { return chain; },
      range: async () => { reads.push(query); return { data: [], error: null }; },
    };
    return chain;
  },
  channel(name) {
    const channel = { name, on() { return channel; }, subscribe(fn) { channel.status = fn; channels.push(channel); return channel; } };
    return channel;
  },
  removeChannel(channel) { removed.push(channel); return Promise.resolve(); },
} }));
const { useHospitalData } = await import("../src/hooks/useHospitalData.ts");
const { useActiveDischarges } = await import("../src/hooks/useActiveDischarges.ts");
const settle = async () => { for (let i=0;i<12;i++) await Promise.resolve(); };
const tick = () => [...timers.values()].filter(t => t.ms===60_000).forEach(t => t.fn());
afterEach(() => {
  effects=[]; reads=[]; channels=[]; removed=[]; timers.clear(); visible=true;
});

test("one load after subscription, five-minute repair, immediate events unchanged", async () => {
  useHospitalData(); const cleanup = effects.pop()();
  expect(reads.length).toBe(0);
  channels[0].status("SUBSCRIBED"); await settle();
  expect(reads.length).toBe(2);
  expect(reads[0].filter).toBe("status.neq.completed,completed_at.is.null,completed_at.gte.2026-12-10T03:00:00.000Z");
  expect([...timers.values()].some(t => t.ms===3000)).toBe(false);
  now += 60_000; tick(); await settle(); expect(reads.length).toBe(2);
  now += 4*60_000; tick(); await settle(); expect(reads.length).toBe(4);
  channels[0].status("CHANNEL_ERROR"); now+=60_000; tick(); await settle(); expect(reads.length).toBe(6);
  cleanup(); expect(removed.length).toBe(1); expect(timers.size).toBe(0);
});

test("background pages create no subscriptions or queries; pending hidden reads are skipped", async () => {
  visible=false; useHospitalData(); expect(effects.pop()()).toBeUndefined();
  useActiveDischarges(); expect(effects.pop()()).toBeUndefined();
  expect(channels.length).toBe(0); expect(reads.length).toBe(0);
  visible=true; useActiveDischarges(); const cleanup=effects.pop()();
  document.visibilityState="hidden";
  channels[0].status("SUBSCRIBED"); await settle(); expect(reads.length).toBe(0);
  document.visibilityState="visible"; channels[0].status("SUBSCRIBED"); await settle();
  expect(reads.length).toBe(1); expect(reads[0].active).toEqual(["waiting_cleaning","in_progress"]);
  cleanup(); expect(removed.length).toBe(1);
});

process.on("exit", () => { Date.now=realNow; globalThis.window=originalWindow; globalThis.document=originalDocument; });
