import { describe, expect, it } from "vitest";
import { countryName, formatDate, formatDuration, m } from "./i18n";

describe("i18n", () => {
  it("Russian plurals", () => {
    const f = (n: number) => m.flightsCount({ count: n }, { locale: "ru" });
    expect([1, 2, 5, 11, 21, 22, 25, 111].map(f)).toEqual([
      "1 перелёт",
      "2 перелёта",
      "5 перелётов",
      "11 перелётов",
      "21 перелёт",
      "22 перелёта",
      "25 перелётов",
      "111 перелётов",
    ]);
    expect(m.flightsCount({ count: 1 }, { locale: "en" })).toBe("1 flight");
    expect(m.flightsCount({ count: 3 }, { locale: "ja" })).toBe("3便");
    expect(m.statsAirlines({ count: 1 }, { locale: "en" })).toBe("airline");
    expect(m.statsAirlines({ count: 3 }, { locale: "ru" })).toBe("авиакомпании");
    expect(m.statsCountries({ count: 5 }, { locale: "ru" })).toBe("стран");
  });
  it("every message exists in every locale", () => {
    for (const l of ["ru", "en", "ja"] as const) expect(m.signIn({}, { locale: l })).toBeTruthy();
  });
  it("dates", () => {
    const d = "2026-12-08T12:00:00Z";
    expect(formatDate(d, { dateStyle: "long", timeZone: "UTC" }, "ja")).toBe("2026年12月8日");
    expect(formatDate(d, { dateStyle: "long", timeZone: "UTC" }, "ru")).toBe("8 декабря 2026 г.");
  });
  it("countries and durations", () => {
    expect(countryName("JP", "ru")).toBe("Япония");
    expect(countryName("JP", "ja")).toBe("日本");
    expect(formatDuration(765, "ru")).toBe("12 ч 45 мин");
    expect(formatDuration(765, "ja")).toBe("12時間45分");
    expect(formatDuration(40, "en")).toBe("40m");
  });
});
