import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/panel-status")({
  server: { handlers: { GET: async () => {
    const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
    try {
      const { readPanelAccess, publicPanelAccess } = await import("@/lib/panelAccess.server");
      return Response.json(publicPanelAccess(await readPanelAccess()), { headers });
    } catch {
      // An unavailable status service never grants access by default.
      console.warn("[panel-status] Falha temporária ao consultar disponibilidade.");
      return Response.json({ enabled: false }, { status: 503, headers });
    }
  } } },
});
