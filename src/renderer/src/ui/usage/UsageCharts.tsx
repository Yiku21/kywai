import { useMemo, useState } from "react";
import type { UsageRun } from "@shared/types";
import { baseAgentId } from "@shared/agentQuality";
import { columnLabel, compactTokens, dayColumns } from "@/lib/usageStats";
import { t } from "@/lib/i18n";
import { useAgentLookup } from "../common/agents";
import { cx } from "../common/util";
import s from "./UsageDialog.module.css";
import c from "./UsageCharts.module.css";

/** Agentes con su propio color; el resto va junto en «Otros» (nunca se inventa otro color). */
const MAX_SERIES = 5;
const OTHER = "__otros";

interface DayRow {
  day: number;
  /** Tokens por agente ese día. */
  by: Record<string, number>;
  total: number;
}

/** Tokens por día (o por semanas, si no caben) y por agente desde `from`, con los agentes de más gasto primero. */
export function tokensByDay(
  runs: UsageRun[],
  from: number,
  now: number,
  maxColumns = 92,
): { days: DayRow[]; agents: string[]; step: number } {
  // «Todo» empieza en la primera petición, no en 1970.
  const start =
    from > 0 ? from : runs.reduce((n, r) => Math.min(n, r.startedAt), now);
  const cols = dayColumns(start, now, maxColumns);
  const days: DayRow[] = cols.starts.map((day) => ({ day, by: {}, total: 0 }));
  const totals = new Map<string, number>();
  for (const run of runs)
    for (const call of run.calls) {
      if (call.noTokens) continue;
      const row = days[cols.at(call.ts)];
      if (!row) continue;
      const id = baseAgentId(call.agentId);
      const n = call.input + call.output;
      row.by[id] = (row.by[id] ?? 0) + n;
      row.total += n;
      totals.set(id, (totals.get(id) ?? 0) + n);
    }
  const ranked = [...totals].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  if (ranked.length <= MAX_SERIES) return { days, agents: ranked, step: cols.step };
  const keep = new Set(ranked.slice(0, MAX_SERIES - 1));
  for (const row of days) {
    let other = 0;
    for (const [id, n] of Object.entries(row.by)) if (!keep.has(id)) other += n;
    row.by = Object.fromEntries(
      Object.entries(row.by).filter(([id]) => keep.has(id)),
    );
    if (other) row.by[OTHER] = other;
  }
  return { days, agents: [...keep, OTHER], step: cols.step };
}

