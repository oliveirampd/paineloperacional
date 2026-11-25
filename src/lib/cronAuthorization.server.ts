// Keep both authentication forms used by existing schedulers.
export function rejectUnauthorizedCron(request: Request, configured: string | undefined) {
  const failure = (error: string, status: number) =>
    Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

  if (!configured) return failure("Sincronização não configurada", 503);
  const supplied = request.headers.get("x-cron-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (supplied !== configured) return failure("Não autorizado", 401);
  return null;
}
