import { ThemeToggle } from "@/components/ThemeToggle";
import { useEffect, useState, type ReactNode } from "react";
import { UnavailableAmbient } from "./UnavailableAmbient";

// A single lost request is not an administrative shutdown. Keep the last
// confirmed permission only within a short, non-renewable freshness window.
const STATUS_TTL_MS = 15_000;
const STATUS_TIMEOUT_MS = 8_000;
const STATUS_POLL_MS = 5_000;
type Availability = "checking" | "enabled" | "disabled" | "reconnecting";

export function PanelUnavailable({ loading = false, reconnecting = false }: { loading?: boolean; reconnecting?: boolean }) {
  return <main className="panel-power-screen" aria-busy={loading || reconnecting} aria-live="polite">
    {!loading && <ThemeToggle className="theme-corner" />}
    {!loading && !reconnecting && <UnavailableAmbient />}
    <div className={`panel-power-content ${loading || reconnecting ? "panel-power-checking" : "panel-power-off"}`}>
      <svg className="panel-power-symbol" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path className="panel-power-ring" d="M20 14a23 23 0 1 0 24 0" />
        <path className="panel-power-stem" d="M32 6v25" />
      </svg>
      <h1>{loading ? "" : reconnecting ? "Reconectando ao painel…" : "Painel temporariamente indisponível"}</h1>
    </div>
  </main>;
}

/** Unmounts all operational hooks, timers and subscriptions while disabled. */
export function PanelAvailability({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Availability>("checking");
  useEffect(() => {
    let alive = true;
    let controller: AbortController | null = null;
    let lastEnabledAt: number | null = null;
    let confirmedDisabled = false;
    let expiry: number | undefined;

    function clearConfirmation() {
      lastEnabledAt = null;
      window.clearTimeout(expiry);
    }

    function showConnectionFailure() {
      if (!alive || confirmedDisabled) return;
      if (lastEnabledAt === null || Date.now() - lastEnabledAt >= STATUS_TTL_MS) {
        clearConfirmation();
        setState("reconnecting");
      }
    }

    async function check() {
      if (controller || !navigator.onLine) return;
      const current = new AbortController();
      controller = current;
      const timeout = window.setTimeout(() => current.abort(), STATUS_TIMEOUT_MS);
      try {
        const response = await fetch("/api/public/panel-status", { cache: "no-store", signal: current.signal });
        // HTTP errors, malformed responses and timeouts never imply a real shutdown.
        if (!response.ok) throw new Error("Status service unavailable");
        const result = await response.json();
        if (typeof result?.enabled !== "boolean") throw new Error("Invalid status");
        if (!alive || current.signal.aborted) return;
        clearConfirmation();
        confirmedDisabled = !result.enabled;
        if (confirmedDisabled) {
          setState("disabled");
        } else {
          lastEnabledAt = Date.now();
          setState("enabled");
          // Expire even if a retry is still pending; never renew on failure.
          expiry = window.setTimeout(showConnectionFailure, STATUS_TTL_MS);
        }
      } catch {
        showConnectionFailure();
      } finally {
        window.clearTimeout(timeout);
        controller = null;
      }
    }
    const visibility = () => {
      if (document.visibilityState !== "visible") return;
      if (lastEnabledAt !== null) showConnectionFailure();
      void check();
    };
    const offline = () => {
      controller?.abort();
      clearConfirmation();
      showConnectionFailure();
    };
    if (navigator.onLine) void check();
    else showConnectionFailure();
    const timer = window.setInterval(visibility, STATUS_POLL_MS);
    window.addEventListener("online", visibility);
    window.addEventListener("offline", offline);
    window.addEventListener("pageshow", visibility);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false;
      controller?.abort();
      clearConfirmation();
      window.clearInterval(timer);
      window.removeEventListener("online", visibility);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pageshow", visibility);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return state === "enabled" ? <div className="panel-power-on">{children}</div> :
    <PanelUnavailable loading={state === "checking"} reconnecting={state === "reconnecting"} />;
}
