import { describe, expect, it } from "vitest";
import type { Flight } from "../data/flights";
import { airports } from "./parser/testRef";
import { inRange, periodRange } from "./period";
import {
  awaitingCredit,
  byMonth,
  byYear,
  co2Kg,
  EARTH_KM,
  estimateMinutes,
  flagEmoji,
  milesByProgram,
  milesTodo,
  passport,
  reviewYears,
  selectLegs,
  summarize,
  toLeg,
  yearReview,
} from "./stats";

const ap = airports.get;
let n = 0;
const fl = (dep: string, arr: string, local: string, p: Partial<Flight> = {}): Flight =>
  ({
    id: `f${++n}`,
    dep_iata: dep,
    arr_iata: arr,
    dep_local: local,
    dep_tz: ap(dep)?.tz ?? null,
    arr_tz: ap(arr)?.tz ?? null,
    arr_local: null,
    marketing_airline: "SU",
    marketing_flight_no: "1",
    operating_airline: null,
    status: "flown",
    cabin: "economy",
    distance_km: null,
    duration_min: null,
    miles_status: "none",
    miles_amount: null,
    loyalty_program_id: null,
    companion_ids: [],
    ...p,
  }) as Flight;

const NOW = Date.UTC(2026, 11, 9, 12);
const log = [
  fl("SVO", "HND", "2024-03-01T10:00", {
    operating_airline: "JL",
    distance_km: 7500,
    duration_min: 570,
  }),
  fl("HND", "SVO", "2024-03-10T10:00", {
    distance_km: 7500,
    companion_ids: ["c1"],
    cabin: "business",
  }),
  fl("SVO", "LED", "2025-07-01T10:00", {
    distance_km: 600,
    duration_min: 80,
    companion_ids: ["c1", "c2"],
  }),
  fl("LED", "IST", "2026-02-01T10:00", { marketing_airline: "TK", duration_min: 210 }),
  fl("IST", "JFK", "2026-12-20T10:00", { marketing_airline: "TK", status: "planned" }),
  fl("SVO", "JFK", "2026-05-05T10:00", { status: "cancelled", distance_km: 7500 }),
  fl("SVO", "IST", "2019-01-01T10:00", {
    marketing_airline: "PC",
    distance_km: 1750,
    duration_min: 210,
  }),
  fl("IST", "SVO", "2026-03-01T10:00", { distance_km: 1750, duration_min: 200 }),
  // прошлый рейс, не отмеченный «выполнен», — всё равно считается
  fl("LED", "SVO", "2026-11-01T10:00", { status: "planned", distance_km: 600, duration_min: 75 }),
];
const all = selectLegs(log, {}, ap, NOW);
const ids = (legs: { f: Flight }[]) => legs.map((l) => l.f.id);
const id = (i: number) => log[i]?.id;

describe("period", () => {
  it("year preset and range check", () => {
    const r = periodRange({ preset: "year", year: 2024 }, "2026-12-09");
    expect(r).toEqual({ from: "2024-01-01", to: "2024-12-31" });
    expect(periodRange({ preset: "year" }, "2026-12-09")).toEqual({});
    expect(inRange("2024-12-31T23:30", r)).toBe(true);
    expect(inRange("2025-01-01T00:10", r)).toBe(false);
    expect(inRange("2020-01-01T00:10", {})).toBe(true);
  });
});

describe("legs", () => {
  it("keeps past non-cancelled flights in period, ascending; counts upcoming", () => {
    expect(all.legs).toHaveLength(7);
    expect(all.upcoming).toBe(1);
    expect(ids(all.legs)[0]).toBe(id(6));
    const y2026 = selectLegs(log, { from: "2026-01-01", to: "2026-12-31" }, ap, NOW);
    expect(ids(y2026.legs)).toEqual([id(3), id(7), id(8)]);
    expect(y2026.upcoming).toBe(1);
  });
  it("computes distance from coordinates and estimates missing duration", () => {
    const led = toLeg(log[3] as Flight, ap);
    expect(led.km).toBeGreaterThan(2000);
    expect(led.km).toBeLessThan(2300);
    expect(led.estimated).toBe(false);
    const hnd = toLeg(log[1] as Flight, ap);
    expect(hnd.min).toBe(estimateMinutes(7500));
    expect(hnd.estimated).toBe(true);
    expect(estimateMinutes(800)).toBe(90);
    expect(estimateMinutes(0)).toBe(0);
  });
});

