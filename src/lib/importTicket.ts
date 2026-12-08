// Конвейер импорта: файл/текст → (ИИ | эвристика) → черновики для экрана проверки → сохранение.
import { normalizeTicket, type ParsedTicket } from "../../supabase/functions/_shared/ticket";
import { listCompanions } from "../data/companions";
import { listFlights } from "../data/flights";
import {
  findDocument,
  type ImportFlight,
  type ImportPayload,
  importBooking,
  parseTicket,
  uploadTicket,
} from "../data/imports";
import { updateProfile } from "../data/profile";
import { isConfigured } from "../data/supabase";
import { sha256Hex, toBase64 } from "./files";
import { type FormErr, type FormValues, validate } from "./flightForm";
import { heuristicParse } from "./parser/heuristic";
import { buildDraft, companionRefs, type Draft, type ParserKind } from "./parser/review";
import { type Airport, loadAirlines, loadAirports } from "./reference";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Меньше стольких символов (без пробелов) — считаем, что в PDF нет текстового слоя (скан). */
const MIN_TEXT = 40;

export type SourceFile = { file: File; sha256: string; alreadyImported: boolean };
export type Recognized = {
  drafts: Draft[];
  parser: ParserKind;
  /** Почему не ИИ (если ИИ был включён). */
  aiNote: "unavailable" | "limit" | null;
  source: SourceFile | null;
  raw: ParsedTicket;
};
export type Step = "reading" | "recognizing";

export class ImportError extends Error {
  constructor(public reason: "notPdf" | "tooBig" | "failed") {
    super(reason);
  }
}

const today = () => new Date().toLocaleDateString("sv-SE");

export async function recognize(
  input: { file: File } | { text: string },
  opts: { aiEnabled: boolean; passportName: string | null },
  onStep: (s: Step) => void,
): Promise<Recognized> {
  let text = "";
  let buf: ArrayBuffer | null = null;
  let source: SourceFile | null = null;

  if ("file" in input) {
    const { file } = input;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))
      throw new ImportError("notPdf");
    if (file.size > MAX_PDF_BYTES) throw new ImportError("tooBig");
    onStep("reading");
    buf = await file.arrayBuffer();
    const sha256 = await sha256Hex(buf);
    const dup = isConfigured ? await findDocument(sha256).catch(() => null) : null;
    source = { file, sha256, alreadyImported: Boolean(dup) };
    const { pdfText } = await import("./pdf");
    text = await pdfText(buf).catch(() => "");
  } else text = input.text;

  const hasText = text.replace(/\s/g, "").length >= MIN_TEXT;
  let ticket: ParsedTicket | null = null;
  let parser: ParserKind = "heuristic";
  let aiNote: Recognized["aiNote"] = null;

  if (opts.aiEnabled && isConfigured && (hasText || buf)) {
    onStep("recognizing");
    const r = await parseTicket(
      hasText ? { text } : { pdfBase64: toBase64(buf as ArrayBuffer) },
    ).catch(() => null);
    if (r?.ok) {
      ticket = r.ticket;
      parser = "ai";
    } else aiNote = r?.error === "limit" || r?.error === "quota" ? "limit" : "unavailable";
  }

  const [airports, airlines] = await Promise.all([loadAirports(), loadAirlines()]);
  if (!ticket && hasText) {
    onStep("recognizing");
    ticket = normalizeTicket(heuristicParse(text, { airports, airlines }, today()));
  }
  if (!ticket) throw new ImportError("failed");

  const [companions, flights] = isConfigured
    ? await Promise.all([listCompanions(), listFlights()]).catch(() => [[], []] as const)
    : [[], []];
  const drafts = ticket.bookings.map((b) =>
    buildDraft(b, {
      airport: airports.get,
      airline: airlines.get,
      passportName: opts.passportName,
      companions: [...companions],
      flights: [...flights],
      today: today(),
    }),
  );
  return { drafts, parser, aiNote, source, raw: ticket };
}

export type SegErrors = Partial<Record<keyof FormValues, FormErr>>;

/** Проверка всех сегментов; ключ — «бронь:сегмент». */
export function validateDrafts(
  drafts: Draft[],
  airport: (c: string) => Airport | undefined,
): { errors: Record<string, SegErrors>; flights: ImportFlight[][] } {
  const errors: Record<string, SegErrors> = {};
  const flights = drafts.map((d, bi) => {
    const refs = companionRefs(d).refs;
    const out: ImportFlight[] = [];
    d.segments.forEach((s, si) => {
      if (s.action === "skip") return;
      const r = validate({ ...s.values, companionIds: [] }, airport);
      if (!r.ok) errors[`${bi}:${si}`] = r.errors;
      else
        out.push({
          action: s.action === "merge" && s.duplicateOf ? "merge" : "new",
          existingId: s.action === "merge" ? s.duplicateOf : null,
          input: r.input,
          companions: refs,
        });
    });
    return out;
  });
  return { errors, flights };
}

/** Сохраняет все брони; PDF загружается один раз. Возвращает число рейсов. */
export async function saveImport(
  rec: Recognized,
  drafts: Draft[],
  flights: ImportFlight[][],
  opts: { savePdf: boolean; passportName: string | null },
): Promise<number> {
  let document: ImportPayload["document"] = null;
  if (rec.source && opts.savePdf) {
    const path = await uploadTicket(rec.source.sha256, rec.source.file);
    document = {
      storage_path: path,
      original_name: rec.source.file.name,
      sha256: rec.source.sha256,
      parser: rec.parser,
      raw_json: rec.raw,
    };
  }
  let count = 0;
  for (const [i, d] of drafts.entries()) {
    const list = flights[i] ?? [];
    if (!list.length) continue;
    const ids = await importBooking({
      document,
      booking: {
        pnr: d.pnr,
        ticket_numbers: d.passengers.flatMap((p) => (p.ticket ? [p.ticket] : [])),
        issuing_airline: d.issuingAirline,
        booked_at: d.bookedAt,
      },
      newCompanions: companionRefs(d).newCompanions,
      flights: list,
    });
    count += ids.length;
  }
  // «Я» выбран вручную → запомнить имя из билета для следующих импортов.
  if (!opts.passportName) {
    const me = drafts
      .map((d) => d.passengers.find((p) => p.key === d.me))
      .find((p) => p !== undefined);
    if (me) {
      const name = me.raw
        .toUpperCase()
        .replace("/", " ")
        .replace(/\b(MR|MRS|MS|MISS|MSTR|DR)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (name) await updateProfile({ passport_name_latin: name });
    }
  }
  return count;
}
