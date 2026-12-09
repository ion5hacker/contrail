// Лёгкие собственные графики (SVG + HTML) по правилам dataviz: тонкие метки, скруглённый конец,
// подписи выборочно, касание/фокус — подсказка, у каждого графика есть табличный вид.
import type { ReactNode } from "react";
import { useState } from "react";
import { m } from "../lib/i18n";

export type Column = {
  key: string;
  /** Подпись под столбцом (коротко). */
  axis: string;
  value: number;
  /** Заголовок подсказки и строки таблицы. */
  title: string;
  /** Значение текстом (подсказка, подпись, таблица). */
  text: string;
  /** Доп. строка подсказки и таблицы. */
  detail?: string;
};

const W = 340;
const H = 150;
const TOP = 18;
const BASE = H - 20;

/** Столбик с скруглённым верхом и прямым основанием. */
function colPath(x: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  const y = BASE - h;
  return `M${x},${BASE}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${BASE}Z`;
}

/** Столбчатый график одной серии: подписаны максимум и выбранный столбец. */
export function ColumnChart({ data, label }: { data: Column[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const n = data.length;
  if (!n) return null;
  const max = Math.max(...data.map((d) => d.value), 0);
  const slot = W / n;
  const bw = Math.min(24, slot * 0.62);
  const maxIdx = data.findIndex((d) => d.value === max && max > 0);
  const every = n > 14 ? Math.ceil(n / 10) : 1;
  const tip = active !== null ? data[active] : undefined;
  return (
    <figure className="relative" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full overflow-visible" aria-hidden="true">
        <line x1={0} x2={W} y1={BASE + 0.5} y2={BASE + 0.5} stroke="var(--border)" />
        {data.map((d, i) => {
          const h = max ? ((BASE - TOP) * d.value) / max : 0;
          const x = i * slot + (slot - bw) / 2;
          const show = (i === maxIdx && active === null) || i === active;
          return (
            <g key={d.key}>
              {h > 0 && (
                <path
                  d={colPath(x, bw, Math.max(h, 2))}
                  fill="var(--series-1)"
                  opacity={active === null || active === i ? 1 : 0.45}
                />
              )}
              {show && d.value > 0 && (
                <text
                  x={x + bw / 2}
                  y={BASE - h - 5}
                  textAnchor="middle"
                  className="fill-fg text-[11px] font-semibold"
                >
                  {d.text}
                </text>
              )}
              {i % every === 0 && (
                <text
                  x={i * slot + slot / 2}
                  y={H - 4}
                  textAnchor="middle"
                  className="fill-muted text-[10px] tabular-nums"
                >
                  {d.axis}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {/* зоны касания — на всю высоту столбца, шире самой метки */}
      <div className="absolute inset-0 flex">
        {data.map((d, i) => (
          <button
            key={d.key}
            type="button"
            className="h-full min-w-0 flex-1 rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
            aria-label={`${d.title}: ${d.text}${d.detail ? `, ${d.detail}` : ""}`}
            aria-pressed={active === i}
            onClick={() => setActive(active === i ? null : i)}
          />
        ))}
      </div>
      {tip && active !== null && (
        <div
          className="pointer-events-none absolute top-0 z-[2] -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-bg2 px-2.5 py-1.5 text-center text-xs whitespace-nowrap shadow-card"
          style={{ left: `${Math.min(85, Math.max(15, ((active + 0.5) / n) * 100))}%` }}
        >
          <div className="text-sm font-semibold">{tip.text}</div>
          <div className="text-muted">
            {tip.title}
            {tip.detail ? ` · ${tip.detail}` : ""}
          </div>
        </div>
      )}
      <TableView
        head={[label, ""]}
        rows={data.map((d) => [d.title, [d.text, d.detail].filter(Boolean).join(" · ")])}
      />
    </figure>
  );
}

/** Табличный двойник графика (свёрнут). */
export function TableView({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer py-1 text-xs text-muted">{m.asTable()}</summary>
      <table className="mt-1 w-full">
        <thead className="sr-only">
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: строки статичны
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => (
                <td
                  // biome-ignore lint/suspicious/noArrayIndexKey: столбцы статичны
                  key={j}
                  className={`py-1.5 ${j ? "text-right tabular-nums" : "text-muted"}`}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export type BarRow = {
  key: string;
  label: ReactNode;
  sub?: ReactNode;
  value: number;
  text: string;
  /** Обёртка строки (ссылка), если строка кликабельна. */
  wrap?: (children: ReactNode) => ReactNode;
};

/** Ранжированный список с горизонтальными полосами: одно число на конце полосы. */
export function BarList({ rows }: { rows: BarRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => {
        const body = (
          <>
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{r.label}</span>
              {r.sub && <span className="shrink-0 truncate text-xs text-muted">{r.sub}</span>}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 min-w-0 flex-1">
                <div
                  className="h-2 rounded-r-full"
                  style={{
                    width: `${Math.max(2, (r.value / max) * 100)}%`,
                    background: "var(--series-1)",
                  }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums">
                {r.text}
              </span>
            </div>
          </>
        );
        return <li key={r.key}>{r.wrap ? r.wrap(body) : body}</li>;
      })}
    </ul>
  );
}

/** Доля от целого: заливка — серия, дорожка — светлый шаг той же шкалы. */
export function Meter({ ratio, label }: { ratio: number; label: string }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    // biome-ignore lint/a11y/useSemanticElements: <meter> в Safari не стилизуется под дорожку той же шкалы
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-2 w-full overflow-hidden rounded-full"
      style={{ background: "var(--meter-track)" }}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${pct}%`, background: "var(--series-1)" }}
      />
    </div>
  );
}

export const SLOT_COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
];

/** Тонкая полоса «целое из частей» без текста — цифры в строках под ней. */
export function SegmentedBar({
  parts,
  label,
}: {
  parts: { key: string; value: number; color: string }[];
  label: string;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div role="img" aria-label={label} className="flex h-2 w-full gap-[2px]">
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <div
            key={p.key}
            className="h-full rounded-full"
            style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
          />
        ))}
    </div>
  );
}