describe("summary", () => {
  const s = summarize(all.legs);
  const ledIst = toLeg(log[3] as Flight, ap).km;
  it("totals", () => {
    expect(s.flights).toBe(7);
    expect(s.km).toBe(7500 * 2 + 600 * 2 + 1750 * 2 + ledIst);
    expect(s.minutes).toBe(570 + estimateMinutes(7500) + 80 + 210 + 210 + 200 + 75);
    expect(s.estimated).toBe(true);
    expect(s.airports).toBe(4);
    expect(s.countries).toBe(3);
    expect(s.airlines).toBe(4); // JL (выполняла), SU, TK, PC
    expect(s.routes).toBe(4);
    expect(s.aroundEarth).toBeCloseTo(s.km / EARTH_KM);
    expect(s.moonPct).toBeCloseTo((s.km / 384400) * 100);
  });
  it("records and frequent route", () => {
    expect(s.longest?.f.id).toBe(id(0));
    expect(s.shortest?.f.id).toBe(id(2));
    // три маршрута по 2 рейса — выигрывает самый длинный, направление не важно
    expect(s.topRoute).toEqual({ a: "HND", b: "SVO", count: 2, km: 7500 });
  });
  it("tops and cabins", () => {
    expect(s.topAirports).toEqual([
      { key: "SVO", count: 6 },
      { key: "IST", count: 3 },
      { key: "LED", count: 3 },
      { key: "HND", count: 2 },
    ]);
    expect(s.topAirlines[0]).toEqual({ key: "SU", count: 4 });
    expect(s.topCompanions).toEqual([
      { key: "c1", count: 2 },
      { key: "c2", count: 1 },
    ]);
    expect(s.cabins).toEqual([
      { key: "economy", count: 6 },
      { key: "business", count: 1 },
    ]);
  });
  it("empty", () => {
    const e = summarize([]);
    expect(e.flights).toBe(0);
    expect(e.longest).toBeUndefined();
    expect(e.topRoute).toBeUndefined();
    expect(e.co2Kg).toBe(0);
  });
});

describe("co2", () => {
  it("depends on distance band and cabin", () => {
    expect(co2Kg(500, "economy")).toBeCloseTo(500 * 1.08 * 0.14);
    expect(co2Kg(1000, "economy")).toBeCloseTo(97.2);
    expect(co2Kg(1000, "business")).toBeCloseTo(97.2 * 1.5);
    expect(co2Kg(5000, "business")).toBeCloseTo(5000 * 1.08 * 0.1 * 2.9);
    expect(co2Kg(5000, "weird")).toBeCloseTo(co2Kg(5000, "economy"));
    expect(co2Kg(0, "first")).toBe(0);
  });
});

