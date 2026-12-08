// Сборка справочников: аэропорты (OurAirports + tz по координатам + ru/ja из Wikidata)
// и авиакомпании (OpenFlights + ru/ja из Wikidata). Результат — компактные JSON с хешем
// в имени в public/data/ и src/lib/reference-files.ts с путями к ним.
// Запуск: node scripts/build-reference-data.ts [--no-wikidata]
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import tzlookup from "@photostructure/tz-lookup";

const OUT = "public/data";
const UA = "contrail-reference-builder/1.0 (https://github.com/ion5hacker/contrail)";
const SRC = {
  airports: "https://davidmegginson.github.io/ourairports-data/airports.csv",
  airlines: "https://raw.githubusercontent.com/jpatokal/openflights/master/data/airlines.dat",
  countries: "https://raw.githubusercontent.com/jpatokal/openflights/master/data/countries.dat",
  sparql: "https://query.wikidata.org/sparql",
};
const useWikidata = !process.argv.includes("--no-wikidata");

async function get(url: string, init?: RequestInit): Promise<string> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        ...init,
        headers: { "User-Agent": UA, ...init?.headers },
      });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.text();
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((res) => setTimeout(res, 2000 * 2 ** i));
    }
  }
}

/** CSV с кавычками ("" внутри), разделитель запятая. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = "";
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

type Binding = Record<string, { value: string } | undefined>;
async function sparql(query: string, attempts = 3): Promise<Binding[]> {
  for (let i = 1; ; i++) {
    const text = await get(SRC.sparql, {
      method: "POST",
      body: new URLSearchParams({ query }),
      headers: {
        Accept: "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });
    try {
      return (JSON.parse(text) as { results: { bindings: Binding[] } }).results.bindings;
    } catch (e) {
      // Таймаут Wikidata отдаёт обрезанный JSON с текстом ошибки — пробуем ещё раз.
      if (i >= attempts) throw e;
      console.warn(`SPARQL: битый ответ, повтор ${i}/${attempts - 1}`);
      await new Promise((r) => setTimeout(r, 15000 * i));
    }
  }
}
const v = (b: Binding, k: string) => b[k]?.value ?? "";

// Ярлыки Wikidata без пометки языка часто совпадают с QID — их отбрасываем.
const clean = (s: string) => (/^Q\d+$/.test(s) ? "" : s.trim());

type Wd = { icao: string; ru: string; ja: string; cityRu: string; cityJa: string; cityEn: string };

async function wikidataAirports(): Promise<Map<string, Wd[]>> {
  const rows = await sparql(`
SELECT ?iata ?icao ?ru ?ja ?cru ?cja ?cen WHERE {
  ?a p:P238 ?st . ?st ps:P238 ?iata .
  FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank }
  FILTER NOT EXISTS { ?a wdt:P576 [] }
  OPTIONAL { ?a wdt:P239 ?icao }
  OPTIONAL { ?a rdfs:label ?ru FILTER(LANG(?ru) = "ru") }
  OPTIONAL { ?a rdfs:label ?ja FILTER(LANG(?ja) = "ja") }
  OPTIONAL { ?a wdt:P931 ?c .
    OPTIONAL { ?c rdfs:label ?cru FILTER(LANG(?cru) = "ru") }
    OPTIONAL { ?c rdfs:label ?cja FILTER(LANG(?cja) = "ja") }
    OPTIONAL { ?c rdfs:label ?cen FILTER(LANG(?cen) = "en") } }
}`);
  const map = new Map<string, Wd[]>();
  for (const b of rows) {
    const iata = v(b, "iata");
    const list = map.get(iata) ?? [];
    list.push({
      icao: v(b, "icao"),
      ru: clean(v(b, "ru")),
      ja: clean(v(b, "ja")),
      cityRu: clean(v(b, "cru")),
      cityJa: clean(v(b, "cja")),
      cityEn: clean(v(b, "cen")),
    });
    map.set(iata, list);
  }
  return map;
}

async function wikidataAirlines(): Promise<
  Map<string, { icao: string; ru: string; ja: string; en: string }[]>
> {
  const rows = await sparql(`
SELECT ?iata ?icao ?ru ?ja ?en WHERE {
  ?a wdt:P229 ?iata .
  FILTER NOT EXISTS { ?a wdt:P576 [] }
  OPTIONAL { ?a wdt:P230 ?icao }
  OPTIONAL { ?a rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?a rdfs:label ?ru FILTER(LANG(?ru) = "ru") }
  OPTIONAL { ?a rdfs:label ?ja FILTER(LANG(?ja) = "ja") }
}`);
  const map = new Map<string, { icao: string; ru: string; ja: string; en: string }[]>();
  for (const b of rows) {
    const k = v(b, "iata");
    const list = map.get(k) ?? [];
    list.push({
      icao: v(b, "icao"),
      ru: clean(v(b, "ru")),
      ja: clean(v(b, "ja")),
      en: clean(v(b, "en")).toLowerCase(),
    });
    map.set(k, list);
  }
  return map;
}

/** Из кандидатов Wikidata: совпадение по ICAO, иначе единственный, иначе первый с ярлыками. */
function pick<T extends { icao: string; ru: string; ja: string }>(
  list: T[] | undefined,
  icao: string,
  score: (x: T) => number = () => 0,
): T | undefined {
  if (!list?.length) return undefined;
  const byIcao = icao ? list.filter((x) => x.icao === icao) : [];
  const pool = byIcao.length ? byIcao : list.length === 1 || !icao ? list : [];
  return [...pool].sort(
    (a, b) =>
      score(b) + +!!b.ru + +!!b.ja - (score(a) + +!!a.ru + +!!a.ja) ||
      `${a.icao}${a.ru}${a.ja}`.localeCompare(`${b.icao}${b.ru}${b.ja}`),
  )[0];
}

