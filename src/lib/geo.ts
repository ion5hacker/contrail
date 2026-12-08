// География и время: расстояние по дуге большого круга, длительность с учётом часовых поясов.
export const KM_PER_MI = 1.609344;
const R = 6371.0088; // средний радиус Земли, км

export type LatLon = { lat: number; lon: number };
export type DistanceUnit = "km" | "mi";

const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Смещение пояса tz относительно UTC (минуты) в момент utcMs. */
export function tzOffsetMinutes(tz: string, utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/** Местное время «YYYY-MM-DDTHH:mm» в поясе tz → момент UTC (мс). */
export function zonedToUtc(local: string, tz: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error(`Bad local time: ${local}`);
  const [, y, mo, d, h, mi] = m.map(Number) as number[];
  const wall = Date.UTC(y as number, (mo as number) - 1, d, h, mi);
  // Две итерации — корректно и около переходов на летнее время.
  let utc = wall - tzOffsetMinutes(tz, wall) * 60000;
  utc = wall - tzOffsetMinutes(tz, utc) * 60000;
  return utc;
}

/** Длительность полёта в минутах по местным временам вылета и прилёта. */
export function flightMinutes(dep: string, depTz: string, arr: string, arrTz: string): number {
  return Math.round((zonedToUtc(arr, arrTz) - zonedToUtc(dep, depTz)) / 60000);
}

/** Разница календарных дат прилёта и вылета (+1, −1…) — для пометки «+1» у времени. */
export function dayShift(dep: string, arr: string): number {
  const day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((day(arr) - day(dep)) / 86400000);
}

export function formatDistance(km: number, unit: DistanceUnit, locale: string): string {
  const value = unit === "mi" ? km / KM_PER_MI : km;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: unit === "mi" ? "mile" : "kilometer",
    maximumFractionDigits: 0,
  }).format(value);
}

/** Точки дуги большого круга между a и b (n отрезков). Долготы «развёрнуты» без скачка через 180°. */
export function greatCircle(a: LatLon, b: LatLon, n = 64): LatLon[] {
  const toV = (p: LatLon) => {
    const la = rad(p.lat);
    const lo = rad(p.lon);
    return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)] as const;
  };
  const va = toV(a);
  const vb = toV(b);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const w = Math.acos(dot);
  const pts: LatLon[] = [];
  let prevLon = a.lon;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const k1 = w ? Math.sin((1 - t) * w) / Math.sin(w) : 1 - t;
    const k2 = w ? Math.sin(t * w) / Math.sin(w) : t;
    const x = k1 * va[0] + k2 * vb[0];
    const y = k1 * va[1] + k2 * vb[1];
    const z = k1 * va[2] + k2 * vb[2];
    let lon = (Math.atan2(y, x) * 180) / Math.PI;
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    prevLon = lon;
    pts.push({ lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lon });
  }
  return pts;
}
