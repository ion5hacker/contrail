import { describe, expect, it } from "vitest";
import type { Flight } from "../data/flights";
import { ACHIEVEMENT_IDS, achievements, continentOf, sortAchievements } from "./achievements";
import { airports } from "./parser/testRef";
import { selectLegs } from "./stats";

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

const NOW = Date.UTC(2026, 11, 14);
const run = (list: Flight[]) =>
  new Map(achievements(selectLegs(list, {}, ap, NOW).legs).map((a) => [a.id, a]));

describe("continentOf", () => {
  it("по стране и по долготе для России и Турции", () => {
    const c = (iata: string) => continentOf(ap(iata) as never);
    expect(c("SVO")).toBe("EU");
    expect(c("OVB")).toBe("AS");
    expect(c("IST")).toBe("EU");
    expect(c("SAW")).toBe("AS");
    expect(c("AYT")).toBe("AS");
    expect(c("NRT")).toBe("AS");
    expect(c("JFK")).toBe("NA");
    expect(c("GRU")).toBe("SA");
    expect(c("SYD")).toBe("OC");
    expect(c("JNB")).toBe("AF");
  });
});

describe("achievements", () => {
  it("пустой журнал — ничего не получено, порядок и ids стабильны", () => {
    const list = achievements([]);
    expect(list.map((a) => a.id)).toEqual(ACHIEVEMENT_IDS);
    expect(list.every((a) => !a.unlockedBy && a.value === 0)).toBe(true);
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENT_IDS.length);
  });

  it("открываются на нужном рейсе, в порядке вылета", () => {
    const a = fl("SVO", "LED", "2024-01-05T23:30:00");
    const b = fl("LED", "SVO", "2024-01-10T10:00:00", { companion_ids: ["c1"] });
    const c = fl("SVO", "NRT", "2024-02-01T12:00:00", { cabin: "business" });
    const d = fl("NRT", "SYD", "2024-03-01T12:00:00", { cabin: "first", operating_airline: "JL" });
    const future = fl("SYD", "JNB", "2027-01-01T10:00:00");
    const cancelled = fl("SYD", "GRU", "2024-04-01T10:00:00", { status: "cancelled" });
    // вход не отсортирован
    const r = run([d, future, b, cancelled, a, c]);
    expect(r.get("firstFlight")?.unlockedBy?.f.id).toBe(a.id);
    expect(r.get("redeye")?.unlockedBy?.f.id).toBe(a.id);
    expect(r.get("together")?.unlockedBy?.f.id).toBe(b.id);
    expect(r.get("transcon")?.unlockedBy?.f.id).toBe(c.id);
    expect(r.get("business")?.unlockedBy?.f.id).toBe(c.id);
    expect(r.get("longHaul")?.unlockedBy?.f.id).toBe(c.id);
    expect(r.get("equator")?.unlockedBy?.f.id).toBe(d.id);
    expect(r.get("firstClass")?.unlockedBy?.f.id).toBe(d.id);
    expect(r.get("continents3")?.unlockedBy?.f.id).toBe(d.id);
    expect(r.get("km10k")?.unlockedBy?.f.id).toBe(d.id);
    // не получены: прогресс ограничен целью
    expect(r.get("ultraLong")?.unlockedBy).toBeUndefined();
    expect(r.get("flights10")?.value).toBe(4);
    expect(r.get("countries5")?.value).toBe(3);
    expect(r.get("continents6")?.value).toBe(3);
  });

  it("рейсы за день, за год и одной авиакомпанией", () => {
    const day = ["08", "12", "18"].map((h) => fl("SVO", "LED", `2025-05-05T${h}:00:00`));
    const year = Array.from({ length: 9 }, (_, i) =>
      fl("LED", "SVO", `2025-${String(i + 2).padStart(2, "0")}-15T10:00:00`),
    );
    const r = run([...day, ...year]);
    expect(r.get("day3")?.unlockedBy?.f.id).toBe(day[2]?.id);
    expect(r.get("year12")?.unlockedBy?.f.id).toBe(year[8]?.id);
    expect(r.get("loyal")?.unlockedBy).toBeDefined();
    expect(r.get("flights10")?.unlockedBy).toBeDefined();
    expect(r.get("airlines10")?.value).toBe(1);
  });

  it("сортировка: новые полученные сверху, затем ближние к цели", () => {
    const r = run([
      fl("SVO", "LED", "2024-01-05T10:00:00"),
      fl("SVO", "NRT", "2024-02-01T12:00:00", { cabin: "business" }),
    ]);
    const sorted = sortAchievements([...r.values()]);
    expect(sorted[0]?.unlockedBy?.f.dep_local).toBe("2024-02-01T12:00:00");
    const firstLocked = sorted.findIndex((a) => !a.unlockedBy);
    expect(sorted.slice(firstLocked).every((a) => !a.unlockedBy)).toBe(true);
    const ratios = sorted.slice(firstLocked).map((a) => a.value / a.target);
    expect(ratios).toEqual([...ratios].sort((x, y) => y - x));
  });
});
