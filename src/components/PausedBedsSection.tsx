import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronDown, CirclePause } from "lucide-react";
import { formatElapsed, type Discharge } from "@/lib/hospital";
import "./PausedBedsSection.css";

/** Presentation only: children remain mounted, retaining edits and scroll positions. */
export function PausedBedsSection({ rows, nowMs, expanded, onExpandedChange, children, className = "" }: {
  rows: Discharge[];
  nowMs: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressFocusOpen = useRef(false);
  const regionId = useId();
  const triggerId = useId();
  const missingOrders = rows.filter(row => !row.service_order?.trim()).length;
  const oldest = rows.reduce<Discharge | null>((previous, row) => {
    const time = Date.parse(row.status_updated_at);
    if (!Number.isFinite(time) || time > nowMs) return previous;
    return !previous || time < Date.parse(previous.status_updated_at) ? row : previous;
  }, null);
  const isHoverDesktop = () => window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches;
  const clearClose = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const holdsFocus = () => {
    const focused = document.activeElement;
    return focused instanceof HTMLElement && !!root.current?.contains(focused) &&
      (focused.matches("input, textarea, select, [contenteditable=true]") || focused.matches(":focus-visible"));
  };
  const scheduleClose = () => {
    clearClose();
    if (!isHoverDesktop()) return;
    closeTimer.current = setTimeout(() => {
      if (!holdsFocus()) onExpandedChange(false);
      closeTimer.current = null;
    }, 180);
  };
  useEffect(() => () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
  }, []);

  return (
    <section
      ref={root}
      data-paused-section
      data-expanded={expanded}
      className={`paused-strip panel-surface min-w-0 max-w-full rounded-xl border ${className}`}
      onMouseEnter={() => { if (isHoverDesktop()) { clearClose(); onExpandedChange(true); } }}
      onMouseLeave={scheduleClose}
      onFocusCapture={event => {
        clearClose();
        if (!suppressFocusOpen.current && event.target.matches(":focus-visible") && isHoverDesktop()) onExpandedChange(true);
      }}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleClose();
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || (event.target as HTMLElement).matches("input,textarea,select")) return;
        event.preventDefault(); event.stopPropagation(); clearClose();
        onExpandedChange(false);
        suppressFocusOpen.current = true;
        trigger.current?.focus({ preventScroll: true });
        queueMicrotask(() => { suppressFocusOpen.current = false; });
      }}
    >
      <h2 className="m-0 min-w-0 shrink-0">
        <button
          ref={trigger}
          id={triggerId}
          type="button"
          data-paused-trigger
          aria-expanded={expanded}
          aria-controls={regionId}
          onClick={() => { clearClose(); onExpandedChange(!expanded); }}
          className="paused-strip-trigger flex min-h-14 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-white/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300 sm:px-4"
        >
          <CirclePause className="h-4 w-4 shrink-0 text-[#d4b8c0]" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-[13px] font-semibold leading-tight text-[#e7edf5] sm:text-sm">Leitos Pausados</span>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-[#d6e1ed]">{rows.length}</span>
            </span>
            <span className="min-w-0 truncate text-[11px] font-normal leading-tight text-[#a4b2c3]">
              {rows.length ? `${missingOrders} sem OS${oldest ? ` · Mais antigo: ${formatElapsed(oldest.status_updated_at, nowMs)}` : ""}` : "Nenhuma pendência aberta"}
            </span>
          </span>
          <span className="hidden text-[11px] font-normal text-[#a4b2c3] sm:block">{expanded ? "Recolher" : "Ver pendências"}</span>
          <ChevronDown className="paused-strip-chevron h-4 w-4 shrink-0 text-[#b6c6d7]" aria-hidden="true" />
        </button>
      </h2>
      <div id={regionId} role="region" aria-labelledby={triggerId} aria-hidden={!expanded} inert={!expanded} className="paused-strip-content">
        <div className="paused-strip-inner min-h-0 min-w-0 overflow-hidden">{children}</div>
      </div>
    </section>
  );
}
