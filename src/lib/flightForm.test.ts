import { describe, expect, it } from "vitest";
import { emptyForm, type FormValues, validate } from "./flightForm";
import type { Airport } from "./reference";

const ap = (iata: string, lat: number, lon: number, tz: string) =>
  ({ iata, lat, lon, tz }) as Airport;
const AP: Record<string, Airport> = {
  SVO: ap("SVO", 55.97, 37.41, "Europe/Moscow"),
  NRT: ap("NRT", 35.76, 140.39, "Asia/Tokyo"),
};
const get = (c: string) => AP[c];
const base: FormValues = {
  ...emptyForm("2026-12-08"),
  dep: "svo",
  arr: "nrt",
  depTime: "19:30",
  arrDate: "2026-12-09",
  arrTime: "10:45",
  airline: "su",
  flightNo: "0260",
  milesStatus: "not_claimed",
  milesAmount: "3500",
  programId: "p1",
};

describe("flight form", () => {
  it("builds input with tz, distance and duration", () => {
    const r = validate(base, get);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.input).toMatchObject({
      dep_iata: "SVO",
      arr_iata: "NRT",
      dep_local: "2026-12-08T19:30:00",
      arr_local: "2026-12-09T10:45:00",
      dep_tz: "Europe/Moscow",
      marketing_airline: "SU",
      marketing_flight_no: "260",
      duration_min: 555,
      miles_amount: 3500,
      loyalty_program_id: "p1",
    });
    expect(r.input.distance_km).toBeGreaterThan(7400);
  });
  it("splits «SU 260» typed into flight number", () => {
    const r = validate({ ...base, airline: "", flightNo: "su 260" }, get);
    expect(r.ok && r.input.marketing_airline).toBe("SU");
  });
  it("reports errors", () => {
    const r = validate({ ...base, arr: "SVO", flightNo: "x", milesAmount: "-1" }, get);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors).toEqual({
        arr: "errSameAirport",
        flightNo: "errFlightNo",
        milesAmount: "errNumber",
      });
    const u = validate({ ...base, dep: "XXX" }, get);
    expect(!u.ok && u.errors.dep).toBe("errAirport");
    const t = validate({ ...base, arrDate: "2026-12-08", arrTime: "10:00" }, get);
    expect(!t.ok && t.errors.arrTime).toBe("errArrBeforeDep");
  });
  it("no program when miles are not tracked", () => {
    const r = validate({ ...base, milesStatus: "none" }, get);
    expect(r.ok && r.input.loyalty_program_id).toBe(null);
  });
});
