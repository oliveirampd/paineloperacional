import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, CircleCheck, SlidersHorizontal, UserRound, X } from "lucide-react";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Discharge, Staff } from "@/lib/hospital";
import {
  clock,
  completionItems,
  duration,
  initialFilters,
  locationLabel,
  orders,
  selectCompletions,
  type Completion,
  type Filters,
} from "@/lib/terminalDetails";
import { Badge, BedTitle, Metric, TerminalCycle } from "./TerminalCycle";

type Data = { rows: Discharge[]; staffMap: Map<string, Staff>; now: number };
export function RecentCompletions({
  rows,
  staffMap,
  now,
  open,
  onOpenChange,
}: Data & { open: boolean; onOpenChange: (value: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="shrink-0 rounded-md border border-white/15 px-2 py-1 text-xs font-semibold text-white/75 hover:bg-white/10">
        Finalizados · {rows.length}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/70" />
        <Results rows={rows} staffMap={staffMap} now={now} />
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RecordButton({
  item,
  expanded,
  toggle,
  detail,
}: {
  item: Completion;
  expanded: boolean;
  toggle: () => void;
  detail: (source: HTMLButtonElement) => void;
}) {
  const record = useRef<HTMLButtonElement>(null);
  const { row, times: t, name } = item;
  const end = t.end!;
  const ratio = t.total && t.wait != null && t.execution != null ? (100 * t.wait) / t.total : null;
  return (
    <li className="op-surface">
      <button
        type="button"
        ref={record}
        className="op-record"
        data-expanded={expanded}
        onClick={(e) =>
          window.matchMedia("(max-width: 639px)").matches ? toggle() : detail(e.currentTarget)
        }
      >
        <span className="op-between">
          <span>
            <strong>{row.bed_number}</strong>
            <span>{locationLabel(row.unit)}</span>
          </span>
          <Badge>
            Finalizado às <time dateTime={row.completed_at!}>{clock(end, end)}</time>
          </Badge>
        </span>
        <span className="op-by">
          <UserRound size={14} aria-hidden />
          {name}
        </span>
        <span className="op-hours">
          <span className="op-three">
            {(
              [
                ["Saída", t.release],
                ["Início da higiene", t.start],
                ["Conclusão", end],
              ] as const
            ).map(([label, time]) => (
              <span key={label}>
                {label}
                <strong>{clock(time, end)}</strong>
              </span>
            ))}
          </span>
          {ratio != null && (
            <span className="op-ratio" aria-hidden>
              <span style={{ width: ratio + "%" }} />
            </span>
          )}
        </span>
        <span className="op-three op-values">
          <span>
            Vago sujo<strong className="op-amber">{duration(t.wait)}</strong>
          </span>
          <span>
            Execução<strong className="op-green">{duration(t.execution)}</strong>
          </span>
          <span>
            Tempo total<strong>{duration(t.total)}</strong>
          </span>
        </span>
        <span className="sr-only op-mobile">
          {expanded ? "Recolher horários" : "Expandir horários"}
        </span>
      </button>
      {expanded && (
        <button
          className="op-mobile op-more"
          type="button"
          onClick={() => {
            if (record.current) detail(record.current);
          }}
        >
          Ver detalhes da conclusão
        </button>
      )}
    </li>
  );
}

const Results = memo(function Results({ rows, staffMap, now }: Data) {
  const [filters, setFilters] = useState(initialFilters);
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const items = useMemo(() => completionItems(rows, staffMap, now), [rows, staffMap, now]);
  const summary = useMemo(() => selectCompletions(items, filters), [items, filters]);
  const detail = items.find((i) => i.key === selected);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLButtonElement | null>(null);
  const savedScroll = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);
  const toggle = (key: string) =>
    setExpanded((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const update = (patch: Partial<Filters>) => setFilters((old) => ({ ...old, ...patch }));
  const refined = !!(filters.block || filters.staff || filters.query || filters.order !== "end");
  const population = items.filter((i) => !i.bed).length;
  const choices = (field: "name" | "block", selected: string) =>
    [...new Set([...items.map((i) => i[field]), selected].filter(Boolean))].sort();
  const date = new Date(now).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "numeric",
    month: "long",
  });
  const periods = ["Todos", "manhã", "tarde"];
  const selectedKey = detail?.key;
  useLayoutEffect(() => {
    if (selectedKey) back.current?.focus({ preventScroll: true });
    else if (previous.current) {
      if (list.current) list.current.scrollTop = savedScroll.current;
      (previous.current.isConnected ? previous.current : title.current)?.focus({
        preventScroll: true,
      });
      previous.current = null;
      setSelected(null);
    }
  }, [selectedKey]);
  const close = (
    <Dialog.Close className="op-close" aria-label="Fechar finalizados">
      <X size={20} aria-hidden />
    </Dialog.Close>
  );
  return (
    <Dialog.Content
      className="op-window op-results"
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        title.current?.focus();
      }}
    >
      <Dialog.Title className="sr-only">
        {detail ? detail.row.bed_number : "Finalizados recentes"}
      </Dialog.Title>
      <Dialog.Description className="sr-only">
        Hoje · Manhã e tarde. Das 06h20 até antes das 22h, horário de Brasília.
      </Dialog.Description>
      {detail && (
        <>
          <BedTitle row={detail.row} id="completion-title">
            {close}
          </BedTitle>
          <div className="op-scroll">
            <button className="op-back" ref={back} onClick={() => setSelected(null)}>
              <ArrowLeft size={16} aria-hidden />
              Voltar aos finalizados
            </button>
            <TerminalCycle row={detail.row} now={now} name={detail.name} />
          </div>
        </>
      )}
      <div className="op-heading" hidden={!!detail}>
        <span className="op-icon">
          <CircleCheck size={22} aria-hidden />
        </span>
        <div>
          <h2 tabIndex={-1} ref={title}>
            Finalizados recentes
          </h2>
          <p>{date} · Manhã e tarde</p>
        </div>
        {close}
      </div>
      <div className="op-scroll" ref={list} hidden={!!detail}>
        <div className="op-three op-stats op-totals" aria-live="polite">
          <Metric label="Altas finalizadas" value={summary.count} />
          <Metric label="Média de vago sujo" value={duration(summary.wait.value)} />
          <Metric label="Média de execução" value={duration(summary.execution.value)} />
        </div>
        {(population > 0 ||
          summary.wait.count < summary.count ||
          summary.execution.count < summary.count) && (
          <div className="op-coverage">
            {population > 0 && (
              <p>
                Resumo só de leitos · {summary.boxes} {summary.boxes === 1 ? "box" : "boxes"} na
                lista · {population} nos totais dos turnos.
              </p>
            )}
            {summary.wait.count < summary.count && (
              <p>
                Vago sujo · {summary.wait.count} de {summary.count} com horários válidos.
              </p>
            )}
            {summary.execution.count < summary.count && (
              <p>
                Execução · {summary.execution.count} de {summary.count} com horários válidos.
              </p>
            )}
          </div>
        )}
        <div className="op-controls">
          <div role="group" aria-label="Turnos de hoje">
            {periods.map((period) => (
              <button
                key={period}
                aria-pressed={period === filters.period}
                onClick={() => update({ period })}
              >
                {period[0].toUpperCase() + period.slice(1)} ·{" "}
                {period === "Todos"
                  ? items.length
                  : items.filter((i) => i.period === period).length}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Buscar leito"
            placeholder="Buscar leito"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
          />
          <button
            className="op-filter"
            aria-expanded={more}
            aria-controls="op-filters"
            onClick={() => setMore(!more)}
          >
            <SlidersHorizontal size={14} aria-hidden />
            Filtros{refined ? " •" : ""}
          </button>
        </div>
        <div id="op-filters" className="op-filters" hidden={!more}>
          <label>
            Bloco
            <select value={filters.block} onChange={(e) => update({ block: e.target.value })}>
              <option value="">Todos</option>
              {choices("block", filters.block).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Colaborador
            <span className="op-select">
              <span aria-hidden>{filters.staff || "Todos"}</span>
              <select
                aria-label="Colaborador"
                value={filters.staff}
                onChange={(e) => update({ staff: e.target.value })}
              >
                <option value="">Todos</option>
                {choices("name", filters.staff).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </span>
          </label>
          <label>
            Ordenar por
            <select
              value={filters.order}
              onChange={(e) => update({ order: e.target.value as Filters["order"] })}
            >
              {Object.entries(orders).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => setFilters(initialFilters)}>Limpar filtros</button>
        </div>
        {summary.visible.length === 0 ? (
          <p className="op-empty">
            {!items.length
              ? "Nenhuma higiene finalizada hoje nos turnos da manhã e da tarde."
              : "Nenhuma conclusão corresponde aos filtros."}
          </p>
        ) : (
          <ul className="op-records" aria-label="Conclusões de hoje, manhã e tarde">
            {summary.visible.map((item) => (
              <RecordButton
                key={item.key}
                item={item}
                expanded={expanded.has(item.key)}
                toggle={() => toggle(item.key)}
                detail={(source) => {
                  previous.current = source;
                  savedScroll.current = list.current?.scrollTop ?? 0;
                  setSelected(item.key);
                }}
              />
            ))}
          </ul>
        )}
        <p className="op-order">
          {filters.order === "end" ? "Conclusões mais recentes primeiro" : orders[filters.order]}
        </p>
      </div>
    </Dialog.Content>
  );
});
