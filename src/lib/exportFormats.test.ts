import { describe, expect, it } from "vitest";
import type { Companion } from "../data/companions";
import type { Flight } from "../data/flights";
import type { LoyaltyProgram } from "../data/loyalty";
import { BackupFormatError, dedupKey, flightsCsv, parseBackup, upcomingIcs } from "./exportFormats";

let n = 0;
const fl = (p: Partial<Flight>): Flight =>
  ({
    id: `00000000-0000-4000-8000-00000000000${++n}`,
    owner_id: "u",
    booking_id: null,
    dep_iata: "SVO",
    arr_iata: "HND",
    dep_local: "2026-01-01T10:00:00",
    arr_local: "2026-01-02T03:30:00",
    dep_tz: "Europe/Moscow",
    arr_tz: "Asia/Tokyo",
    marketing_airline: "SU",
    marketing_flight_no: "260",
    operating_airline: null,
    operating_flight_no: null,
    cabin: "economy",
    fare_class: null,
    seat: "32A",
    aircraft: null,
    status: "flown",
    distance_km: 7480,
    duration_min: 590,
    notes: null,
    miles_status: "none",
    miles_amount: null,
    loyalty_program_id: null,
    created_at: "",
    updated_at: "",
    companion_ids: [],
    ...p,
  }) as Flight;

const NOW = Date.UTC(2026, 11, 9, 12, 0);

describe("CSV", () => {
  it("escapes, sorts by date, names companions and programs", () => {
    const comps = [
      { id: "c1", name: "Аня" },
      { id: "c2", name: "Bob" },
    ] as Companion[];
    const progs = [{ id: "p1", name: "Aeroflot Bonus" }] as LoyaltyProgram[];
    const csv = flightsCsv(
      [
        fl({ dep_local: "2026-05-01T08:00:00", notes: 'Окно, "вид", ура\nвторая' }),
        fl({ companion_ids: ["c1", "c2"], loyalty_program_id: "p1" }),
      ],
      comps,
      progs,
    );
    expect(csv.startsWith("﻿date,dep_local,")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[1]).toContain("2026-01-01,2026-01-01 10:00,2026-01-02 03:30,SVO,HND,SU 260");
    expect(lines[1]).toContain('Aeroflot Bonus,"Аня; Bob",');
    expect(csv).toContain('"Окно, ""вид"", ура\nвторая"');
  });
});

describe("ICS", () => {
  const labels = {
    title: (f: Flight) =>
      `Рейс ${f.marketing_airline}${f.marketing_flight_no}; ${f.dep_iata}, ${f.arr_iata}`,
    location: (f: Flight) => f.dep_iata,
    description: () => "x".repeat(200),
  };
  it("exports only upcoming non-cancelled flights in UTC", () => {
    const ics = upcomingIcs(
      [
        fl({
          dep_local: "2026-12-20T10:00:00",
          arr_local: "2026-12-21T03:30:00",
          status: "planned",
        }),
        fl({ dep_local: "2026-12-25T10:00:00", status: "cancelled" }),
        fl({ dep_local: "2025-12-20T10:00:00" }),
      ],
      NOW,
      labels,
    );
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    // Москва UTC+3, Токио UTC+9
    expect(ics).toContain("DTSTART:20261220T070000Z");
    expect(ics).toContain("DTEND:20261220T183000Z");
    expect(ics).toContain("SUMMARY:Рейс SU260\\; SVO\\, HND");
    for (const line of ics.split("\r\n"))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("falls back to duration when arrival is unknown", () => {
    const ics = upcomingIcs(
      [fl({ dep_local: "2026-12-20T10:00:00", arr_local: null, status: "planned" })],
      NOW,
      labels,
    );
    expect(ics).toContain("DTEND:20261220T165000Z");
  });
});

describe("backup", () => {
  const ok = {
    app: "contrail",
    version: 1,
    exported_at: "2026-12-09T00:00:00Z",
    flights: [fl({})],
    companions: [],
    flight_companions: [],
  };
  it("parses a valid file and fills missing lists", () => {
    const b = parseBackup(JSON.stringify(ok));
    expect(b.flights).toHaveLength(1);
    expect(b.loyalty_programs).toEqual([]);
    expect(b.bookings).toEqual([]);
  });
  it("rejects foreign or broken files", () => {
    expect(() => parseBackup("{")).toThrow(BackupFormatError);
    expect(() => parseBackup(JSON.stringify({ ...ok, app: "x" }))).toThrow(BackupFormatError);
    expect(() => parseBackup(JSON.stringify({ ...ok, version: 99 }))).toThrow(BackupFormatError);
    expect(() => parseBackup(JSON.stringify({ ...ok, flights: [{ id: "1" }] }))).toThrow(
      BackupFormatError,
    );
  });
  it("dedup key matches the DB unique index", () => {
    expect(dedupKey(fl({ dep_local: "2026-01-01T23:59:00" }))).toBe("2026-01-01|SU|260");
  });
});