// Контрольная выборка для лога сборки.
const SAMPLE = ["NRT", "HND", "SVO", "LED", "JFK", "AER", "CDG", "SU", "JL", "NH", "S7"];

const SIZE: Record<string, number> = { large_airport: 2, medium_airport: 1 };

async function buildAirports() {
  const csv = parseCsv(await get(SRC.airports));
  const head = csv[0] ?? [];
  const col = (n: string) => head.indexOf(n);
  const [cType, cName, cLat, cLon, cCc, cCity, cSched, cIcao, cIata, cGps] = [
    "type",
    "name",
    "latitude_deg",
    "longitude_deg",
    "iso_country",
    "municipality",
    "scheduled_service",
    "icao_code",
    "iata_code",
    "gps_code",
  ].map(col) as number[];
  type A = {
    iata: string;
    icao: string;
    name: string;
    city: string;
    cc: string;
    lat: number;
    lon: number;
    size: number;
    sched: boolean;
  };
  const best = new Map<string, A>();
  for (const r of csv.slice(1)) {
    const iata = r[cIata as number] ?? "";
    const type = r[cType as number] ?? "";
    const sched = r[cSched as number] === "yes";
    if (!/^[A-Z]{3}$/.test(iata) || type === "closed") continue;
    if (!(type in SIZE) && !(sched && type === "small_airport")) continue;
    const a: A = {
      iata,
      icao: r[cIcao as number] || r[cGps as number] || "",
      name: r[cName as number] ?? "",
      city: r[cCity as number] ?? "",
      cc: r[cCc as number] ?? "",
      lat: Number(r[cLat as number]),
      lon: Number(r[cLon as number]),
      size: SIZE[type] ?? 0,
      sched,
    };
    if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) continue;
    const prev = best.get(iata);
    const rank = (x: A) => x.size * 2 + +x.sched;
    if (!prev || rank(a) > rank(prev)) best.set(iata, a);
  }

  const wd = useWikidata ? await wikidataAirports() : new Map<string, Wd[]>();
  const tzs: string[] = [];
  const tzIdx = new Map<string, number>();
  const rows: (string | number)[][] = [];
  let withRu = 0;
  for (const a of [...best.values()].sort((x, y) => x.iata.localeCompare(y.iata))) {
    const tz = tzlookup(a.lat, a.lon);
    if (!tzIdx.has(tz)) {
      tzIdx.set(tz, tzs.length);
      tzs.push(tz);
    }
    const w = pick(wd.get(a.iata), a.icao, (x) => (x.cityEn === a.city ? 2 : 0));
    if (w?.ru) withRu++;
    const row: (string | number)[] = [
      a.iata,
      a.icao,
      a.name,
      a.city,
      a.cc,
      Math.round(a.lat * 1e3) / 1e3,
      Math.round(a.lon * 1e3) / 1e3,
      tzIdx.get(tz) as number,
      a.size,
      w?.ru ?? "",
      w?.cityRu ?? "",
      w?.ja ?? "",
      w?.cityJa ?? "",
    ];
    while (row.at(-1) === "") row.pop();
    rows.push(row);
  }
  const withJa = rows.filter((r) => r[11]).length;
  console.log(`airports: ${rows.length}, с ru: ${withRu}, с ja: ${withJa}`);
  for (const r of rows) if (SAMPLE.includes(r[0] as string)) console.log(" ", JSON.stringify(r));
  return { tz: tzs, a: rows };
}

