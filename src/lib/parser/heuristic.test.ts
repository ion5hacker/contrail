import { describe, expect, it } from "vitest";
import { normalizeTicket, type ParsedSegment } from "../../../supabase/functions/_shared/ticket";
import { findDates, findTimes, heuristicParse } from "./heuristic";
import { airlines, airports, fixture } from "./testRef";

const parse = (name: string) =>
  normalizeTicket(heuristicParse(fixture(name), { airports, airlines }, "2026-12-08"))?.bookings[0];

type Row = [string, string, string, string, string | null, string | null, string, string];
const row = (s: ParsedSegment): Row => [
  s.dep_iata ?? "",
  s.arr_iata ?? "",
  s.dep_date ?? "",
  s.dep_time ?? "",
  s.arr_date,
  s.arr_time,
  s.marketing_airline ?? "",
  s.marketing_flight_no ?? "",
];

describe("heuristicParse — фикстуры", () => {
  it("Аэрофлот (RU, таблица, 15MAR27)", () => {
    const b = parse("aeroflot-ru");
    expect(b?.pnr).toBe("KXT4QZ");
    expect(b?.booked_at).toBe("2027-02-01");
    expect(b?.passengers).toEqual([{ name: "PETROV/ALEKSEI MR", ticket_number: "5552412345678" }]);
    expect(b?.segments.map(row)).toEqual([
      ["SVO", "LED", "2027-03-15", "10:00", null, "11:30", "SU", "30"],
      ["LED", "SVO", "2027-03-20", "18:45", null, "20:15", "SU", "31"],
    ]);
    expect(b?.segments[0]?.cabin).toBe("economy");
  });

  it("S7 (RU, «2 апреля 2027», +1, имя без косой черты)", () => {
    const b = parse("s7-ru");
    expect(b?.pnr).toBe("7HKL2M");
    expect(b?.passengers[0]).toEqual({ name: "SIDOROVA ANNA", ticket_number: "4212109876543" });
    expect(b?.segments.map(row)).toEqual([
      ["OVB", "DME", "2027-04-02", "07:15", null, "07:55", "S7", "2510"],
      ["DME", "OVB", "2027-04-09", "23:40", "2027-04-10", "07:20", "S7", "2509"],
    ]);
    expect(b?.segments[1]?.seat).toBe("15A");
    expect(b?.segments[0]?.aircraft).toBe("Airbus A320neo");
  });

  it("JAL (JA, полноширинные символы, 羽田/伊丹 без кодов)", () => {
    const b = parse("jal-ja");
    expect(b?.passengers[0]?.name).toBe("YAMADA/TARO MR");
    expect(b?.segments.map(row)).toEqual([
      ["HND", "ITM", "2027-05-10", "08:00", null, "09:10", "JL", "123"],
      ["ITM", "HND", "2027-05-12", "19:30", null, "20:40", "JL", "138"],
    ]);
    expect(b?.segments.map((s) => s.cabin)).toEqual(["economy", "premium"]);
    expect(b?.segments[0]?.confidence.dep_iata).toBeLessThan(0.6);
  });

  it("ANA (JA, 7月20日 без года → год из даты выписки, (+1))", () => {
    const b = parse("ana-ja");
    expect(b?.pnr).toBe("QZ8T3P");
    expect(b?.segments.map(row)).toEqual([
      ["NRT", "LAX", "2027-07-20", "11:00", null, "05:10", "NH", "9"],
      ["LAX", "HND", "2027-07-28", "12:15", "2027-07-29", "16:20", "NH", "6"],
    ]);
  });

  it("Emirates (EN, стыковка, дата заголовком над рейсом)", () => {
    const b = parse("emirates-en");
    expect(b?.pnr).toBe("EK7Q2R");
    expect(b?.segments.map(row)).toEqual([
      ["DME", "DXB", "2027-06-10", "15:25", null, "21:10", "EK", "132"],
      ["DXB", "NRT", "2027-06-11", "02:40", null, "17:35", "EK", "318"],
    ]);
    expect(b?.segments[0]?.fare_class).toBe("Q");
  });

  it("Turkish (EN, два пассажира, 03JUL без года)", () => {
    const b = parse("turkish-en");
    expect(b?.passengers).toEqual([
      { name: "KOZLOV/IVAN MR", ticket_number: "2352155550001" },
      { name: "KOZLOVA/MARIA MRS", ticket_number: "2352155550002" },
    ]);
    expect(b?.segments.map(row)).toEqual([
      ["IST", "BER", "2027-07-03", "08:30", null, "10:35", "TK", "1722"],
      ["BER", "IST", "2027-07-14", "11:35", null, "15:20", "TK", "1724"],
    ]);
  });

  it("Lufthansa (EN, код-шеринг operated by, место в своём блоке)", () => {
    const b = parse("lufthansa-en");
    expect(b?.segments.map(row)).toEqual([
      ["FRA", "BKK", "2027-09-05", "21:55", "2027-09-06", "14:15", "LH", "760"],
      ["BKK", "HKT", "2027-09-07", "07:35", null, "08:55", "LH", "9790"],
    ]);
    expect(b?.segments[1]?.operating_airline).toBe("TG");
    expect(b?.segments[1]?.operating_flight_no).toBe("621");
    expect(b?.segments[0]?.seat).toBe("4A");
    expect(b?.segments[0]?.cabin).toBe("business");
  });

  it("United (EN, Mar 14, 2027, 12-часовое время)", () => {
    const b = parse("united-en");
    expect(b?.pnr).toBe("B7XK2P");
    expect(b?.segments.map(row)).toEqual([
      ["SFO", "NRT", "2027-03-14", "11:05", "2027-03-15", "15:20", "UA", "837"],
    ]);
    expect(b?.segments[0]?.seat).toBe("41C");
  });
});

describe("findDates / findTimes", () => {
  const d = (s: string) => findDates(s).map((x) => x.v);
  it("форматы дат", () => {
    expect(d("2027-03-14")).toEqual([{ y: 2027, m: 3, d: 14 }]);
    expect(d("14.03.2027")).toEqual([{ y: 2027, m: 3, d: 14 }]);
    expect(d("14MAR27")).toEqual([{ y: 2027, m: 3, d: 14 }]);
    expect(d("14 Mar 10:45")).toEqual([{ y: null, m: 3, d: 14 }]);
    expect(d("14 мая 2027")).toEqual([{ y: 2027, m: 5, d: 14 }]);
    expect(d("1 марта")).toEqual([{ y: null, m: 3, d: 1 }]);
    expect(d("2027年5月10日")).toEqual([{ y: 2027, m: 5, d: 10 }]);
    expect(d("March 14th, 2027")).toEqual([{ y: 2027, m: 3, d: 14 }]);
  });
  it("время, AM/PM, +1, посадка пропускается", () => {
    expect(findTimes("Boarding 09:15  Departure 09:45")).toMatchObject([{ v: "09:45" }]);
    expect(findTimes("3:20 PM")).toMatchObject([{ v: "15:20" }]);
    expect(findTimes("12:05 am")).toMatchObject([{ v: "00:05" }]);
    expect(findTimes("07:20 +1")).toMatchObject([{ v: "07:20", plus: 1 }]);
    expect(findTimes("8時05分")).toMatchObject([{ v: "08:05" }]);
  });
  it("нет рейсов → null", () => {
    expect(heuristicParse("Hello world 10:00", { airports, airlines }, "2026-12-08")).toBeNull();
  });
});
