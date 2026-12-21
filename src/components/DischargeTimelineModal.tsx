import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useModalFocus } from "@/hooks/useModalFocus";
import {
  getLastCompletedDischarge,
  type LastCompletedDischarge,
} from "@/lib/lastDischarge.functions";
import type { Discharge } from "@/lib/hospital";
import { clock, duration, shift, within } from "@/lib/terminalDetails";
import { Badge, BedTitle, Metric, TerminalCycle } from "./TerminalCycle";

type OriginRect = { x: number; y: number; width: number; height: number };

function Previous({ last, now }: { last: LastCompletedDischarge; now: number }) {
  const end = within(last.completedAt, now);
  if (end == null) return <p>Horário da última conclusão indisponível.</p>;
  const start = within(last.startedAt, end);
  const date = new Date(end).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <>
      <p>
        {date} · Turno da {shift(end)}
      </p>
      <strong>{last.staffName || "Não informado"}</strong>
      <div className="op-three">
        <Metric label="Início" value={clock(start, end)} />
        <Metric label="Conclusão" value={clock(end, end)} />
        <Metric
          label="Execução"
          value={
            start != null && last.durationMinutes != null
              ? duration(last.durationMinutes * 60000)
              : "—"
          }
        />
      </div>
      <details>
        <summary tabIndex={0}>Conferir origem do registro</summary>Listo #{last.sourceAnswerId}
      </details>
    </>
  );
}

export function DischargeTimelineModal({
  discharge,
  staffName,
  marker,
  nowMs,
  originRect,
  onClose,
  stale,
  limit,
  overdue,
}: {
  discharge: Discharge;
  staffName?: string | null;
  marker?: Discharge | null;
  nowMs: number;
  originRect?: OriginRect | null;
  onClose: () => void;
  stale: boolean;
  limit: number;
  overdue: boolean;
}) {
  const dialogRef = useModalFocus<HTMLDivElement>();
  const closingRef = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [lastCompleted, setLastCompleted] = useState<LastCompletedDischarge | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    closeTimer.current = window.setTimeout(onClose, 180);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  useLayoutEffect(() => {
    if (
      !originRect ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia?.("(max-width: 639px)").matches
    )
      return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const dx = originRect.x + originRect.width / 2 - (rect.x + rect.width / 2);
    const dy = originRect.y + originRect.height / 2 - (rect.y + rect.height / 2);
    // Deslocamento curto e contextual, mesmo quando o card fica distante do modal.
    const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));
    dialog.style.setProperty("--bed-origin-x", clamp(dx * 0.22, 64) + "px");
    dialog.style.setProperty("--bed-origin-y", clamp(dy * 0.22, 55) + "px");
  }, [dialogRef, originRect]);

  useEffect(() => {
    let alive = true;
    setLastCompleted(null);
    setError(false);
    setLoading(true);
    getLastCompletedDischarge({
      data: { unit: discharge.unit, bedNumber: discharge.bed_number },
    })
      .then((result) => {
        if (alive) setLastCompleted(result);
      })
      .catch(() => {
        if (alive) setError(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [discharge.unit, discharge.bed_number]);

  const [lastState, setLastState] = useState({ nowMs, staffName, marker, overdue });
  const [previousMarker, setPreviousMarker] = useState(marker);
  const [routeSeen, setRouteSeen] = useState(false);
  const [pauseSeen, setPauseSeen] = useState(false);
  useLayoutEffect(() => {
    if (!stale) setLastState({ nowMs, staffName, marker, overdue });
    if (marker) setPreviousMarker(marker);
    if (discharge.status === "en_route") setRouteSeen(true);
    if (discharge.status === "paused" || discharge.status === "maintenance") setPauseSeen(true);
  }, [marker, discharge.status, stale, nowMs, staffName, overdue]);

  useLayoutEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, []);
  const state = stale ? lastState : { nowMs, staffName, marker, overdue };
  const same =
    lastCompleted && String(lastCompleted.sourceAnswerId) === String(discharge.last_answer_id);

  return createPortal(
    <div
      className={
        "bed-detail-overlay fixed inset-0 z-[80] flex items-end justify-center overflow-hidden bg-black/70 sm:items-center sm:p-4 " +
        (closing ? "bed-detail-overlay-closing" : "")
      }
      onClick={requestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bed-detail-title"
        ref={dialogRef}
        tabIndex={-1}
        className={
          "op-window bed-detail-dialog flex max-h-[min(92dvh,790px)] w-full max-w-[610px] min-w-0 flex-col overflow-hidden outline-none sm:max-h-[min(88dvh,790px)] " +
          (closing ? "bed-detail-dialog-closing" : "")
        }
        onClick={(e) => e.stopPropagation()}
      >
        <BedTitle row={discharge} id="bed-detail-title">
          <button
            type="button"
            onClick={requestClose}
            aria-label="Fechar detalhes do leito"
            className="op-close"
          >
            <X size={20} aria-hidden />
          </button>
        </BedTitle>
        <div className="bed-detail-scroll op-scroll">
          {stale && (
            <p role="status">Estado não atualizado. Exibindo o último registro confirmado.</p>
          )}
          <TerminalCycle
            row={discharge}
            name={state.staffName}
            now={state.nowMs}
            marker={state.marker}
            pastMarker={previousMarker}
            limit={limit}
            overdue={state.overdue}
            observedRoute={routeSeen}
            observedPause={pauseSeen}
          />
          <section className="op-surface op-previous bed-detail-reveal bed-detail-reveal-third">
            <div>
              <h3>Última alta concluída</h3>
              {lastCompleted && !same && within(lastCompleted.completedAt, nowMs) != null && (
                <Badge>Finalizada</Badge>
              )}
            </div>
            {loading ? (
              <p role="status">Carregando histórico…</p>
            ) : error ? (
              <p role="status">O histórico deste leito está indisponível agora.</p>
            ) : !lastCompleted || same ? (
              <p>Nenhuma alta anterior disponível para este leito.</p>
            ) : (
              <Previous last={lastCompleted} now={nowMs} />
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
