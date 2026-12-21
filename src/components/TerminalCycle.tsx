import "./terminalWindows.css";
import {
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  BrushCleaning,
  CircleCheck,
  Clock3,
  Pause,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Discharge } from "@/lib/hospital";
import {
  clock,
  duration,
  isDismantle,
  locationLabel,
  timings,
  within,
} from "@/lib/terminalDetails";

export function BedTitle({
  row,
  children,
  id,
}: {
  row: Discharge;
  children: ReactNode;
  id: string;
}) {
  return (
    <div className="op-heading op-bed-title">
      <BedDouble size={22} aria-hidden />
      <div>
        <h2 id={id}>{row.bed_number}</h2>
        <p>{locationLabel(row.unit)}</p>
      </div>
      {children}
    </div>
  );
}

export function Metric({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="op-metric">
      <span>{label}</span>
      <strong className={tone}>{value}</strong>
    </div>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="op-badge">
      <CircleCheck size={13} strokeWidth={2.6} aria-hidden />
      {children}
    </span>
  );
}

const states = {
  waiting_cleaning: ["Alta parada", Clock3],
  en_route: ["A caminho", ArrowRight],
  dismantle: ["Em desmontagem", ArrowUpRight],
  in_progress: ["Em higienização", BrushCleaning],
  paused: ["Pausado", Pause],
  maintenance: ["Manutenção", Pause],
  completed: ["Finalizado", CircleCheck],
  completed_with_issues: ["Concluída com pendências", CircleCheck],
} as const;

type CycleProps = {
  row: Discharge;
  name?: string | null;
  now: number;
  marker?: Discharge | null;
  pastMarker?: Discharge | null;
  limit?: number;
  overdue?: boolean;
  observedRoute?: boolean;
  observedPause?: boolean;
};

export function TerminalCycle({
  row,
  name,
  now,
  marker,
  pastMarker,
  limit,
  overdue,
  observedRoute,
  observedPause,
}: CycleProps) {
  const t = timings(row, now);
  const standalone = isDismantle(row);
  const done = t.end != null;
  const paused = row.status === "paused" || row.status === "maintenance";
  const dismantling =
    standalone ||
    (marker?.status === "in_progress" &&
      (row.status === "waiting_cleaning" || row.status === "en_route"));
  const stage = dismantling ? "dismantle" : row.status;
  const [label, Icon] = states[stage];
  // On dismantling answers startTime is the start of dismantling, not hygiene.
  const dismantle = standalone ? row : (marker ?? pastMarker);
  const recorded = dismantle
    ? within(dismantle.cleaning_started_at, t.start ?? t.end ?? now)
    : null;
  const dismantleTime =
    recorded != null && (t.release == null || recorded >= t.release) ? recorded : null;
  // No travel or pause event timestamp in the current feed. Detection is not a start.
  const since = dismantling
    ? dismantleTime
    : done
      ? t.end
      : stage === "waiting_cleaning"
        ? t.release
        : stage === "in_progress"
          ? t.start
          : null;
  const elapsed = done ? t.execution : since != null ? now - since : null;
  const responsible =
    name ||
    (!row.assigned_staff_id && stage === "waiting_cleaning"
      ? "Ainda sem colaborador"
      : "Não informado");
  const extra =
    overdue && limit != null && elapsed != null && elapsed >= limit * 60000
      ? elapsed - limit * 60000
      : null;
  const pendingStart =
    !done && (stage === "waiting_cleaning" || stage === "en_route" || dismantling);
  const steps = [
    { icon: Clock3, label: "Saída no Listo", at: t.release },
    {
      icon: ArrowRight,
      label: "A caminho",
      at: null,
      known: observedRoute || row.status === "en_route",
    },
    { icon: ArrowUpRight, label: "Desmontagem", at: dismantleTime, known: !!dismantle },
    {
      icon: BrushCleaning,
      label: "Início da higiene",
      at: t.start,
      pending: pendingStart ? "Aguardando início" : null,
    },
    ...(paused || observedPause ? [{ icon: Pause, label: "Pausa", at: null, known: true }] : []),
    {
      icon: CircleCheck,
      label: "Conclusão",
      at: t.end,
      pending: done ? null : "Aguardando conclusão",
    },
  ];
  return (
    <>
      <section className="op-stage bed-detail-reveal" data-stage={stage}>
        <div>
          <h3>
            <Icon size={18} aria-hidden />
            {label}
          </h3>
          <span>
            {done ? "Às" : "Desde"} {clock(since, now)}
          </span>
        </div>
        <strong>{duration(elapsed)}</strong>
        <span>{done ? "Tempo de execução" : "Tempo nesta etapa"}</span>
        {overdue && (
          <div className="op-late">
            <span>
              Estourado{extra != null ? " · +" + duration(extra) : ""}
              {limit != null ? " · Limite " + duration(limit * 60000) : ""}
            </span>
          </div>
        )}
      </section>
      <section className="op-surface op-person bed-detail-reveal bed-detail-reveal-second">
        <span className="op-icon">
          <UserRound size={18} aria-hidden />
        </span>
        <div>
          Colaborador responsável<strong>{responsible}</strong>
        </div>
      </section>
      <div className="op-three op-stats bed-detail-reveal bed-detail-reveal-second">
        <Metric label="Saída no Listo" value={clock(t.release, now)} />
        <Metric label="Vago sujo" value={duration(t.wait)} tone="op-amber" />
        <Metric label="Tempo total" value={duration(t.total)} />
      </div>
      <section className="op-surface op-history bed-detail-reveal bed-detail-reveal-third">
        <h3>{done ? "Histórico da alta concluída" : "Histórico da alta atual"}</h3>
        <ol>
          {steps.map(({ icon: StepIcon, label, at, known, pending }) => (
            <li key={label} className={at == null && !known ? "op-muted" : undefined}>
              <span className="op-icon">
                <StepIcon size={16} aria-hidden />
              </span>
              <div>
                <strong>{label}</strong>
                <span>
                  {at != null
                    ? "Registrado"
                    : known
                      ? "Horário não informado"
                      : pending || "Não registrado"}
                </span>
              </div>
              <strong>{clock(at, now)}</strong>
            </li>
          ))}
        </ol>
      </section>
      {row.pause_reason && (
        <section className="op-surface op-note">
          <h3>{paused ? "Motivo da pausa" : "Observação"}</h3>
          <p>{row.pause_reason}</p>
        </section>
      )}
    </>
  );
}
