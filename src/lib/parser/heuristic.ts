// Эвристический разбор текста билета (без ИИ): номера рейсов, IATA, даты EN/RU/JA, время,
// PNR, имена SURNAME/NAME MR. Сущности привязываются к ближайшему по строкам рейсу.
import type {
  ParsedBooking,
  ParsedSegment,
  ParsedTicket,
} from "../../../supabase/functions/_shared/ticket";
import type { Airline, Airport, Index } from "../reference";

type Ref = { airports: Pick<Index<Airport>, "get">; airlines: Pick<Index<Airline>, "get"> };

type Hit<T> = { line: number; col: number; v: T };
type DateV = { y: number | null; m: number; d: number };

const MONTHS_EN = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const MONTHS_RU = [
  "янв",
  "фев",
  "мар",
  "апр",
  "ма",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

/** Слова из трёх заглавных букв, которые часто встречаются в билетах и не являются аэропортами. */
const STOP = new Set(
  (
    "THE AND FOR YOU ALL NOT ARE TAX FEE VAT ONE WAY DEP ARR FLT MRS PNR ADT CHD INF AED USD EUR " +
    "RUB JPY GBP TRY CNY KRW CHF THB PCS BAG NON VIA OUT RET MIN MAX TBA TBD SEE OFF NEW PAX SEG " +
    "CAB REF NUM DAY ETK TKT ANA JAL BOX FAX TEL WEB APP KGS LBS AIR PER"
  ).split(" "),
);

/** Названия аэропортов/городов без кода (JA/RU) → IATA. Кириллица — основы слов. */
const ALIASES: [string, string][] = [
  ["羽田", "HND"],
  ["成田", "NRT"],
  ["伊丹", "ITM"],
  ["関西", "KIX"],
  ["中部", "NGO"],
  ["セントレア", "NGO"],
  ["新千歳", "CTS"],
  ["福岡", "FUK"],
  ["那覇", "OKA"],
  ["鹿児島", "KOJ"],
  ["熊本", "KMJ"],
  ["長崎", "NGS"],
  ["宮崎", "KMI"],
  ["広島", "HIJ"],
  ["仙台", "SDJ"],
  ["函館", "HKD"],
  ["旭川", "AKJ"],
  ["小松", "KMQ"],
  ["松山", "MYJ"],
  ["高松", "TAK"],
  ["石垣", "ISG"],
  ["神戸", "UKB"],
  ["金浦", "GMP"],
  ["仁川", "ICN"],
  ["桃園", "TPE"],
  ["шереметьев", "SVO"],
  ["домодедов", "DME"],
  ["внуков", "VKO"],
  ["жуковск", "ZIA"],
  ["пулков", "LED"],
  ["толмач", "OVB"],
  ["кольцов", "SVX"],
  ["курумоч", "KUF"],
  ["пашковск", "KRR"],
  ["емельянов", "KJA"],
  ["сочи", "AER"],
  ["казан", "KZN"],
  ["калининград", "KGD"],
  ["владивосток", "VVO"],
  ["хабаровск", "KHV"],
  ["иркутск", "IKT"],
  ["минеральн", "MRV"],
];

const FLIGHT_RE = /(?<![A-Z0-9])([A-Z][A-Z0-9]|[0-9][A-Z])\s?(\d{1,4})(?![0-9A-Za-z])/g;
const IATA_RE = /(?<![A-Za-z0-9])([A-Z]{3})(?![A-Za-z0-9])/g;
const TIME_RE = /(?<![\d:])([01]?\d|2[0-3])[:.]([0-5]\d)(?![\d:])\s*([AaPp][Mm])?/g;
const TIME_JA_RE = /(\d{1,2})時(\d{2})分/g;
const NAME_RE =
  /(?<![A-Z])([A-Z][A-Z'-]+(?: [A-Z][A-Z'-]+)*)\s?\/\s?([A-Z][A-Z'-]*(?: [A-Z][A-Z'-]+)*?)(?:\s+(MR|MRS|MS|MISS|MSTR|CHD|INF|DR))?(?![A-Z])/g;
const TICKET_RE = /(?<!\d)(\d{3})[- ]?(\d{10})(?!\d)/g;
const PNR_RE =
  /(?:PNR|booking\s*(?:reference|ref\.?|code)|reservation\s*(?:code|number)|confirmation\s*(?:code|number)|record\s*locator|код\s*бронирования|номер\s*бронирования|номер\s*заказа|予約番号|予約記録番号)/gi;
