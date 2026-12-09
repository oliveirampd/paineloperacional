import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type PanelAccess = { enabled: boolean; revision: number; updated_at: string };

// Private configuration is never returned to the public status endpoint.
export async function readPanelAccess() {
  const { data, error } = await supabaseAdmin.from("panel_access_settings" as never)
    .select("enabled,revision,updated_at,owner_email").eq("id", 1).single();
  if (error || !data) throw new Error("Controle de disponibilidade indisponível.");
  return data as unknown as PanelAccess & { owner_email: string | null };
}

export async function assertPanelEnabled() {
  if (!(await readPanelAccess()).enabled) throw new Error("Painel temporariamente indisponível.");
}

export async function assertPanelOwner() {
  const token = /^Bearer\s+([^\s]+)$/i.exec(getRequest().headers.get("authorization") ?? "")?.[1];
  if (!token) throw new Error("Entre com a conta autorizada.");
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  const user = data.user;
  const config = await readPanelAccess();
  if (error || !user || user.is_anonymous || !user.email_confirmed_at || !config.owner_email ||
    user.email?.toLowerCase() !== config.owner_email.toLowerCase()) {
    throw new Error("Esta conta não tem acesso à administração.");
  }
  return { userId: user.id, config };
}

export function publicPanelAccess(config: PanelAccess): PanelAccess {
  return { enabled: config.enabled, revision: config.revision, updated_at: config.updated_at };
}
