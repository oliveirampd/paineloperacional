import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getPanelAdministration = createServerFn({ method: "GET" }).handler(async () => {
  const { assertPanelOwner, publicPanelAccess } = await import("./panelAccess.server");
  return publicPanelAccess((await assertPanelOwner()).config);
});

export const setPanelAvailability = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    enabled: z.boolean(), revision: z.number().int().nonnegative().safe(),
  }).strict().parse(input))
  .handler(async ({ data }) => {
    const { assertPanelOwner } = await import("./panelAccess.server");
    const { userId } = await assertPanelOwner();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("set_panel_availability" as never, {
      p_enabled: data.enabled, p_expected_revision: data.revision, p_actor_id: userId,
    } as never);
    if (error || !result) throw new Error("Não foi possível alterar. Atualize o estado e tente novamente.");
    return result as unknown as { enabled: boolean; revision: number; updated_at: string };
  });
