import { useId } from "react";
import { greatCircle, type LatLon } from "../lib/geo";

/** Мини-карта: дуга большого круга в равнопромежуточной проекции, без 3D. */
export function RouteArc({
  from,
  to,
  fromLabel,
  toLabel,
  className = "",
}: {
  from: LatLon;
  to: LatLon;
  fromLabel: string;
  toLabel: string;
  className?: string;
}) {
  const id = useId();
  const W = 320;
  const H = 150;
  const pts = greatCircle(from, to);
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180) || 0.2;
  const minX = Math.min(...lons) * kx;
  const maxX = Math.max(...lons) * kx;
  const minY = -Math.max(...lats);
  const maxY = -Math.min(...lats);
  const pad = 28;
  const s = Math.min(
    (W - 2 * pad) / Math.max(maxX - minX, 1),
    (H - 2 * pad) / Math.max(maxY - minY, 1),
  );
  const ox = (W - (maxX - minX) * s) / 2;
  const oy = (H - (maxY - minY) * s) / 2;
  const proj = (p: LatLon) => [ox + (p.lon * kx - minX) * s, oy + (-p.lat - minY) * s] as const;
  const d = pts
    .map((p, i) => `${i ? "L" : "M"}${proj(p)[0].toFixed(1)} ${proj(p)[1].toFixed(1)}`)
    .join("");
  const [ax, ay] = proj(pts[0] as LatLon);
  const [bx, by] = proj(pts.at(-1) as LatLon);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role="img"
      aria-label={`${fromLabel} → ${toLabel}`}
    >
      <defs>
        <linearGradient id={id} x1={ax} y1={ay} x2={bx} y2={by} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1="0"
          x2={W}
          y1={H * f}
          y2={H * f}
          stroke="var(--border)"
          strokeDasharray="2 6"
        />
      ))}
      <path
        className="draw"
        d={d}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={300}
      />
      <circle cx={ax} cy={ay} r="5" fill="var(--accent)" />
      <circle cx={bx} cy={by} r="5" fill="var(--accent-2)" />
      {[
        [ax, ay, fromLabel],
        [bx, by, toLabel],
      ].map(([x, y, t]) => (
        <text
          key={t as string}
          x={x as number}
          y={(y as number) + ((y as number) > H - 24 ? -12 : 20)}
          textAnchor={(x as number) < 40 ? "start" : (x as number) > W - 40 ? "end" : "middle"}
          className="fill-current font-mono text-[12px] font-semibold"
        >
          {t}
        </text>
      ))}
    </svg>
  );
}