async function buildAirlines() {
  const countries = new Map<string, string>();
  for (const r of parseCsv(await get(SRC.countries))) {
    if (r[0] && r[1] && r[1] !== "\\N") countries.set(r[0], r[1]);
  }
  const wd = useWikidata ? await wikidataAirlines() : new Map();
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const r of parseCsv(await get(SRC.airlines))) {
    const [, name = "", , iata = "", icao = "", , country = "", active] = r;
    if (active !== "Y" || !/^[A-Z0-9]{2}$/.test(iata) || !name) continue;
    const ic = /^[A-Z]{3}$/.test(icao) ? icao : "";
    const key = `${iata}|${ic}|${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Совпадение английского названия главнее (TK/THY: Turkish Airlines, а не AJet).
    const w = pick(wd.get(iata), ic, (x) => (x.en === name.toLowerCase() ? 5 : 0));
    const row = [iata, ic, name, countries.get(country) ?? "", w?.ru ?? "", w?.ja ?? ""];
    while (row.at(-1) === "") row.pop();
    rows.push(row);
  }
  rows.sort((a, b) => (a[0] as string).localeCompare(b[0] as string));
  console.log(`airlines: ${rows.length}`);
  for (const r of rows) if (SAMPLE.includes(r[0] as string)) console.log(" ", JSON.stringify(r));
  return { l: rows };
}

function write(name: string, data: unknown): string {
  const json = JSON.stringify(data);
  const hash = createHash("sha256").update(json).digest("hex").slice(0, 8);
  const file = `${name}.${hash}.json`;
  writeFileSync(`${OUT}/${file}`, json);
  console.log(
    `${file}: ${(json.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(json).length / 1024).toFixed(0)} KB`,
  );
  return file;
}

mkdirSync(OUT, { recursive: true });
const [airports, airlines] = await Promise.all([buildAirports(), buildAirlines()]);
for (const f of readdirSync(OUT))
  if (/^(airports|airlines)\.[0-9a-f]{8}\.json$/.test(f)) rmSync(`${OUT}/${f}`);
const aFile = write("airports", airports);
const lFile = write("airlines", airlines);
writeFileSync(
  "src/lib/reference-files.ts",
  `// Сгенерировано scripts/build-reference-data.ts — не редактировать вручную.
export const AIRPORTS_FILE = "data/${aFile}";
export const AIRLINES_FILE = "data/${lFile}";
export const REFERENCE_BUILT = "${new Date().toISOString().slice(0, 10)}";
export const REFERENCE_HAS_LOCAL_NAMES = ${useWikidata};
`,
);
