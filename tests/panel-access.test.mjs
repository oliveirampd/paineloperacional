import { beforeEach, expect, mock, test } from "bun:test";

let header, user, config, authError, settingError;
mock.module("@tanstack/react-start/server", () => ({ getRequest: () => new Request("https://fixture/admin", { headers: header ? { authorization: header } : {} }) }));
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  auth: { getUser: async () => ({ data: { user }, error: authError }) },
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: config, error: settingError }) }) }) }),
} }));
const { assertPanelOwner, assertPanelEnabled, publicPanelAccess } = await import("../src/lib/panelAccess.server.ts");
beforeEach(() => {
  header = "Bearer synthetic-token"; authError = null; settingError = null;
  user = { id: "fixture", email: "owner@example.test", email_confirmed_at: "2026-12-09", is_anonymous: false };
  config = { enabled: true, revision: 3, updated_at: "2026-12-09", owner_email: "owner@example.test" };
});
test("only the verified owner can administer, even when the panel is off", async () => {
  config.enabled = false;
  expect((await assertPanelOwner()).userId).toBe("fixture");
  for (const patch of [{ email: "other@example.test", app_metadata: { painel_role: "admin" } },
    { email_confirmed_at: null }, { is_anonymous: true }]) {
    const original = user; user = { ...user, ...patch };
    await expect(assertPanelOwner()).rejects.toThrow(); user = original;
  }
  authError = new Error("revoked"); await expect(assertPanelOwner()).rejects.toThrow();
  header = null; await expect(assertPanelOwner()).rejects.toThrow();
});
test("unavailable or missing settings fail closed; public projection never includes owner", async () => {
  await assertPanelEnabled(); config.enabled = false;
  await expect(assertPanelEnabled()).rejects.toThrow("indisponível");
  expect(publicPanelAccess(config)).toEqual({ enabled: false, revision: 3, updated_at: "2026-12-09" });
  settingError = new Error("offline"); await expect(assertPanelEnabled()).rejects.toThrow();
});
