import { describe, expect, it } from "vitest";
import type { Flight } from "../data/flights";
import { LAND_MASK, LAND_STEP } from "./globe/land";
import { landDots } from "./globe/landDots";
import {
  buildScene,
  centerOf,
  colorOf,
  cumulativeStats,
  makeColoring,
  nearestPoint,
  nearestRoute,
  periodRange,
  playStepMs,
  selectFlights,
} from "./globeData";
import type { Airport } from "./reference";

const AP: Record<string, [number, number, string, string]> = {
  SVO: [55.97, 37.41, "RU", "Europe/Moscow"],
  LED: [59.8, 30.26, "RU", "Europe/Moscow"],
  HND: [35.55, 139.78, "JP", "Asia/Tokyo"],
  IST: [41.26, 28.74, "TR", "Europe/Istanbul"],
  JFK: [40.64, -73.78, "US", "America/New_York"],
};
const airport = (iata: string): Airport | undefined => {
  const a = AP[iata];
  if (!a) return undefined;
  const [lat, lon, country, tz] = a;
  return {
    iata,
    icao: "",
    name: iata,
    city: iata,
    country,
    lat,
    lon,
    tz,
    size: 2,
    nameRu: "",
    cityRu: "",
    nameJa: "",
    cityJa: "",
  };
};

let n = 0;
const fl = (dep: string, arr: string, local: string, p: Partial<Flight> = {}): Flight =>
  ({
    id: `f${++n}`,
    dep_iata: dep,
    arr_iata: arr,
    dep_local: local,
    dep_tz: AP[dep]?.[3] ?? null,
    arr_tz: AP[arr]?.[3] ?? null,
    arr_local: null,
    marketing_airline: "SU",
    marketing_flight_no: "1",
    operating_airline: null,
    status: "flown",
    distance_km: null,
    companion_ids: [],
    ...p,
  }) as Flight;

const NOW = Date.UTC(2026, 11, 9, 12);
const TODAY = "2026-12-09";
const log = [
  fl("SVO", "HND", "2024-03-01T10:00", { operating_airline: "JL" }),
  fl("HND", "SVO", "2024-03-10T10:00", { companion_ids: ["c1"] }),
  fl("SVO", "LED", "2025-07-01T10:00", { distance_km: 600 }),
  fl("LED", "IST", "2026-02-01T10:00", { marketing_airline: "TK" }),
  fl("IST", "JFK", "2026-12-20T10:00", { marketing_airline: "TK", status: "planned" }),
  fl("SVO", "JFK", "2026-05-05T10:00", { status: "cancelled" }),
  fl("SVO", "IST", "2019-01-01T10:00", { marketing_airline: "PC" }),
];

describe("globe period", () => {
  it("resolves presets", () => {
    expect(periodRange({ preset: "thisYear" }, TODAY)).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
    expect(periodRange({ preset: "lastYear" }, TODAY).from).toBe("2025-01-01");
    expect(periodRange({ preset: "all" }, TODAY)).toEqual({});
    expect(periodRange({ preset: "custom", from: "2026-05-01", to: "2026-01-01" }, TODAY)).toEqual({
      from: "2026-01-01",
      to: "2026-05-01",
    });
  });
  it("selects non-cancelled flights in period and by companion, ascending", () => {
    const all = selectFlights(log, { preset: "all" }, "", TODAY);
    expect(all.map((f) => f.dep_local.slice(0, 4))).toEqual([
      "2019",
      "2024",
      "2024",
      "2025",
      "2026",
      "2026",
    ]);
    expect(selectFlights(log, { preset: "thisYear" }, "", TODAY)).toHaveLength(2);
    expect(selectFlights(log, { preset: "all" }, "c1", TODAY)).toHaveLength(1);
    expect(
      selectFlights(log, { preset: "custom", from: "2024-03-05", to: "2025-12-31" }, "", TODAY),
    ).toHaveLength(2);
  });
});

