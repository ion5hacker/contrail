import { Search, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { m } from "../lib/i18n";
import type { Index } from "../lib/reference";

/** Поле поиска по справочнику с выпадающими результатами. */
export function SearchPicker<T extends { iata: string; icao: string }>({
  index,
  failed,
  placeholder,
  render,
  onPick,
  onCancel,
}: {
  index: Index<T> | undefined;
  failed?: boolean;
  placeholder: string;
  render: (x: T) => ReactNode;
  onPick: (x: T) => void;
  onCancel: () => void;
}) {
  const [q, setQ] = useState("");
  const results = index && q ? index.search(q) : [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 rounded-2xl border border-accent bg-surface2 px-3">
        <Search size={18} className="shrink-0 text-muted" />
        <input
          // biome-ignore lint/a11y/noAutofocus: поле открывается по явному нажатию
          autoFocus
          type="search"
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="w-full bg-transparent py-3 text-base outline-none"
          placeholder={placeholder}
          aria-label={placeholder}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) {
              e.preventDefault();
              onPick(results[0]);
            }
          }}
        />
        <button type="button" onClick={onCancel} aria-label={m.cancel()} className="p-1 text-muted">
          <X size={18} />
        </button>
      </div>
      {failed && <p className="text-sm text-red-400">{m.loadFailed()}</p>}
      {!index && !failed && q && <p className="text-sm text-muted">{m.loading()}</p>}
      {index && q && !results.length && <p className="text-sm text-muted">{m.noResults()}</p>}
      <ul className="flex flex-col">
        {results.map((x) => (
          <li key={`${x.iata}-${x.icao}`}>
            <button
              type="button"
              onClick={() => onPick(x)}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left active:bg-surface2"
            >
              {render(x)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
