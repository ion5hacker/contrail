import { describe, expect, it } from "vitest";
import type { Flight } from "../data/flights";
import {
  applyFilters,
  claimDeadline,
  countdown,
  depUtc,
  groupFlights,
  needsMiles,
  nextFlight,
} from "./flights";

let n = 0;
const fl = (p: Partial<Flight>): Flight =>
  ({
    id: `f${++n}`,
    owner_id: "u",
    booking_id: null,
    dep_iata: "SVO",
    arr_iata: "NRT",
    dep_local: "2026-01-01T10:00:00",
    arr_local: null,
    dep_tz: "Europe/Moscow",
    arr_tz: "Asia/Tokyo",
    marketing_airline: "SU",
    marketing_flight_no: "260",
    operating_airline: null,
    operating_flight_no: null,
    cabin: "economy",
    fare_class: null,
    seat: null,
    aircraft: null,
    status: "flown",
    distance_km: 7500,
    duration_min: null,
    notes: null,
    miles_status: "none",
    miles_amount: null,
    loyalty_program_id: null,
    created_at: "",
    updated_at: "",
    companion_ids: [],
    ...p,
  }) as Flight;

const NOW = Date.UTC(2026, 11, 8, 12, 0);
const list = [
  fl({ dep_local: "2025-05-01T08:00:00", marketing_airline: "JL", companion_ids: ["c1"] }),
  fl({ dep_local: "2026-03-01T08:00:00", miles_status: "not_claimed" }),
  fl({ dep_local: "2026-12-20T08:00:00", status: "planned" }),
  fl({ dep_local: "2026-12-10T08:00:00", status: "planned" }),
  fl({ dep_local: "2026-12-09T08:00:00", status: "cancelled" }),
  fl({ dep_local: "2026-06-01T08:00:00", status: "cancelled", distance_km: 100 }),
];

describe("flights", () => {
  it("dep time respects time zone", () => {
    expect(new Date(depUtc(list[0] as Flight)).toISOString()).toBe("2025-05-01T05:00:00.000Z");
  });
  it("groups upcoming and past by year", () => {
    const g = groupFlights(list, NOW);
    expect(g.upcoming.map((f) => f.dep_local.slice(0, 10))).toEqual([
      "2026-12-09",
      "2026-12-10",
      "2026-12-20",
    ]);
    expect(g.years.map((y) => [y.year, y.count, y.km])).toEqual([
      [2026, 1, 7500],
      [2025, 1, 7500],
    ]);
  });
  it("next flight skips cancelled", () => {
    expect(nextFlight(list, NOW)?.dep_local).toBe("2026-12-10T08:00:00");
    expect(nextFlight([], NOW)).toBeUndefined();
  });
  it("countdown", () => {
    expect(countdown(((2 * 24 + 3) * 60 + 5) * 60000 + 999)).toEqual({
      days: 2,
      hours: 3,
      minutes: 5,
    });
    expect(countdown(-5)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
  it("filters", () => {
    expect(applyFilters(list, { year: 2025 }, "", NOW)).toHaveLength(1);
    expect(applyFilters(list, { airline: "JL" }, "", NOW)).toHaveLength(1);
    expect(applyFilters(list, { companion: "c1" }, "", NOW)).toHaveLength(1);
    expect(applyFilters(list, { miles: "todo" }, "", NOW)).toHaveLength(1);
    expect(applyFilters(list, {}, "su260", NOW)).toHaveLength(5);
    expect(applyFilters(list, {}, "токио", NOW, () => "Москва Токио")).toHaveLength(6);
  });
  it("miles", () => {
    expect(list.filter((f) => needsMiles(f, NOW))).toHaveLength(1);
    const f = list[1] as Flight;
    expect(claimDeadline(f, 180)).toBe(depUtc(f) + 180 * 86400000);
    expect(claimDeadline(f, undefined)).toBeUndefined();
  });
});
