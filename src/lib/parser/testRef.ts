// Только для тестов: настоящие справочники из public/data и текстовые фикстуры (через Vite glob).

import {
  airlineIndex,
  airportIndex,
  parseAirlines,
  parseAirports,
  type RawAirlines,
  type RawAirports,
} from "../reference";
import { AIRLINES_FILE, AIRPORTS_FILE } from "../reference-files";

const data = import.meta.glob<unknown>("/public/data/*.json", { eager: true, import: "default" });
const texts = import.meta.glob<string>("./fixtures/*.txt", {
  eager: true,
  query: "?raw",
  import: "default",
});

export const airports = airportIndex(
  parseAirports(data[`/public/${AIRPORTS_FILE}`] as RawAirports),
);
export const airlines = airlineIndex(
  parseAirlines(data[`/public/${AIRLINES_FILE}`] as RawAirlines),
);
export const fixture = (name: string) => texts[`./fixtures/${name}.txt`] ?? "";
