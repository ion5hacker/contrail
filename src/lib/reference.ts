// Справочники аэропортов и авиакомпаний: ленивая загрузка, индексы, нечёткий поиск.
import { AIRLINES_FILE, AIRPORTS_FILE } from "./reference-files";

export type Airport = {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
  /** 2 — крупный, 1 — средний, 0 — малый */
  size: number;
  nameRu: string;
  cityRu: string;
  nameJa: string;
  cityJa: string;
};

export type Airline = {
  iata: string;
  icao: string;
  name: string;
  country: string;
  nameRu: string;
  nameJa: string;
};

export type RawAirports = { tz: string[]; a: (string | number)[][] };
export type RawAirlines = { l: string[][] };

/** Нормализация для поиска: регистр, диакритика, ё→е, полуширинные/полноширинные формы. */
export function norm(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'’.,()\-–—/＝・]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Entry<T> = { item: T; codes: string[]; texts: string[] };

function score(q: string, e: Entry<unknown>): number {
  let best = 0;
  for (const c of e.codes) if (c === q) best = Math.max(best, 100);
  if (best) return best;
  for (const t of e.texts) {
    if (t === q) best = Math.max(best, 80);
    else if (t.startsWith(q)) best = Math.max(best, 60);
    else if (t.includes(` ${q}`)) best = Math.max(best, 50);
    else if (q.length >= 2 && t.includes(q)) best = Math.max(best, 35);
  }
  if (!best && q.length >= 4 && /^[\p{Script=Latin}\p{Script=Cyrillic} ]+$/u.test(q)) {
    // Одна опечатка в начале любого слова: «нарета» → «нарита».
    for (const t of e.texts)
      for (const w of t.split(" "))
        for (let n = q.length - 1; n <= q.length + 1; n++)
          if (w.length >= n && within1(q, w.slice(0, n))) best = 20;
  }
  for (const c of e.codes) if (!best && q.length >= 2 && c.startsWith(q)) best = 40;
  return best;
}

/** Расстояние Левенштейна ≤ 1. */
export function within1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

export type Index<T> = {
  all: T[];
  get(code: string): T | undefined;
  search(query: string, limit?: number): T[];
};

function makeIndex<T extends { iata: string; icao: string }>(
  items: T[],
  texts: (x: T) => string[],
  bonus: (x: T) => number,
): Index<T> {
  const entries: Entry<T>[] = items.map((item) => ({
    item,
    codes: [item.iata.toLowerCase(), item.icao.toLowerCase()].filter(Boolean),
    texts: [...new Set(texts(item).filter(Boolean).map(norm))],
  }));
  const byIata = new Map<string, T>();
  const byIcao = new Map<string, T>();
  for (const x of items) {
    if (!byIata.has(x.iata)) byIata.set(x.iata, x);
    if (x.icao && !byIcao.has(x.icao)) byIcao.set(x.icao, x);
  }
  return {
    all: items,
    get: (code) => {
      const c = code.trim().toUpperCase();
      return byIata.get(c) ?? byIcao.get(c);
    },
    search(query, limit = 8) {
      const q = norm(query);
      if (!q) return [];
      const hits: { item: T; s: number }[] = [];
      for (const e of entries) {
        const s = score(q, e);
        if (s) hits.push({ item: e.item, s: s + bonus(e.item) });
      }
      return hits
        .sort((a, b) => b.s - a.s || a.item.iata.localeCompare(b.item.iata))
        .slice(0, limit)
        .map((h) => h.item);
    },
  };
}

export function parseAirports(raw: RawAirports): Airport[] {
  return raw.a.map((r) => {
    const s = (i: number) => (r[i] as string | undefined) ?? "";
    return {
      iata: s(0),
      icao: s(1),
      name: s(2),
      city: s(3),
      country: s(4),
      lat: r[5] as number,
      lon: r[6] as number,
      tz: raw.tz[r[7] as number] ?? "UTC",
      size: (r[8] as number | undefined) ?? 0,
      nameRu: s(9),
      cityRu: s(10),
      nameJa: s(11),
      cityJa: s(12),
    };
  });
}

export function parseAirlines(raw: RawAirlines): Airline[] {
  return raw.l.map(([iata = "", icao = "", name = "", country = "", nameRu = "", nameJa = ""]) => ({
    iata,
    icao,
    name,
    country,
    nameRu,
    nameJa,
  }));
}

export const airportIndex = (list: Airport[]) =>
  makeIndex(
    list,
    (a) => [a.city, a.name, a.cityRu, a.nameRu, a.cityJa, a.nameJa],
    (a) => a.size * 3,
  );

export const airlineIndex = (list: Airline[]) =>
  makeIndex(
    list,
    (a) => [a.name, a.nameRu, a.nameJa],
    (a) => (a.icao ? 1 : 0),
  );

const url = (file: string) => `${import.meta.env.BASE_URL}${file}`;
async function fetchJson<T>(file: string): Promise<T> {
  const r = await fetch(url(file));
  if (!r.ok) throw new Error(`${r.status} ${file}`);
  return r.json() as Promise<T>;
}

let airportsP: Promise<Index<Airport>> | undefined;
let airlinesP: Promise<Index<Airline>> | undefined;

export function loadAirports(): Promise<Index<Airport>> {
  airportsP ??= fetchJson<RawAirports>(AIRPORTS_FILE).then((raw) =>
    airportIndex(parseAirports(raw)),
  );
  airportsP.catch(() => {
    airportsP = undefined;
  });
  return airportsP;
}

export function loadAirlines(): Promise<Index<Airline>> {
  airlinesP ??= fetchJson<RawAirlines>(AIRLINES_FILE).then((raw) =>
    airlineIndex(parseAirlines(raw)),
  );
  airlinesP.catch(() => {
    airlinesP = undefined;
  });
  return airlinesP;
}

/** Название аэропорта и города на языке интерфейса (с откатом на английский). */
export function airportLabel(a: Airport, locale: string): { name: string; city: string } {
  if (locale === "ru") return { name: a.nameRu || a.name, city: a.cityRu || a.city };
  if (locale === "ja") return { name: a.nameJa || a.name, city: a.cityJa || a.city };
  return { name: a.name, city: a.city };
}

export function airlineLabel(a: Airline, locale: string): string {
  return (locale === "ru" ? a.nameRu : locale === "ja" ? a.nameJa : "") || a.name;
}

/**
 * Первый визит: справочники скачаны до того, как Service Worker взял страницу под
 * контроль, — в его кеш они не попали и в авиарежиме не откроются. Как только SW
 * начинает управлять страницей, запрашиваем их ещё раз (из HTTP-кеша, быстро).
 */
export function warmReferenceCache() {
  const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
  if (!sw || sw.controller) return;
  sw.addEventListener(
    "controllerchange",
    () => {
      for (const f of [AIRPORTS_FILE, AIRLINES_FILE]) fetch(url(f)).catch(() => {});
    },
    { once: true },
  );
}
