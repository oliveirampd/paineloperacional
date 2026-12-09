import { createServerFn } from "@tanstack/react-start";
import type { DailyResult } from "@/lib/daily.server";

export type { DailyBedEvent, DailyKind, DailyStatus } from "@/lib/daily.server";

export const getDailyBeds = createServerFn({ method: "GET" }).handler(
  async (): Promise<DailyResult> => {
    const { assertPanelEnabled } = await import("@/lib/panelAccess.server");
    await assertPanelEnabled();
    const { loadDailyBedEvents } = await import("@/lib/daily.server");
    const result = await loadDailyBedEvents();
    await assertPanelEnabled();
    return result;
  },
);

