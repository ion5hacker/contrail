import { describe, expect, it } from "vitest";
import {
  airlineIndex,
  airportIndex,
  airportLabel,
  norm,
  parseAirlines,
  parseAirports,
  type RawAirports,
  within1,
} from "./reference";

// Фикстура в формате public/data/airports.*.json
const raw: RawAirports = {
  tz: ["Asia/Tokyo", "Europe/Moscow", "America/New_York"],
  a: [
    [
      "HND",
      "RJTT",
      "Tokyo Haneda International Airport",
      "Tokyo",
      "JP",
      35.55,
      139.787,
      0,
      2,
      "Ханэда",
      "Токио",
      "東京国際空港",
      "東京都",
    ],
    [
      "NRT",
      "RJAA",
      "Narita International Airport",
      "Narita",
      "JP",
      35.769,
      140.389,
      0,
      2,
      "Нарита",
      "Токио",
      "成田国際空港",
      "東京都",
    ],
    [
      "SVO",
      "UUEE",
      "Sheremetyevo International Airport",
      "Moscow",
      "RU",
      55.978,
      37.387,
      1,
      2,
      "Шереметьево",
      "Москва",
      "シェレメーチエヴォ国際空港",
      "モスクワ",
    ],
    [
      "LED",
      "ULLI",
      "Pulkovo Airport",
      "St. Petersburg",
      "RU",
      59.8,
      30.263,
      1,
      2,
      "Пулково",
      "Санкт-Петербург",
      "プルコヴォ空港",
      "サンクトペテルブルク",
    ],
    [
      "JFK",
      "KJFK",
      "John F. Kennedy International Airport",
      "New York",
      "US",
      40.639,
      -73.779,
      2,
      2,
    ],
    ["NAR", "SKPN", "Puerto Nare Airport", "Puerto Nare", "CO", 6.21, -74.59, 2, 0],
  ],
};
const idx = airportIndex(parseAirports(raw));
const must = (c: string) => {
  const a = idx.get(c);
  if (!a) throw new Error(c);
  return a;
};
const codes = (q: string) => idx.search(q).map((a) => a.iata);

describe("airport search", () => {
  it("finds Narita in every language and by code", () => {
    for (const q of ["成田", "Нарита", "NRT", "Narita", "nrt", "нарита", "RJAA"])
      expect(codes(q)[0], q).toBe("NRT");
  });
  it("matches city names in ru/ja", () => {
    expect(codes("Токио")).toEqual(expect.arrayContaining(["HND", "NRT"]));
    expect(codes("モスクワ")[0]).toBe("SVO");
    expect(codes("питер")[0]).toBe("LED"); // опечатка к «Петербург»
    expect(codes("Санкт")[0]).toBe("LED");
  });
  it("tolerates ё/е, diacritics and one typo", () => {
    expect(norm("Шереметьёво")).toBe(norm("Шереметьево"));
    expect(codes("шереметево")[0]).toBe("SVO");
    expect(codes("Pulkowo")[0]).toBe("LED");
  });
  it("exact code beats prefix", () => {
    expect(codes("NAR")[0]).toBe("NAR");
    expect(codes("na")).toContain("NRT");
  });
  it("lookup and labels", () => {
    const nrt = idx.get("nrt");
    expect(nrt?.tz).toBe("Asia/Tokyo");
    expect(idx.get("UUEE")?.iata).toBe("SVO");
    expect(airportLabel(must("NRT"), "ja").name).toBe("成田国際空港");
    expect(airportLabel(must("JFK"), "ru").city).toBe("New York");
  });
});

describe("airlines", () => {
  const al = airlineIndex(
    parseAirlines({
      l: [
        ["SU", "AFL", "Aeroflot Russian Airlines", "RU", "Аэрофлот", "アエロフロート・ロシア航空"],
        ["JL", "JAL", "Japan Airlines", "JP", "Japan Airlines", "日本航空"],
      ],
    }),
  );
  it("searches by code and localized name", () => {
    expect(al.search("аэрофлот")[0]?.iata).toBe("SU");
    expect(al.search("日本")[0]?.iata).toBe("JL");
    expect(al.get("jal")?.iata).toBe("JL");
  });
});

describe("within1", () => {
  it("edit distance ≤ 1", () => {
    expect(within1("narita", "nareta")).toBe(true);
    expect(within1("narita", "narta")).toBe(true);
    expect(within1("narita", "naritaa")).toBe(true);
    expect(within1("narita", "nerata")).toBe(false);
  });
});
