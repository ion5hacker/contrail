import { useNavigate } from "@tanstack/react-router";
import { ClipboardPaste, FileText, Loader2, Sparkles, TriangleAlert } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { openFlightForm } from "../components/forms";
import { ReviewImport } from "../components/ReviewImport";
import { Screen } from "../components/Screen";
import { useProfile } from "../data/useProfile";
import { m } from "../lib/i18n";
import { ImportError, type Recognized, recognize, type Step } from "../lib/importTicket";
import { pendingImport } from "../lib/store";

type Phase =
  | { k: "pick"; error?: string }
  | { k: "busy"; step: Step }
  | { k: "review"; rec: Recognized };

const errorText = (e: unknown) =>
  e instanceof ImportError && e.reason === "notPdf"
    ? m.importNotPdf()
    : e instanceof ImportError && e.reason === "tooBig"
      ? m.importTooBig()
      : m.importFailed();

export function Import() {
  const profile = useProfile().data;
  const nav = useNavigate();
  const [phase, setPhase] = useState<Phase>({ k: "pick" });
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (input: { file: File } | { text: string }) => {
    setPhase({ k: "busy", step: "file" in input ? "reading" : "recognizing" });
    try {
      const rec = await recognize(
        input,
        {
          aiEnabled: profile?.ai_parsing_enabled !== false,
          passportName: profile?.passport_name_latin ?? null,
        },
        (step) => setPhase({ k: "busy", step }),
      );
      setPhase({ k: "review", rec });
    } catch (e) {
      setPhase({ k: "pick", error: errorText(e) });
    }
  };

  // PDF брошен на окно с другого экрана (десктоп) — распознаём сразу
  // biome-ignore lint/correctness/useExhaustiveDependencies: один раз при открытии экрана
  useEffect(() => {
    const file = pendingImport.get();
    if (!file) return;
    pendingImport.set(null);
    void run({ file });
  }, []);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file && phase.k === "pick") void run({ file });
  };

  if (phase.k === "review")
    return (
      <ReviewImport
        rec={phase.rec}
        onRestart={() => setPhase({ k: "pick" })}
        onDone={() => nav({ to: "/flights" })}
      />
    );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: перетаскивание PDF на десктопе, есть кнопка выбора
    <div
      className="h-full"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
    >
      <Screen title={m.importTitle()}>
        {phase.k === "busy" ? (
          <div
            role="status"
            className="glass flex flex-col items-center gap-4 rounded-card px-6 py-14 text-center"
          >
            <Loader2 size={36} className="animate-spin text-accent motion-reduce:animate-none" />
            <p className="text-lg">
              {phase.step === "reading" ? m.importReading() : m.importRecognizing()}
            </p>
          </div>
        ) : (
          <>
            {phase.error && (
              <p
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm"
              >
                <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-400" />
                {phase.error}
              </p>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`glass mb-4 flex flex-col items-center gap-2 rounded-card border-2 border-dashed px-6 py-10 text-center transition-colors active:scale-[0.99] ${
                drag ? "border-accent" : "border-line"
              }`}
            >
              <span className="grid size-14 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 text-on-accent">
                <FileText size={26} />
              </span>
              <span className="text-lg font-semibold">
                {drag ? m.importDrop() : m.importPick()}
              </span>
              <span className="text-sm text-muted">{m.importPickHint()}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void run({ file });
              }}
            />

            <section className="glass mb-4 rounded-card p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-medium text-muted">
                <ClipboardPaste size={16} /> {m.importPaste()}
              </h2>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={5}
                placeholder={m.importPastePlaceholder()}
                className="w-full resize-y rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-base outline-none focus:border-accent"
              />
              <button
                type="button"
                disabled={text.trim().length < 20}
                onClick={() => void run({ text })}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-accent py-3 font-semibold text-accent disabled:opacity-40"
              >
                <Sparkles size={18} /> {m.importRecognize()}
              </button>
            </section>

            <button
              type="button"
              onClick={() => openFlightForm()}
              className="rounded-2xl border border-line py-3.5 text-base"
            >
              {m.addManually()}
            </button>
          </>
        )}
      </Screen>
    </div>
  );
}