describe("globe coloring", () => {
  it("anchors years to the newest year of the whole log, folds old ones", () => {
    const c = makeColoring(log, "year");
    const keys = log.map(c.key);
    expect(keys).toContain("≤2022");
    expect(c.slot("2026")).toBe(0);
    expect(c.slot("2024")).toBe(2);
    expect(c.slot("≤2022")).toBe(4);
    // слот зависит от года, а не от места в выборке
    expect(c.slot("2025")).toBe(1);
  });
  it("gives top-3 airlines of the log a slot, the rest are other", () => {
    const c = makeColoring(log, "airline");
    expect(c.slot("SU")).toBe(0); // 2 рейса SU (отменённый не считается)
    expect(c.slot("TK")).toBe(1);
    expect(c.key(log[0] as Flight)).toBe("JL"); // операционный перевозчик главнее
    expect(c.key(log[6] as Flight)).toBe("other");
    expect(colorOf(-1, "airline", "dark")).toMatch(/^#/);
  });
});

describe("globe scene", () => {
  const flights = selectFlights(log, { preset: "all" }, "", TODAY);
  const scene = buildScene(flights, airport, makeColoring(log, "year"), "LED", NOW);
  it("aggregates routes regardless of direction within one color", () => {
    const svoHnd = scene.routes.filter((r) => r.id.startsWith("HND-SVO"));
    expect(svoHnd).toHaveLength(1);
    expect(svoHnd[0]?.flights).toHaveLength(2);
  });
  it("counts visits, home and upcoming", () => {
    const svo = scene.points.find((p) => p.iata === "SVO");
    expect(svo?.visits).toBe(4);
    expect(scene.points.find((p) => p.home)?.iata).toBe("LED");
    expect(scene.upcoming).toBe(1);
    expect(scene.routes.find((r) => r.id.startsWith("IST-JFK"))?.upcoming).toBe(true);
  });
  it("stats count only flown flights", () => {
    expect(scene.stats.flights).toBe(5);
    expect(scene.stats.airports).toBe(4);
    expect(scene.stats.countries).toBe(3);
    expect(scene.played).toHaveLength(5);
    expect(scene.legend[0]?.key).toBe("2026");
  });
  it("cumulative stats grow monotonically", () => {
    const s = cumulativeStats(scene.played, airport);
    expect(s.map((x) => x.flights)).toEqual([1, 2, 3, 4, 5]);
    expect(s[3]?.km).toBeGreaterThan(s[2]?.km ?? 0);
    const leg = scene.played.findIndex((f) => f.distance_km === 600);
    expect((s[leg]?.km ?? 0) - (s[leg - 1]?.km ?? 0)).toBe(600);
  });
  it("orders playback appearance by first flown flight", () => {
    const first = scene.routes.reduce((a, b) => (a.firstPlay < b.firstPlay ? a : b));
    expect(first.id.startsWith("IST-SVO")).toBe(true);
  });
  it("finds nearest airport and route for taps", () => {
    expect(nearestPoint({ lat: 55.9, lon: 37.5 }, scene.points, 300)?.iata).toBe("SVO");
    expect(nearestPoint({ lat: 0, lon: 0 }, scene.points, 300)).toBeUndefined();
    // точка между Москвой и Петербургом
    expect(nearestRoute({ lat: 57.9, lon: 33.8 }, scene.routes, 200)?.id).toMatch(/^LED-SVO/);
  });
});

describe("globe helpers", () => {
  it("centers points across the antimeridian", () => {
    const c = centerOf([
      { lat: 0, lng: 179 },
      { lat: 0, lng: -179 },
    ]);
    expect(Math.abs(c?.lon ?? 0)).toBeCloseTo(180, 3);
  });
  it("keeps playback between 6 and 30 seconds", () => {
    expect(playStepMs(2) * 2).toBe(6000);
    expect(playStepMs(100) * 100).toBe(30000);
    expect(playStepMs(0)).toBe(0);
  });
  it("decodes land dots", () => {
    const d = landDots(LAND_STEP, LAND_MASK);
    const pts: [number, number][] = [];
    for (let i = 0; i < d.length; i += 2) pts.push([d[i] ?? 0, d[i + 1] ?? 0]);
    expect(pts.length).toBeGreaterThan(7000);
    const near = (lat: number, lon: number) =>
      pts.some(([a, b]) => Math.abs(a - lat) < LAND_STEP && Math.abs(b - lon) < LAND_STEP * 2);
    expect(near(55.75, 37.6)).toBe(true); // Москва
    expect(near(36, 138)).toBe(true); // Хонсю
    expect(near(0, -150)).toBe(false); // Тихий океан
  });
});