/** Barras apiladas por día y agente, con su leyenda. */
export function TokensByDay({
  days,
  agents,
  step,
  now,
}: {
  days: DayRow[];
  agents: string[];
  step: number;
  now: number;
}) {
  const W = 640;
  const lookup = useAgentLookup();
  const max = Math.max(1, ...days.map((d) => d.total));
  const look = (id: string) =>
    id === OTHER ? { name: t("Otros"), color: "#8a97a8" } : lookup(id);
  // Barras apiladas: 2 px de separación entre tramos, esquinas redondeadas solo arriba.
  const H = 250;
  const gap = days.length > 45 ? 1.5 : days.length > 20 ? 3 : 6;
  // Con uno o dos días («Hoy») la barra no llena todo el ancho.
  const bw = Math.min(64, (W - gap * (days.length - 1)) / days.length);
  return (
    <>
      <svg
        className={c.chart}
        viewBox={`0 0 ${W} ${H + 18}`}
        role="img"
        aria-label={t("Tokens por día y por agente")}
      >
        <line x1="0" x2={W} y1={H} y2={H} className={c.axis} />
        {days.map((d, i) => {
          let y = H;
          const x = i * (bw + gap);
          return (
            <g key={d.day}>
              <title>{`${columnLabel(d.day, step, now)} · ${compactTokens(d.total)}\n${agents
                .filter((a) => d.by[a])
                .map((a) => `${look(a).name}: ${compactTokens(d.by[a] ?? 0)}`)
                .join("\n")}`}</title>
              <rect x={x} y={0} width={bw} height={H} className={c.hit} />
              {agents.map((a) => {
                const v = d.by[a] ?? 0;
                if (!v) return null;
                const h = Math.max(2, (v / max) * (H - 6));
                y -= h;
                return (
                  <rect
                    key={a}
                    x={x}
                    y={y}
                    width={bw}
                    height={Math.max(1, h - 2)}
                    rx={Math.min(3, bw / 3)}
                    fill={look(a).color}
                  />
                );
              })}
              {(i === 0 ||
                i === days.length - 1 ||
                (days.length <= 10 && i % 2 === 0)) && (
                <text
                  x={i === 0 ? 0 : i === days.length - 1 ? x + bw : x + bw / 2}
                  y={H + 14}
                  className={c.tick}
                  textAnchor={
                    i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"
                  }
                >
                  {columnLabel(d.day, 1, now)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <ul className={s.legend}>
        {agents.map((a) => (
          <li key={a}>
            <span
              className={c.swatch}
              style={{ background: look(a).color }}
              aria-hidden="true"
            />
            {look(a).name}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * «Tokens por día» y «Actividad» de Uso y coste (idea de OpenCognit, 7 dic 2026): barras apiladas por agente y día, y
 * un «skyline» en perspectiva (o una cuadrícula) con la actividad de cada agente cada día.
 */
export function UsageCharts({
  runs,
  from,
  now,
}: {
  runs: UsageRun[];
  from: number;
  now: number;
}) {
  const lookup = useAgentLookup();
  const [mode, setMode] = useState<"skyline" | "grid">("skyline");
  const bars = useMemo(
    () => tokensByDay(runs, from, now),
    [runs, from, now],
  );
  // En perspectiva caben menos columnas: a partir de un mes, por semanas.
  const { days, agents, step } = useMemo(
    () => tokensByDay(runs, from, now, 31),
    [runs, from, now],
  );
  if (!agents.length) return null;
  const look = (id: string) =>
    id === OTHER ? { name: t("Otros"), color: "#8a97a8" } : lookup(id);

  // Skyline: rejilla isométrica (agentes en filas, días en columnas).
  const peak = Math.max(
    1,
    ...days.flatMap((d) => agents.map((a) => d.by[a] ?? 0)),
  );
  const cell = Math.min(28, 640 / (days.length + agents.length));
  // Se dibuja de atrás hacia delante para que las torres de delante tapen a las de detrás.
  const cells = agents
    .flatMap((a, row) => days.map((d, col) => ({ a, d, row, col })))
    .sort((x, y) => x.col + x.row - (y.col + y.row));
  const iso = (col: number, row: number): [number, number] => [
    (col - row) * cell * 0.87 + agents.length * cell * 0.87 + 10,
    (col + row) * cell * 0.5 + cell * 3.5 + 20,
  ];

  return (
    <div className={c.pair}>
      <section className={c.panel} aria-labelledby="usage-days">
        <div className={c.head}>
          <h3 id="usage-days" className={s.h3}>
            {bars.step === 1 ? t("Tokens por día") : t("Tokens por semana")}
          </h3>
        </div>
        <TokensByDay
          days={bars.days}
          agents={bars.agents}
          step={bars.step}
          now={now}
        />
      </section>

      <section className={c.panel} aria-labelledby="usage-activity">
        <div className={c.head}>
          <h3 id="usage-activity" className={s.h3}>
            {t("Actividad")}
          </h3>
          <span className={c.toggle} role="group" aria-label={t("Vista")}>
            <button
              type="button"
              className={cx(c.tBtn, mode === "skyline" && c.tOn)}
              aria-pressed={mode === "skyline"}
              onClick={() => setMode("skyline")}
            >
              {t("En 3D")}
            </button>
            <button
              type="button"
              className={cx(c.tBtn, mode === "grid" && c.tOn)}
              aria-pressed={mode === "grid"}
              onClick={() => setMode("grid")}
            >
              {t("Cuadrícula")}
            </button>
          </span>
        </div>
        {mode === "skyline" ? (
          <svg
            className={c.sky}
            viewBox={`0 0 ${(days.length + agents.length) * cell * 0.87 + 20} ${(days.length + agents.length) * cell * 0.5 + cell * 3.5 + 30}`}
            role="img"
            aria-label={t("Actividad de cada agente por día")}
          >
            {cells.map(({ a, d, row, col }) => {
              const v = d.by[a] ?? 0;
              const h = v ? 4 + (v / peak) * cell * 3.5 : 1.5;
              const [x, y] = iso(col, row);
              const w = cell * 0.87 * 0.8;
              const hh = cell * 0.5 * 0.8;
              const color = v ? look(a).color : "var(--border)";
              return (
                <g key={`${a}-${d.day}`}>
                  {v > 0 && (
                    <title>{`${look(a).name} · ${columnLabel(d.day, step, now)} · ${compactTokens(v)}`}</title>
                  )}
                  <polygon
                    points={`${x - w},${y} ${x},${y + hh} ${x},${y + hh - h} ${x - w},${y - h}`}
                    fill={color}
                    className={c.left}
                  />
                  <polygon
                    points={`${x},${y + hh} ${x + w},${y} ${x + w},${y - h} ${x},${y + hh - h}`}
                    fill={color}
                    className={c.right}
                  />
                  <polygon
                    points={`${x - w},${y - h} ${x},${y + hh - h} ${x + w},${y - h} ${x},${y - hh - h}`}
                    fill={color}
                  />
                </g>
              );
            })}
          </svg>
        ) : (
          <div
            className={c.grid}
            style={{
              gridTemplateColumns: `90px repeat(${days.length}, minmax(0, 1fr))`,
            }}
            role="table"
            aria-label={t("Actividad de cada agente por día")}
          >
            {agents.map((a) => (
              <div key={a} className={c.gridRow} role="row">
                <span className={c.gridName} role="rowheader">
                  {look(a).name}
                </span>
                {days.map((d) => {
                  const v = d.by[a] ?? 0;
                  return (
                    <span
                      key={d.day}
                      role="cell"
                      className={c.cellBox}
                      title={`${look(a).name} · ${columnLabel(d.day, step, now)} · ${compactTokens(v)}`}
                      style={{
                        background: v
                          ? `color-mix(in srgb, ${look(a).color} ${Math.round(20 + (v / peak) * 80)}%, transparent)`
                          : undefined,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        )}
        <ul className={s.legend}>
          {agents.map((a) => (
            <li key={a}>
              <span
                className={c.swatch}
                style={{ background: look(a).color }}
                aria-hidden="true"
              />
              {look(a).name}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
