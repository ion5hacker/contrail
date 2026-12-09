// Экран проверки распознанного билета: правка полей, «кто я», попутчики, дубли, сохранение.
import { Bot, CopyCheck, Info, Loader2, Save, TriangleAlert } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { isOnline } from "../data/offline";
import { qc, useAirlines, useAirports } from "../data/queries";
import { useProfile } from "../data/useProfile";
import type { FormValues } from "../lib/flightForm";
import { CABINS } from "../lib/flights";
import { m, useLocale } from "../lib/i18n";
import { type Recognized, type SegErrors, saveImport, validateDrafts } from "../lib/importTicket";
import type { Draft, DraftSegment, SegAction } from "../lib/parser/review";
import { airlineLabel, airportLabel } from "../lib/reference";
import { toast } from "../lib/store";
import { cabinLabel } from "./BoardingPass";
import { formErrText, Segmented, saveErrorText } from "./FlightForm";
import { Screen } from "./Screen";

const input =
  "w-full min-w-0 rounded-xl border bg-surface2 px-3 py-2.5 text-base outline-none focus:border-accent";
const tone = (low?: boolean, err?: boolean) =>
  err ? "border-red-400" : low ? "border-amber-400 bg-amber-400/10" : "border-line";

function F({
  label,
  low,
  error,
  children,
}: {
  label: string;
  low?: boolean;
  error?: string;
  children: (cls: string, id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="px-1 text-xs font-medium text-muted">
        {label}
      </label>
      {children(`${input} ${tone(low, Boolean(error))}`, id)}
      {error && <span className="px-1 text-xs text-red-400">{error}</span>}
    </div>
  );
}

function SegmentCard({
  n,
  seg,
  errors,
  onChange,
  onAction,
}: {
  n: number;
  seg: DraftSegment;
  errors?: SegErrors;
  onChange: (patch: Partial<FormValues>) => void;
  onAction: (a: SegAction) => void;
}) {
  const locale = useLocale();
  const airports = useAirports().data;
  const airlines = useAirlines().data;
  const v = seg.values;
  const skip = seg.action === "skip";
  const err = (k: keyof FormValues) => {
    const e = errors?.[k];
    return e ? formErrText(e) : undefined;
  };
  const city = (code: string) => {
    const a = code.length === 3 ? airports?.get(code) : undefined;
    return a ? airportLabel(a, locale).city : "";
  };
  const al = v.airline.length === 2 ? airlines?.get(v.airline) : undefined;
  const up = (k: keyof FormValues, max: number) => (e: { target: { value: string } }) =>
    onChange({ [k]: e.target.value.toUpperCase().slice(0, max) });

  return (
    <section
      className={`glass mb-4 rounded-card p-4 transition-opacity ${skip ? "opacity-60" : ""}`}
    >
      <div className="mb-3 flex items-center gap-2">
        <h3 className="flex-1 font-semibold">
          {m.reviewSegment({ n })}
          <span className="ml-2 font-mono text-accent">
            {v.airline} {v.flightNo}
          </span>
        </h3>
      </div>
      {seg.duplicateOf && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-amber-400/10 px-3 py-2 text-sm">
          <CopyCheck size={16} className="shrink-0 text-amber-400" /> {m.reviewDuplicate()}
        </p>
      )}
      <div className="mb-3">
        <Segmented<SegAction>
          value={seg.action}
          options={seg.duplicateOf ? ["merge", "skip"] : ["new", "skip"]}
          label={(a) =>
            a === "merge" ? m.reviewMerge() : a === "skip" ? m.reviewSkip() : m.reviewInclude()
          }
          onChange={onAction}
        />
      </div>
      {!skip && (
        <div className="grid grid-cols-2 gap-3">
          <F label={m.from()} low={seg.low.dep} error={err("dep")}>
            {(c, id) => (
              <>
                <input
                  id={id}
                  className={`${c} font-mono text-xl font-bold`}
                  value={v.dep}
                  onChange={up("dep", 3)}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <span className="truncate px-1 text-xs text-muted">{city(v.dep)}</span>
              </>
            )}
          </F>
          <F label={m.to()} low={seg.low.arr} error={err("arr")}>
            {(c, id) => (
              <>
                <input
                  id={id}
                  className={`${c} font-mono text-xl font-bold`}
                  value={v.arr}
                  onChange={up("arr", 3)}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <span className="truncate px-1 text-xs text-muted">{city(v.arr)}</span>
              </>
            )}
          </F>
          <F label={m.date()} low={seg.low.depDate} error={err("depDate")}>
            {(c, id) => (
              <input
                id={id}
                type="date"
                className={c}
                value={v.depDate}
                onChange={(e) => onChange({ depDate: e.target.value })}
              />
            )}
          </F>
          <F label={m.departure()} low={seg.low.depTime} error={err("depTime")}>
            {(c, id) => (
              <input
                id={id}
                type="time"
                className={c}
                value={v.depTime}
                onChange={(e) => onChange({ depTime: e.target.value })}
              />
            )}
          </F>
          <F label={m.arrDate()} low={seg.low.arrDate} error={err("arrDate")}>
            {(c, id) => (
              <input
                id={id}
                type="date"
                className={c}
                value={v.arrDate}
                onChange={(e) => onChange({ arrDate: e.target.value })}
              />
            )}
          </F>
          <F label={m.arrival()} low={seg.low.arrTime} error={err("arrTime")}>
            {(c, id) => (
              <input
                id={id}
                type="time"
                className={c}
                value={v.arrTime}
                onChange={(e) => onChange({ arrTime: e.target.value })}
              />
            )}
          </F>
          <F label={m.airline()} low={seg.low.airline} error={err("airline")}>
            {(c, id) => (
              <>
                <input
                  id={id}
                  className={`${c} font-mono`}
                  value={v.airline}
                  onChange={up("airline", 2)}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <span className="truncate px-1 text-xs text-muted">
                  {al ? airlineLabel(al, locale) : ""}
                </span>
              </>
            )}
          </F>
          <F label={m.flightNo()} low={seg.low.flightNo} error={err("flightNo")}>
            {(c, id) => (
              <input
                id={id}
                className={`${c} font-mono`}
                value={v.flightNo}
                inputMode="numeric"
                onChange={up("flightNo", 5)}
                autoComplete="off"
              />
            )}
          </F>
          <F label={m.cabin()}>
            {(c, id) => (
              <select
                id={id}
                className={c}
                value={v.cabin}
                onChange={(e) => onChange({ cabin: e.target.value as FormValues["cabin"] })}
              >
                {CABINS.map((k) => (
                  <option key={k} value={k}>
                    {cabinLabel(k)}
                  </option>
                ))}
              </select>
            )}
          </F>
          <F label={m.seat()} error={err("seat")}>
            {(c, id) => (
              <input
                id={id}
                className={`${c} font-mono`}
                value={v.seat}
                onChange={up("seat", 4)}
                autoCapitalize="characters"
                autoComplete="off"
              />
            )}
          </F>
        </div>
      )}
    </section>
  );
}

