import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { countryName, m, useLocale } from "../lib/i18n";
import { type Airport, airportLabel, type Index, loadAirports } from "../lib/reference";

/** Поле поиска аэропорта с автодополнением (код, город, название на ru/en/ja). */
export function AirportPicker({
  onPick,
  onCancel,
}: {
  onPick: (a: Airport) => void;
  onCancel: () => void;
}) {
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState<Index<Airport> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadAirports().then(setIdx, () => setFailed(true));
  }, []);

  const results = idx && q ? idx.search(q) : [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface2 px-3 focus-within:border-accent">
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
          placeholder={m.searchAirport()}
          aria-label={m.searchAirport()}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" onClick={onCancel} aria-label={m.cancel()} className="p-1 text-muted">
          <X size={18} />
        </button>
      </div>
      {failed && <p className="text-sm text-red-400">{m.loadFailed()}</p>}
      {!idx && !failed && q && <p className="text-sm text-muted">{m.loading()}</p>}
      {idx && q && !results.length && <p className="text-sm text-muted">{m.noResults()}</p>}
      <ul className="flex flex-col">
        {results.map((a) => {
          const l = airportLabel(a, locale);
          return (
            <li key={a.iata}>
              <button
                type="button"
                onClick={() => onPick(a)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left active:bg-surface2"
              >
                <span className="w-12 shrink-0 font-mono text-lg font-semibold text-accent">
                  {a.iata}
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{l.city}</span>
                  <span className="block truncate text-sm text-muted">
                    {l.name} · {countryName(a.country, locale)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
