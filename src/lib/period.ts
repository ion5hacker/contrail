// Период выборки: общий для глобуса и статистики.
import { formatLocalDate, m } from "./i18n";

export type PeriodPreset = "all" | "thisYear" | "lastYear" | "year" | "custom";
/** year — для preset "year"; from/to — даты YYYY-MM-DD включительно (для custom). */
export type Period = { preset: PeriodPreset; year?: number; from?: string; to?: string };
export type Range = { from?: string; to?: string };

const pad = (n: number) => String(n).padStart(2, "0");
/** Сегодняшняя дата устройства YYYY-MM-DD. */
export const localToday = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Границы периода (включительно) по дате «сегодня» YYYY-MM-DD. */
export function periodRange(p: Period, today: string): Range {
  const y = Number(today.slice(0, 4));
  const whole = (x: number) => ({ from: `${x}-01-01`, to: `${x}-12-31` });
  if (p.preset === "thisYear") return whole(y);
  if (p.preset === "lastYear") return whole(y - 1);
  if (p.preset === "year") return p.year ? whole(p.year) : {};
  if (p.preset === "custom") {
    const { from, to } = p;
    return from && to && from > to ? { from: to, to: from } : { from, to };
  }
  return {};
}

/** Дата (или местное время) попадает в границы периода. */
export const inRange = (local: string, r: Range) => {
  const d = local.slice(0, 10);
  return (!r.from || d >= r.from) && (!r.to || d <= r.to);
};

export function periodLabel(p: Period, today: string): string {
  const y = Number(today.slice(0, 4));
  if (p.preset === "thisYear") return String(y);
  if (p.preset === "lastYear") return String(y - 1);
  if (p.preset === "year" && p.year) return String(p.year);
  if (p.preset === "custom" && (p.from || p.to)) {
    const f = (d?: string) => (d ? formatLocalDate(d, { dateStyle: "medium" }) : "…");
    return `${f(p.from)} — ${f(p.to)}`;
  }
  return m.periodAll();
}
