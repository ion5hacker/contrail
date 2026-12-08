import { describe, expect, it } from "vitest";
import {
  dayShift,
  flightMinutes,
  formatDistance,
  greatCircle,
  haversineKm,
  zonedToUtc,
} from "./geo";

const SVO = { lat: 55.9726, lon: 37.4146 };
const NRT = { lat: 35.7647, lon: 140.3864 };
const JFK = { lat: 40.6398, lon: -73.7789 };
const LHR = { lat: 51.47, lon: -0.4543 };

describe("haversine", () => {
  it("known distances", () => {
    expect(haversineKm(JFK, LHR)).toBeCloseTo(5540, -1);
    expect(haversineKm(SVO, NRT)).toBeCloseTo(7530, -2);
    expect(haversineKm(NRT, NRT)).toBe(0);
  });
  it("symmetric", () => {
    expect(haversineKm(SVO, JFK)).toBeCloseTo(haversineKm(JFK, SVO), 6);
  });
});

describe("time zones", () => {
  it("local → UTC", () => {
    expect(new Date(zonedToUtc("2026-12-08T10:00", "Asia/Tokyo")).toISOString()).toBe(
      "2026-12-08T01:00:00.000Z",
    );
    expect(new Date(zonedToUtc("2026-07-01T12:00", "America/New_York")).toISOString()).toBe(
      "2026-07-01T16:00:00.000Z",
    );
  });
  it("flight across date line and day change", () => {
    // NRT 17:00 (UTC+9) → JFK 16:45 (UTC−5) того же дня: 13 ч 45 мин в воздухе
    expect(
      flightMinutes("2026-12-08T17:00", "Asia/Tokyo", "2026-12-08T16:45", "America/New_York"),
    ).toBe(13 * 60 + 45);
    // SVO 19:30 → NRT 10:45 следующего дня
    expect(
      flightMinutes("2026-12-08T19:30", "Europe/Moscow", "2026-12-09T10:45", "Asia/Tokyo"),
    ).toBe(9 * 60 + 15);
    expect(dayShift("2026-12-08T19:30", "2026-12-09T10:45")).toBe(1);
    expect(dayShift("2026-12-31T23:00", "2027-01-01T01:00")).toBe(1);
  });
  it("handles DST transition", () => {
    // 8 марта 2026 в Нью-Йорке часы переводят вперёд в 02:00
    expect(
      flightMinutes("2026-03-08T01:00", "America/New_York", "2026-03-08T04:00", "America/New_York"),
    ).toBe(120);
  });
});

describe("formatDistance", () => {
  it("km and miles", () => {
    expect(formatDistance(1609.344, "mi", "en")).toBe("1,000 mi");
    expect(formatDistance(7530.4, "km", "en")).toBe("7,530 km");
    expect(formatDistance(100, "km", "ru").replace(/\s/g, " ")).toBe("100 км");
  });
});

describe("greatCircle", () => {
  it("ends at endpoints and unwraps the date line", () => {
    const p = greatCircle(NRT, JFK, 32);
    expect(p[0]?.lat).toBeCloseTo(NRT.lat, 6);
    expect(p.at(-1)?.lat).toBeCloseTo(JFK.lat, 6);
    expect(p.at(-1)?.lon).toBeCloseTo(JFK.lon + 360, 6);
    // NRT–JFK идёт через север: середина выше 60°
    expect(Math.max(...p.map((x) => x.lat))).toBeGreaterThan(60);
  });
});
