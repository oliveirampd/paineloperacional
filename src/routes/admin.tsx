import { ThemeToggle } from "@/components/ThemeToggle";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getPanelAdministration, setPanelAvailability } from "@/lib/panelAccess.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administração do painel" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: PanelAdministration,
});

export function PanelAdministration() {
  const [config, setConfig] = useState<{ enabled: boolean; revision: number; updated_at: string } | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!alive) return;
        setSignedIn(!!data.session);
        if (!data.session) { setConfig(null); return; }
        const value = await getPanelAdministration();
        if (alive) { setConfig(value); setError(""); }
      } catch {
        if (alive) { setConfig(null); setError("Não foi possível autorizar esta sessão. Entre com a conta responsável."); }
      } finally { if (alive) setChecking(false); }
    }
    void load();
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(() => void load(), 0); });
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    window.addEventListener("focus", onVisible);
    return () => { alive = false; data.subscription.unsubscribe(); window.removeEventListener("focus", onVisible); };
  }, []);

  async function signIn(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(),
        options: { emailRedirectTo: window.location.origin + "/admin" } });
      if (error) throw error;
      setNotice("Confira seu e-mail e abra o link de acesso. Ele funciona uma única vez.");
    } catch { setError("Não foi possível enviar o acesso. Confira o e-mail e tente novamente em um minuto."); }
    finally { setBusy(false); }
  }

  async function toggle() {
    if (!config || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const next = await setPanelAvailability({ data: { enabled: !config.enabled, revision: config.revision } });
      setConfig(next); setConfirming(false);
      setNotice(next.enabled ? "Painel ligado. A coleta foi retomada e as telas voltam automaticamente." :
        "Painel desligado. A coleta foi pausada; as telas abertas serão bloqueadas automaticamente (normalmente em até 5 segundos).");
    } catch {
      setError("A alteração não foi confirmada. Confira o estado antes de tentar novamente.");
      try { setConfig(await getPanelAdministration()); } catch { setConfig(null); }
      setConfirming(false);
    } finally { setBusy(false); }
  }

  return <main className="panel-admin min-h-screen w-full min-w-0 bg-[#080a0d] px-4 py-8 text-slate-100 sm:py-16">
    <section className="relative mx-auto w-full min-w-0 max-w-lg rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-8">
      <ThemeToggle className="theme-admin" />
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">Administração</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Disponibilidade do painel</h1>
      {checking ? <p role="status" className="mt-6 text-sm text-slate-400">Verificando acesso…</p> : config ? <>
        <div className="mt-8 flex min-w-0 items-center justify-between gap-4 rounded-xl border border-white/10 p-4">
          <div className="min-w-0">
            <p className="text-sm text-slate-400">Estado atual</p>
            <p className={`mt-1 text-xl font-semibold ${config.enabled ? "text-emerald-300" : "text-slate-300"}`}>{config.enabled ? "Ligado" : "Desligado"}</p>
          </div>
          <button type="button" role="switch" aria-label="Disponibilidade do painel" aria-checked={config.enabled}
            disabled={busy || confirming} onClick={() => setConfirming(true)}
            className={`relative h-12 w-20 shrink-0 rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50 ${config.enabled ? "border-emerald-300/30 bg-emerald-400/20" : "border-white/15 bg-white/5"}`}>
            <span className={`absolute left-1.5 top-1.5 h-8 w-8 rounded-full transition-transform ${config.enabled ? "translate-x-8 bg-emerald-300" : "translate-x-0 bg-slate-400"}`} />
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">Desligar bloqueia todas as telas e o acesso aos dados, e pausa a coleta do Listo. Os registros ficam preservados.</p>
        {confirming && <div className="mt-6 rounded-xl border border-white/15 bg-white/5 p-4" role="group" aria-label="Confirmar alteração">
          <h2 className="font-medium">{config.enabled ? "Desligar o painel?" : "Ligar o painel?"}</h2>
          <p className="mt-2 text-sm text-slate-400">{config.enabled ? "Todas as telas ficarão indisponíveis. Você poderá religar por esta área." : "O acesso será liberado e a coleta retomará no próximo minuto."}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button disabled={busy} onClick={() => void toggle()} className="min-h-11 rounded-lg bg-slate-100 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy ? "Aplicando…" : config.enabled ? "Confirmar desligamento" : "Confirmar ativação"}</button>
            <button disabled={busy} onClick={() => setConfirming(false)} className="min-h-11 rounded-lg border border-white/15 px-4 text-sm">Cancelar</button>
          </div>
        </div>}
        <p className="mt-5 text-xs leading-relaxed text-slate-500">Última alteração: {new Date(config.updated_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      </> : <form onSubmit={(e) => void signIn(e)} className="mt-6 space-y-4">
        <p className="text-sm leading-relaxed text-slate-400">Entre com a conta responsável. Você receberá um link seguro para acessar esta área.</p>
        <label className="block text-sm">E-mail
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
            className="mt-2 min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-black/20 px-3 text-base" />
        </label>
        <button disabled={busy} className="min-h-11 w-full rounded-lg bg-slate-100 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy ? "Enviando…" : "Receber link de acesso"}</button>
      </form>}
      {error && <p role="alert" className="mt-5 break-words text-sm leading-relaxed text-amber-200">{error}</p>}
      {notice && <p role="status" className="mt-5 break-words text-sm leading-relaxed text-slate-300">{notice}</p>}
      {!checking && signedIn && <button onClick={() => void supabase.auth.signOut()} className="mt-6 min-h-11 rounded-lg border border-white/15 px-4 text-sm text-slate-300">Sair</button>}
    </section>
  </main>;
}