describe("time series", () => {
  it("by year is continuous", () => {
    const ys = byYear(all.legs);
    expect(ys.map((b) => b.key)).toEqual([2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(ys.map((b) => b.flights)).toEqual([1, 0, 0, 0, 0, 2, 1, 3]);
    expect(ys[5]?.km).toBe(15000);
    expect(byYear([])).toEqual([]);
  });
  it("by month of one year", () => {
    const ms = byMonth(all.legs, 2026);
    expect(ms).toHaveLength(12);
    expect(ms.map((b) => b.flights)).toEqual([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  });
});

describe("passport", () => {
  it("orders countries by first visit across the whole log", () => {
    const p = passport(all.legs, all.legs);
    expect(p.map((c) => c.country)).toEqual(["RU", "TR", "JP"]);
    expect(p[0]?.flights).toBe(7);
    expect(p[0]?.airports).toEqual(["LED", "SVO"]);
    expect(p[1]?.flights).toBe(3);
    expect(p[2]?.first.id).toBe(id(0));
  });
  it("marks countries first visited inside the period", () => {
    const y2024 = selectLegs(log, { from: "2024-01-01", to: "2024-12-31" }, ap, NOW).legs;
    const p = passport(y2024, all.legs);
    expect(p.map((c) => [c.country, c.isNew])).toEqual([
      ["RU", false],
      ["JP", true],
    ]);
  });
  it("flags", () => {
    expect(flagEmoji("JP")).toBe("🇯🇵");
    expect(flagEmoji("ru")).toBe("🇷🇺");
    expect(flagEmoji("X1")).toBe("🏳️");
  });
});

describe("year review", () => {
  it("collects the year", () => {
    expect(reviewYears(all.legs)).toEqual([2026, 2025, 2024, 2019]);
    const r = yearReview(all.legs, 2024);
    expect(r.summary.flights).toBe(2);
    expect(r.busiestMonth).toMatchObject({ key: 3, flights: 2 });
    expect(r.newCountries.map((c) => c.country)).toEqual(["JP"]);
    expect(r.first?.f.id).toBe(id(0));
    expect(r.last?.f.id).toBe(id(1));
    const r26 = yearReview(all.legs, 2026);
    expect(r26.newCountries).toEqual([]);
    expect(r26.countries.map((c) => c.country)).toEqual(["RU", "TR"]);
    expect(yearReview(all.legs, 2030).busiestMonth).toBeUndefined();
  });
});

describe("miles", () => {
  const programs = [
    { id: "p1", claim_window_days: 180 },
    { id: "p2", claim_window_days: 30 },
  ];
  const mk = (local: string, p: Partial<Flight>) => fl("SVO", "LED", local, p);
  const m1 = mk("2026-11-01T10:00", { miles_status: "not_claimed", loyalty_program_id: "p1" });
  const m2 = mk("2026-10-01T10:00", { miles_status: "not_claimed", loyalty_program_id: "p2" });
  const m3 = mk("2026-09-01T10:00", { miles_status: "not_claimed" });
  const m4 = mk("2026-08-01T10:00", {
    miles_status: "claimed",
    loyalty_program_id: "p1",
    miles_amount: 1200,
  });
  const m5 = mk("2026-07-01T10:00", {
    miles_status: "credited",
    loyalty_program_id: "p1",
    miles_amount: 3000,
  });
  const m6 = mk("2026-06-01T10:00", {
    miles_status: "credited",
    loyalty_program_id: "p2",
    miles_amount: 500,
  });
  const m7 = mk("2026-12-30T10:00", { miles_status: "not_claimed", loyalty_program_id: "p1" });
  const m8 = mk("2026-05-01T10:00", {
    miles_status: "credited",
    miles_amount: 999,
    status: "cancelled",
  });
  const m9 = mk("2026-04-01T10:00", {
    miles_status: "credited",
    miles_amount: 100,
    loyalty_program_id: "gone",
  });
  const list = [m1, m2, m3, m4, m5, m6, m7, m8, m9];

  it("totals by program", () => {
    expect(milesByProgram(list, programs, NOW)).toEqual([
      { id: "p1", credited: 3000, pending: 1200, pendingFlights: 1, todo: 1 },
      { id: "p2", credited: 500, pending: 0, pendingFlights: 0, todo: 1 },
      { id: null, credited: 100, pending: 0, pendingFlights: 0, todo: 1 },
    ]);
    expect(milesByProgram([], programs, NOW).map((t) => t.id)).toEqual(["p1", "p2"]);
  });
  it("todo list: overdue first, then nearest deadline, no deadline last", () => {
    const t = milesTodo(list, programs, NOW);
    expect(t.map((x) => x.f.id)).toEqual([m2.id, m1.id, m3.id]);
    expect(t[0]?.overdue).toBe(true);
    expect(t[0]?.daysLeft).toBeLessThan(0);
    expect(t[1]?.overdue).toBe(false);
    // 1 ноября + 180 дней = 30 апреля 2027
    expect(new Date(t[1]?.deadline ?? 0).toISOString().slice(0, 10)).toBe("2027-04-30");
    expect(t[2]?.deadline).toBeUndefined();
  });
  it("awaiting credit", () => {
    expect(awaitingCredit(list).map((f) => f.id)).toEqual([m4.id]);
  });
});
