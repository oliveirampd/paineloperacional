import { useEffect, useState, type ReactNode } from "react";
import { UnavailableAmbient } from "./UnavailableAmbient";

const STATUS_TTL_MS = 15_000;

export function PanelUnavailable({ loading = false }: { loading?: boolean }) {
  return <main className="panel-power-screen" aria-busy={loading} aria-live="polite">
    {!loading && <UnavailableAmbient />}
    <div className={`panel-power-content ${loading ? "panel-power-checking" : "panel-power-off"}`}>
      <svg className="panel-power-symbol" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path className="panel-power-ring" d="M20 14a23 23 0 1 0 24 0" />
        <path className="panel-power-stem" d="M32 6v25" />
      </svg>
      <h1>{loading ? "" : "Painel temporariamente indisponível"}</h1>
    </div>
  </main>;
}

/** Unmounts all operational hooks, timers and subscriptions while disabled. */
export function PanelAvailability({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "enabled" | "disabled">("checking");
  useEffect(() => {
    let alive = true;
    let controller: AbortController | null = null;
    let lastConfirmed = 0;
    let pending = false;
    async function check() {
      if (pending) return;
      pending = true;
      const current = new AbortController();
      controller = current;
      const timeout = window.setTimeout(() => current.abort(), 4000);
      try {
        const response = await fetch("/api/public/panel-status", { cache: "no-store", signal: current.signal });
        const result = await response.json();
        if (alive) {
          lastConfirmed = Date.now();
          setState(response.ok && result.enabled === true ? "enabled" : "disabled");
        }
      } catch {
        if (alive) setState("disabled");
      } finally {
        window.clearTimeout(timeout);
        pending = false;
      }
    }
    const visibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastConfirmed >= STATUS_TTL_MS) setState("checking");
      void check();
    };
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 5000);
    window.addEventListener("online", visibility);
    const offline = () => setState("disabled");
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false;
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("online", visibility);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return state === "enabled" ? <div className="panel-power-on">{children}</div> :
    <PanelUnavailable loading={state === "checking"} />;
}
