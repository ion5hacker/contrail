import { describe, expect, it } from "vitest";
import { normalizeTicket } from "../../../supabase/functions/_shared/ticket";
import type { Companion } from "../../data/companions";
import type { Flight } from "../../data/flights";
import { heuristicParse } from "./heuristic";
import { buildDraft, companionRefs, displayName, resolveArrDate, sameName } from "./review";
import { airlines, airports, fixture } from "./testRef";

const booking = (f: string) => {
  const b = normalizeTicket(heuristicParse(fixture(f), { airports, airlines }, "2026-12-08"))
    ?.bookings[0];
  if (!b) throw new Error("no booking");
  return b;
};
const ctx = (over: Partial<Parameters<typeof buildDraft>[1]> = {}) => ({
  airport: airports.get,
  airline: airlines.get,
  passportName: null,
  companions: [],
  flights: [],
  today: "2027-07-10",
  ...over,
});

describe("имена", () => {
  it("sameName игнорирует титулы, регистр и порядок", () => {
    expect(sameName("KOZLOV/IVAN MR", "Ivan Kozlov")).toBe(true);
    expect(sameName("KOZLOVA/MARIA MRS", "Ivan Kozlov")).toBe(false);
    expect(sameName("MUELLER/KARL MR", "Karl Heinz Mueller")).toBe(true);
    expect(sameName("IVAN", "Ivan Kozlov")).toBe(false);
  });
  it("displayName", () => {
    expect(displayName("SIDOROVA/ANNA MS")).toBe("Anna Sidorova");
    expect(displayName("O'NEIL/MARY-ANN MRS")).toBe("Mary-Ann O'Neil");
    expect(displayName("SIDOROVA ANNA")).toBe("Sidorova Anna");
  });
});

describe("resolveArrDate", () => {
  it("через линию перемены дат прилёт «раньше» вылета в тот же день", () => {
    expect(
      resolveArrDate("2027-07-20", "11:00", "05:10", airports.get("NRT"), airports.get("LAX")),
    ).toBe("2027-07-20");
  });
  it("ночной рейс — следующий день", () => {
    expect(
      resolveArrDate("2027-04-09", "23:40", "07:20", airports.get("DME"), airports.get("OVB")),
    ).toBe("2027-04-10");
  });
  it("без справочника — по времени", () => {
    expect(resolveArrDate("2027-01-01", "23:00", "01:00")).toBe("2027-01-02");
  });
});

describe("buildDraft", () => {
  it("«я» по паспортному имени, второй пассажир — существующий попутчик", () => {
    const maria = { id: "c1", name: "Maria Kozlova" } as Companion;
    const d = buildDraft(
      booking("turkish-en"),
      ctx({ passportName: "IVAN KOZLOV", companions: [maria] }),
    );
    expect(d.me).toBe("0");
    expect(d.meAuto).toBe(true);
    expect(d.passengers[1]?.companionId).toBe("c1");
    expect(companionRefs(d)).toEqual({ newCompanions: [], refs: ["c1"] });
    expect(d.segments[0]?.values.status).toBe("flown");
    expect(d.segments[1]?.values.status).toBe("planned");
  });

  it("без паспортного имени: единственный пассажир — предположительно я, но спросить", () => {
    const d = buildDraft(booking("s7-ru"), ctx());
    expect(d.me).toBe("0");
    expect(d.meAuto).toBe(false);
    expect(companionRefs(d).refs).toEqual([]);
  });

  it("новые попутчики получают ссылки new:<key>", () => {
    const d = buildDraft(booking("turkish-en"), ctx({ passportName: "IVAN KOZLOV" }));
    expect(companionRefs(d)).toEqual({
      newCompanions: [{ key: "1", name: "Maria Kozlova" }],
      refs: ["new:1"],
    });
  });

  it("дубль рейса → объединить по умолчанию", () => {
    const f = {
      id: "f1",
      dep_local: "2027-07-03T08:30:00",
      marketing_airline: "TK",
      marketing_flight_no: "1722",
    } as Flight;
    const d = buildDraft(booking("turkish-en"), ctx({ flights: [f] }));
    expect(d.segments[0]).toMatchObject({ duplicateOf: "f1", action: "merge" });
    expect(d.segments[1]).toMatchObject({ duplicateOf: null, action: "new" });
  });

  it("дата прилёта вычисляется, поля по названию — низкая уверенность", () => {
    const d = buildDraft(booking("ana-ja"), ctx());
    expect(d.segments[0]?.values.arrDate).toBe("2027-07-20");
    expect(d.segments[0]?.low.arrDate).toBe(true);
    const j = buildDraft(booking("jal-ja"), ctx());
    expect(j.segments[0]?.low.dep).toBe(true);
    expect(j.segments[0]?.low.flightNo).toBeUndefined();
  });
});