const ISSUE_RE =
  /issue|issued|booking date|дата оформления|дата бронирования|дата выписки|оформлен|発行|予約日|printed/i;
const BOARDING_RE = /boarding|check-?in|посадк|регистрац|搭乗開始|チェックイン|gate closes/i;
const OPERATED_RE = /operated\s+by|выполняет|оператор|運航/i;

/** Префикс номера билета → авиакомпания-эмитент. */
const TICKET_PREFIX: Record<string, string> = {
  "555": "SU",
  "421": "S7",
  "131": "JL",
  "205": "NH",
  "176": "EK",
  "235": "TK",
  "220": "LH",
  "217": "TG",
  "157": "QR",
  "607": "EY",
  "180": "KE",
  "988": "OZ",
  "160": "CX",
  "618": "SQ",
  "125": "BA",
  "057": "AF",
  "074": "KL",
  "001": "AA",
  "006": "DL",
  "016": "UA",
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: { y: number; m: number; d: number }) => `${d.y}-${pad(d.m)}-${pad(d.d)}`;

function* matches(re: RegExp, s: string) {
  re.lastIndex = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) yield m;
}

function year(s: string | undefined): number | null {
  if (!s) return null;
  const n = Number(s);
  return s.length === 2 ? 2000 + n : n;
}

