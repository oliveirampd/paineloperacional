import { beforeEach, expect, mock, test } from "bun:test";

// Execute the real validators and handlers using a synthetic PostgREST adapter.
mock.module("@tanstack/react-start", () => ({
  createServerFn: () => ({
    validator: parse => ({ handler: run => async data => run({ data: parse(data) }) }),
  }),
}));
const id = "a2f79321-c94b-431d-b007-93452fb585da";
let panelEnabled = true;
mock.module("@/lib/panelAccess.server", () => ({
  assertPanelEnabled: async () => { if (!panelEnabled) throw new Error("panel_disabled"); },
}));
let row;
const update = mock(patch => ({
  eq: (field, value) => ({
    in: (state, states) => ({
      select: () => ({ maybeSingle: async () => {
        if (row[field] !== value || !states.includes(row[state])) return { data: null };
        Object.assign(row, patch);
        return { data: { id } };
      } }),
    }),
  }),
}));
const insert = mock(async () => ({ error: null }));
mock.module("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ update, insert }) },
}));
let operator;
mock.module("@/lib/operatorAuth.server", () => ({
  assertOperator: async () => { if (!operator) throw new Error("denied"); },
}));
const { resolvePausedDischarge, updateDischargeServiceOrder, createStaff } =
  await import("../src/lib/hospital.functions.ts");

beforeEach(() => {
  row = { id, status: "paused" };
  operator = false;
  panelEnabled = true;
  update.mockClear();
  insert.mockClear();
});

test("disabled panel blocks both public TV writes before updating a row", async () => {
  panelEnabled = false;
  await expect(updateDischargeServiceOrder({ id, service_order: "OS" })).rejects.toThrow("panel_disabled");
  await expect(resolvePausedDischarge({ id })).rejects.toThrow("panel_disabled");
  expect(update).not.toHaveBeenCalled();
});

test("service order only accepts its own fields and only updates eligible rows", async () => {
  for (const data of [{ id: "bad", service_order: "1" }, { id, service_order: "a".repeat(81) },
    { id, service_order: "OS", status: "completed" }]) {
    await expect(updateDischargeServiceOrder(data)).rejects.toThrow();
  }
  expect(update).not.toHaveBeenCalled();
  await updateDischargeServiceOrder({ id, service_order: "  OS  " });
  expect(row.service_order).toBe("OS");
  row.status = "completed";
  await expect(updateDischargeServiceOrder({ id, service_order: null })).rejects.toThrow();
  expect(row.service_order).toBe("OS");
});

test("pending resolution rejects an extra field and repeated completion", async () => {
  await expect(resolvePausedDischarge({ id, priority: true })).rejects.toThrow();
  row.status = "maintenance";
  await resolvePausedDischarge({ id });
  expect(row.status).toBe("completed_with_issues");
  await expect(resolvePausedDischarge({ id })).rejects.toThrow();
});

test("operator guard precedes staff insertion", async () => {
  await expect(createStaff({ name: "Exemplo" })).rejects.toThrow("denied");
  expect(insert).not.toHaveBeenCalled();
  operator = true;
  await createStaff({ name: "Exemplo" });
  expect(insert).toHaveBeenCalledTimes(1);
});

