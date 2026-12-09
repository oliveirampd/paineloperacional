import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { LastCompletedDischarge } from "@/lib/lastDischarge.server";

export type { LastCompletedDischarge } from "@/lib/lastDischarge.server";

export const getLastCompletedDischarge = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z
      .object({
        unit: z.string().trim().min(1).max(160),
        bedNumber: z.string().trim().min(1).max(80),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<LastCompletedDischarge | null> => {
    const { assertPanelEnabled } = await import("@/lib/panelAccess.server");
    await assertPanelEnabled();
    const { loadLastCompletedDischarge } = await import("@/lib/lastDischarge.server");
    const result = await loadLastCompletedDischarge(data.unit, data.bedNumber);
    await assertPanelEnabled();
    return result;
  });