/** Все даты в строке (EN/RU/JA/ISO/ДД.ММ.ГГГГ). */
export function findDates(line: string): { col: number; v: DateV }[] {
  const out: { col: number; v: DateV }[] = [];
  const add = (col: number, y: number | null, m: number, d: number) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && (y === null || (y >= 1990 && y <= 2100)))
      if (!out.some((o) => Math.abs(o.col - col) < 3)) out.push({ col, v: { y, m, d } });
  };
  for (const m of matches(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g, line))
    add(m.index, Number(m[1]), Number(m[2]), Number(m[3]));
  for (const m of matches(/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.:])/g, line))
    add(m.index, year(m[3]), Number(m[2]), Number(m[1]));
  for (const m of matches(/(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, line))
    add(m.index, year(m[1]), Number(m[2]), Number(m[3]));
  for (const m of matches(
    /(?<![\dA-Za-z])(\d{1,2})[\s-]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s-]?(\d{4}|\d{2}(?![\d:]))?/gi,
    line,
  ))
    add(m.index, year(m[3]), MONTHS_EN.indexOf((m[2] ?? "").toLowerCase()) + 1, Number(m[1]));
  for (const m of matches(
    /(?<![A-Za-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s(\d{1,2})(?:st|nd|rd|th)?,?\s(\d{4})/gi,
    line,
  ))
    add(m.index, Number(m[3]), MONTHS_EN.indexOf((m[1] ?? "").toLowerCase()) + 1, Number(m[2]));
  for (const m of matches(
    /(?<!\d)(\d{1,2})\s(январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр|янв|фев|мар|апр|авг|сен|окт|ноя|дек)[а-я]*\.?(?:\s(\d{4}))?/gi,
    line,
  )) {
    const w = (m[2] ?? "").toLowerCase();
    add(m.index, year(m[3]), MONTHS_RU.findIndex((p) => w.startsWith(p)) + 1, Number(m[1]));
  }
  return out.sort((a, b) => a.col - b.col);
}

/** Время вылета/прилёта в строке; пропускает время посадки/регистрации. */
export function findTimes(line: string): { col: number; v: string; plus: number }[] {
  const out: { col: number; v: string; plus: number }[] = [];
  const push = (col: number, h: number, mi: string, end: number) => {
    const before = line.slice(Math.max(0, col - 20), col);
    if (BOARDING_RE.test(before)) return;
    const plus = /^\s*\(?\+(\d)/.exec(line.slice(end));
    out.push({ col, v: `${pad(h)}:${mi}`, plus: plus ? Number(plus[1]) : 0 });
  };
  for (const m of matches(TIME_RE, line)) {
    let h = Number(m[1]);
    const ap = m[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    // «15.03» без контекста — скорее дата, чем время.
    if (m[0].includes(".") && !ap) continue;
    push(m.index, h, m[2] ?? "00", m.index + m[0].length);
  }
  for (const m of matches(TIME_JA_RE, line))
    push(m.index, Number(m[1]), m[2] ?? "00", m.index + m[0].length);
  return out.sort((a, b) => a.col - b.col);
}

/** Аэропорты в строке: коды в скобках главнее «голых» кодов; затем названия без кода. */
export function findAirports(raw: string, ref: Ref): { col: number; v: string; byName: boolean }[] {
  const out: { col: number; v: string; byName: boolean }[] = [];
  // Имена пассажиров (LEE/GRACE) маскируются: фамилия может совпасть с кодом аэропорта.
  const line = raw.replace(NAME_RE, (x) => " ".repeat(x.length));
  const paren = [...matches(/\(([A-Z]{3})(?=[)\s,–-])/g, line)].filter(
    (m) => !STOP.has(m[1] ?? "") && ref.airports.get(m[1] ?? ""),
  );
  if (paren.length) for (const m of paren) out.push({ col: m.index, v: m[1] ?? "", byName: false });
  else
    for (const m of matches(IATA_RE, line)) {
      const c = m[1] ?? "";
      if (!STOP.has(c) && ref.airports.get(c)) out.push({ col: m.index, v: c, byName: false });
    }
  if (out.length < 2) {
    const low = line.toLowerCase();
    for (const [name, code] of ALIASES) {
      let i = low.indexOf(name);
      while (i >= 0) {
        const prev = low[i - 1] ?? " ";
        const cyr = /[а-я]/.test(name);
        if (!cyr || !/[а-яё]/.test(prev))
          if (!out.some((o) => o.v === code && Math.abs(o.col - i) < 12))
            out.push({ col: i, v: code, byName: true });
        i = low.indexOf(name, i + name.length);
      }
    }
  }
  return out.sort((a, b) => a.col - b.col);
}

function cabinOf(s: string): ParsedSegment["cabin"] {
  const t = s.toLowerCase();
  if (/premium\s*economy|премиум|プレミアムエコノミー|プレミアムクラス|クラスj/.test(t))
    return "premium";
  if (/first\s*class|\bfirst\b|первый класс|ファースト/.test(t)) return "first";
  if (/business|бизнес|ビジネス/.test(t)) return "business";
  if (/economy|эконом|エコノミー|普通席/.test(t)) return "economy";
  return null;
}

type Occ = { line: number; col: number; airline: string; no: string; operating: boolean };

/** Ближайший рейс для строки (при равенстве — тот, что выше: «рейс, затем детали»).
 * Рейс из того же абзаца (без пустых строк между) всегда главнее. */
function nearest(occ: Occ[], line: number, para: number[], maxDist = 6): number {
  let best = -1;
  let bestD = Infinity;
  occ.forEach((o, i) => {
    const other = para[o.line] === para[line] ? 0 : 100;
    const d = Math.abs(o.line - line) + (o.line > line ? 0.5 : 0) + other;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return bestD % 100 <= maxDist ? best : -1;
}

function inferYear(v: DateV, ref: { y: number; m: number; d: number }): number {
  if (v.y) return v.y;
  const t = (y: number) => Date.UTC(y, v.m - 1, v.d);
  // Ближайшая дата не раньше, чем за 2 недели до опорной (выписка билета или сегодня).
  return t(ref.y) >= Date.UTC(ref.y, ref.m - 1, ref.d) - 14 * 86400000 ? ref.y : ref.y + 1;
}

/** Разбор текста. today — «YYYY-MM-DD» (для дат без года, если в тексте нет даты выписки). */
export function heuristicParse(raw: string, ref: Ref, today: string): ParsedTicket | null {
  const text = raw.normalize("NFKC").replace(/\r/g, "");
  const lines = text.split("\n");
  let p = 0;
  const para = lines.map((l) => (l.trim() ? p : ++p));

  // ===== рейсы =====
  const occ: Occ[] = [];
  lines.forEach((l, line) => {
    for (const m of matches(FLIGHT_RE, l)) {
      const airline = m[1] ?? "";
      if (!ref.airlines.get(airline)) continue;
      const before = l.slice(0, m.index);
      occ.push({
        line,
        col: m.index,
        airline,
        no: (m[2] ?? "").replace(/^0+(?=\d)/, ""),
        operating: OPERATED_RE.test(before),
      });
    }
  });
  const flights = occ.filter((o) => !o.operating);
  if (!flights.length) return null;

  // ===== сущности по строкам =====
  type Seg = {
    o: Occ;
    dates: Hit<DateV>[];
    times: Hit<{ t: string; plus: number }>[];
    airports: Hit<{ code: string; byName: boolean }>[];
    lines: Set<number>;
  };
  const segs: Seg[] = flights.map((o) => ({
    o,
    dates: [],
    times: [],
    airports: [],
    lines: new Set(),
  }));
  let issue: DateV | null = null;
  lines.forEach((l, line) => {
    const dates = findDates(l);
    if (ISSUE_RE.test(l)) {
      issue ??= dates[0]?.v ?? null;
      return;
    }
    const i = nearest(flights, line, para);
    const s = segs[i];
    if (!s) return;
    s.lines.add(line);
    for (const d of dates) s.dates.push({ line, col: d.col, v: d.v });
    for (const t of findTimes(l)) s.times.push({ line, col: t.col, v: { t: t.v, plus: t.plus } });
    for (const a of findAirports(l, ref))
      s.airports.push({ line, col: a.col, v: { code: a.v, byName: a.byName } });
  });

  const issueD = issue as DateV | null;
  const todayD = { y: +today.slice(0, 4), m: +today.slice(5, 7), d: +today.slice(8, 10) };
  const firstFull = segs.flatMap((s) => s.dates).find((d) => d.v.y)?.v;
  const base =
    issueD?.y != null
      ? { y: issueD.y, m: issueD.m, d: issueD.d }
      : firstFull?.y
        ? { y: firstFull.y, m: firstFull.m, d: 1 }
        : todayD;

  const byPos = <T>(a: Hit<T>, b: Hit<T>) => a.line - b.line || a.col - b.col;
  const segments: ParsedSegment[] = segs.map((s) => {
    const { o } = s;
    // Дата: ближайшая по строкам к рейсу.
    const d = [...s.dates].sort(
      (a, b) => Math.abs(a.line - o.line) - Math.abs(b.line - o.line) || byPos(a, b),
    )[0];
    const depDate = d ? iso({ y: inferYear(d.v, base), m: d.v.m, d: d.v.d }) : null;
    // Прилёт другой датой: вторая дата через 1–2 дня после вылета.
    let arrDate: string | null = null;
    if (d && depDate) {
      const t0 = Date.parse(depDate);
      for (const x of s.dates) {
        const t = Date.parse(iso({ y: inferYear(x.v, base), m: x.v.m, d: x.v.d }));
        const diff = (t - t0) / 86400000;
        if (diff >= 1 && diff <= 2) arrDate = new Date(t).toISOString().slice(0, 10);
      }
    }
    const times = [...s.times].sort(byPos);
    const airports = [...s.airports].sort(byPos).filter((a, i, arr) => {
      const prev = arr[i - 1];
      return !prev || prev.v.code !== a.v.code;
    });
    const dep = airports[0];
    const arr = airports.find((a) => a.v.code !== dep?.v.code);
    const arrTime = times[1];
    if (!arrDate && depDate && arrTime?.v.plus) {
      const t = Date.parse(depDate) + arrTime.v.plus * 86400000;
      arrDate = new Date(t).toISOString().slice(0, 10);
    }
    const ctx = [...s.lines]
      .sort((a, b) => a - b)
      .map((i) => lines[i] ?? "")
      .join("\n");
    const operating = occ.find(
      (x) => x.operating && nearest(flights, x.line, para) === flights.indexOf(o),
    );
    const seat = /(?:seat|место|座席)[\s:：]*(\d{1,2}[A-K])(?![A-Za-z0-9])/i.exec(ctx)?.[1] ?? null;
    const fare =
      /(?:class|класс)[^\n(]{0,20}\(([A-Z])\)/i.exec(ctx)?.[1] ??
      /(?:booking class|класс бронирования)[\s:：]*([A-Z])(?![A-Za-z])/i.exec(ctx)?.[1] ??
      null;
    const aircraft =
      /\b(Airbus|Boeing|Embraer|Bombardier|ATR|Sukhoi|Superjet|De Havilland|Comac)\s?[A-Z]?[0-9][\w-]*/i.exec(
        ctx,
      )?.[0] ?? null;
    const year = d?.v.y != null;
    return {
      dep_iata: dep?.v.code ?? null,
      arr_iata: arr?.v.code ?? null,
      dep_date: depDate,
      dep_time: times[0]?.v.t ?? null,
      arr_date: arrDate,
      arr_time: arrTime?.v.t ?? null,
      marketing_airline: o.airline,
      marketing_flight_no: o.no,
      operating_airline: operating?.airline ?? null,
      operating_flight_no: operating?.no ?? null,
      cabin: cabinOf(ctx),
      fare_class: fare,
      seat,
      aircraft,
      confidence: {
        dep_iata: dep ? (dep.v.byName ? 0.5 : 0.7) : 0,
        arr_iata: arr ? (arr.v.byName ? 0.5 : 0.7) : 0,
        dep_date: d ? (year ? 0.7 : 0.5) : 0,
        dep_time: times[0] ? 0.7 : 0,
        arr_time: arrTime ? 0.6 : 0,
        flight_no: 0.8,
      },
    };
  });

  // ===== дубли (сводка + подробности одного рейса) =====
  const filled = (s: ParsedSegment) =>
    Object.values(s).filter((v) => v !== null && typeof v !== "object").length;
  const merged: ParsedSegment[] = [];
  for (const s of segments) {
    const same = merged.find(
      (x) =>
        x.marketing_airline === s.marketing_airline &&
        x.marketing_flight_no === s.marketing_flight_no &&
        (!x.dep_date || !s.dep_date || x.dep_date === s.dep_date),
    );
    if (!same) {
      merged.push(s);
      continue;
    }
    const [main, extra] = filled(same) >= filled(s) ? [same, s] : [s, same];
    const out = { ...main, confidence: { ...main.confidence } };
    for (const k of Object.keys(out) as (keyof ParsedSegment)[])
      if (out[k] === null && extra[k] !== null) (out as Record<string, unknown>)[k] = extra[k];
    merged[merged.indexOf(same)] = out;
  }
  const useful = merged.filter((s) => s.dep_iata || s.dep_time || s.dep_date);
  if (!useful.length) return null;

  // ===== пассажиры, билеты, PNR =====
  const passengers: { name: string; line: number; ticket: string | null }[] = [];
  lines.forEach((l, line) => {
    for (const m of matches(NAME_RE, l)) {
      const name = `${m[1]}/${m[2]}${m[3] ? ` ${m[3]}` : ""}`.trim();
      if (!m[2] || (m[1] ?? "").length < 2) continue;
      if (!passengers.some((p) => p.name === name)) passengers.push({ name, line, ticket: null });
    }
  });
  if (!passengers.length) {
    // «SIDOROVA ANNA» под заголовком «Пассажиры/Passengers».
    lines.forEach((l, line) => {
      if (!/passeng|пассажир|搭乗者|お名前/i.test(l)) return;
      for (let j = line; j <= line + 4 && j < lines.length; j++) {
        const t = (lines[j] ?? "").replace(/^.*?[:：]\s*/, "").trim();
        const m = /^([A-Z][A-Z'-]+(?: [A-Z][A-Z'-]+){1,3})(?:\s|$)/.exec(t);
        if (m?.[1] && !passengers.some((p) => p.name === m[1]))
          passengers.push({ name: m[1], line: j, ticket: null });
      }
    });
  }
  const tickets: { n: string; line: number }[] = [];
  lines.forEach((l, line) => {
    for (const m of matches(TICKET_RE, l)) tickets.push({ n: `${m[1]}${m[2]}`, line });
  });
  for (const t of tickets) {
    const free = passengers.filter((p) => !p.ticket);
    const p = free.sort((a, b) => Math.abs(a.line - t.line) - Math.abs(b.line - t.line))[0];
    if (p && Math.abs(p.line - t.line) <= 3) p.ticket = t.n;
  }
  // После метки — первый «токен» из 5–8 заглавных букв/цифр (с цифрой или из 6 букв).
  let pnr: string | null = null;
  for (const m of matches(PNR_RE, text)) {
    const after =
      text.slice(m.index + m[0].length, m.index + m[0].length + 60).split("\n")[0] ?? "";
    pnr =
      after
        .split(/[^A-Za-z0-9]+/)
        .find((v) => /^[A-Z0-9]{5,8}$/.test(v) && /\d|^[A-Z]{6}$/.test(v)) ?? null;
    if (pnr) break;
  }
  const issuing =
    (tickets[0] && TICKET_PREFIX[tickets[0].n.slice(0, 3)]) || useful[0]?.marketing_airline || null;

  // Класс обслуживания для всей брони, если в сегментах не найден.
  const cabinAll = cabinOf(text);
  for (const s of useful) s.cabin ??= cabinAll;

  const booking: ParsedBooking = {
    pnr,
    issuing_airline: issuing,
    booked_at: issueD?.y ? iso({ y: issueD.y, m: issueD.m, d: issueD.d }) : null,
    currency: null,
    total_price: null,
    passengers: passengers.map((p) => ({ name: p.name, ticket_number: p.ticket })),
    segments: useful,
  };
  return { bookings: [booking] };
}