function Passengers({ d, onChange }: { d: Draft; onChange: (d: Draft) => void }) {
  if (!d.passengers.length) return null;
  const ask = !d.meAuto;
  return (
    <section className="glass mb-4 rounded-card p-4">
      <h3 className="mb-1 text-sm font-medium text-muted">{m.reviewPassengers()}</h3>
      {ask && <p className="mb-3 text-sm">{m.reviewWhoAmI()}</p>}
      <ul className="flex flex-col gap-2">
        {d.passengers.map((p) => {
          const isMe = d.me === p.key;
          return (
            <li key={p.key} className="rounded-2xl border border-line p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.display}</p>
                  <p className="truncate font-mono text-xs text-muted">
                    {p.raw}
                    {p.ticket ? ` · ${p.ticket}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={isMe}
                  onClick={() =>
                    onChange({
                      ...d,
                      me: isMe ? null : p.key,
                      passengers: d.passengers.map((x) =>
                        x.key === p.key ? { ...x, include: isMe } : x,
                      ),
                    })
                  }
                  className={`shrink-0 rounded-pill border px-3 py-1.5 text-sm ${
                    isMe ? "border-accent bg-surface2 text-accent" : "border-line text-muted"
                  }`}
                >
                  {m.reviewMe()}
                </button>
              </div>
              {!isMe && (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={p.include}
                    className="size-5 accent-(--accent)"
                    onChange={(e) =>
                      onChange({
                        ...d,
                        passengers: d.passengers.map((x) =>
                          x.key === p.key ? { ...x, include: e.target.checked } : x,
                        ),
                      })
                    }
                  />
                  <span className="flex-1">{m.reviewAddCompanion()}</span>
                  <span className="text-xs text-muted">
                    {p.companionId ? m.reviewKnownCompanion() : m.reviewNewCompanion()}
                  </span>
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {ask && d.me === null && <p className="mt-2 text-xs text-muted">{m.reviewNotMe()}</p>}
    </section>
  );
}

export function ReviewImport({
  rec,
  onRestart,
  onDone,
}: {
  rec: Recognized;
  onRestart: () => void;
  onDone: () => void;
}) {
  const airports = useAirports().data;
  const profile = useProfile().data;
  const [drafts, setDrafts] = useState(rec.drafts);
  const [errors, setErrors] = useState<Record<string, SegErrors>>({});
  const [savePdf, setSavePdf] = useState(true);
  const [saving, setSaving] = useState(false);

  const setDraft = (bi: number, d: Draft) => setDrafts((l) => l.map((x, i) => (i === bi ? d : x)));
  const setSeg = (bi: number, si: number, f: (s: DraftSegment) => DraftSegment) =>
    setDrafts((l) =>
      l.map((d, i) =>
        i === bi ? { ...d, segments: d.segments.map((s, j) => (j === si ? f(s) : s)) } : d,
      ),
    );

  const count = drafts.reduce(
    (n, d) => n + d.segments.filter((s) => s.action !== "skip").length,
    0,
  );
  const lowAny = drafts.some((d) => d.segments.some((s) => Object.keys(s.low).length));

  const save = async () => {
    if (!airports || saving) return;
    if (!isOnline()) return toast(m.errOffline());
    const r = validateDrafts(drafts, airports.get);
    setErrors(r.errors);
    if (Object.keys(r.errors).length) {
      toast(m.reviewFixErrors());
      return;
    }
    setSaving(true);
    try {
      const n = await saveImport(rec, drafts, r.flights, {
        savePdf,
        passportName: profile?.passport_name_latin ?? null,
      });
      await Promise.all(
        ["flights", "companions", "profile"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast(m.reviewSaved({ count: n }), "info");
      onDone();
    } catch (e) {
      toast(saveErrorText(e));
      setSaving(false);
    }
  };

  const note =
    rec.parser === "ai"
      ? null
      : rec.aiNote === "limit"
        ? m.reviewAiLimit()
        : rec.aiNote === "unavailable"
          ? m.reviewAiUnavailable()
          : null;

  return (
    <Screen
      title={m.reviewTitle()}
      action={
        <button type="button" onClick={onRestart} className="px-2 text-sm text-accent">
          {m.reviewStartOver()}
        </button>
      }
    >
      <div className="mb-4 flex flex-col gap-2 text-sm">
        <p className="flex items-center gap-2">
          <Bot size={16} className={rec.parser === "ai" ? "text-accent" : "text-amber-400"} />
          {rec.parser === "ai" ? m.reviewViaAi() : m.reviewViaHeuristic()}
        </p>
        {note && <p className="text-muted">{note}</p>}
        {rec.source?.alreadyImported && (
          <p className="flex items-center gap-2 text-amber-400">
            <TriangleAlert size={16} /> {m.reviewDocDup()}
          </p>
        )}
        {lowAny && (
          <p className="flex items-center gap-2 text-muted">
            <Info size={16} className="text-amber-400" /> {m.reviewLowHint()}
          </p>
        )}
      </div>

      {drafts.map((d, bi) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: брони не переупорядочиваются
        <div key={`${bi}-${d.pnr}`}>
          {d.pnr && (
            <h2 className="mb-2 px-1 font-mono text-sm text-muted">
              {m.reviewBooking({ pnr: d.pnr })}
            </h2>
          )}
          <Passengers d={d} onChange={(x) => setDraft(bi, x)} />
          {d.segments.map((s, si) => (
            <SegmentCard
              key={s.key}
              n={si + 1}
              seg={s}
              errors={errors[`${bi}:${si}`]}
              onChange={(patch) => {
                setSeg(bi, si, (x) => ({ ...x, values: { ...x.values, ...patch } }));
                setErrors((e) => {
                  const k = `${bi}:${si}`;
                  const cur = { ...e[k] };
                  for (const f of Object.keys(patch)) delete cur[f as keyof FormValues];
                  return { ...e, [k]: cur };
                });
              }}
              onAction={(a) => setSeg(bi, si, (x) => ({ ...x, action: a }))}
            />
          ))}
        </div>
      ))}

      {rec.source && (
        <label className="glass mb-4 flex items-center gap-3 rounded-card p-4">
          <input
            type="checkbox"
            checked={savePdf}
            onChange={(e) => setSavePdf(e.target.checked)}
            className="size-5 accent-(--accent)"
          />
          <span className="min-w-0 flex-1">
            {m.reviewSavePdf()}
            <span className="block truncate text-xs text-muted">{rec.source.file.name}</span>
          </span>
        </label>
      )}

      <div
        className="sticky pt-2"
        style={{ bottom: "calc(max(env(safe-area-inset-bottom), 12px) + 84px)" }}
      >
        <button
          type="button"
          disabled={!count || saving || !airports}
          onClick={() => void save()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 font-semibold text-on-accent shadow-card disabled:opacity-50"
        >
          {saving ? (
            <Loader2 size={20} className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Save size={20} />
          )}
          {count ? m.reviewSaveN({ count }) : m.reviewNothing()}
        </button>
      </div>
    </Screen>
  );
}
