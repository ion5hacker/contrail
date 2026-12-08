import { useAirlines, useAirports } from "../data/queries";
import { countryName, m, useLocale } from "../lib/i18n";
import { type Airline, type Airport, airlineLabel, airportLabel } from "../lib/reference";
import { SearchPicker } from "./SearchPicker";

/** Поиск аэропорта: код, город, название на ru/en/ja. */
export function AirportPicker({
  onPick,
  onCancel,
}: {
  onPick: (a: Airport) => void;
  onCancel: () => void;
}) {
  const locale = useLocale();
  const q = useAirports();
  return (
    <SearchPicker
      index={q.data}
      failed={q.isError}
      placeholder={m.searchAirport()}
      onPick={onPick}
      onCancel={onCancel}
      render={(a) => {
        const l = airportLabel(a, locale);
        return (
          <>
            <span className="w-12 shrink-0 font-mono text-lg font-semibold text-accent">
              {a.iata}
            </span>
            <span className="min-w-0">
              <span className="block truncate">{l.city}</span>
              <span className="block truncate text-sm text-muted">
                {l.name} · {countryName(a.country, locale)}
              </span>
            </span>
          </>
        );
      }}
    />
  );
}

export function AirlinePicker({
  onPick,
  onCancel,
}: {
  onPick: (a: Airline) => void;
  onCancel: () => void;
}) {
  const locale = useLocale();
  const q = useAirlines();
  return (
    <SearchPicker
      index={q.data}
      failed={q.isError}
      placeholder={m.searchAirline()}
      onPick={onPick}
      onCancel={onCancel}
      render={(a) => (
        <>
          <span className="w-12 shrink-0 font-mono text-lg font-semibold text-accent">
            {a.iata}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{airlineLabel(a, locale)}</span>
            <span className="block truncate text-sm text-muted">
              {[a.icao, a.country && countryName(a.country, locale)].filter(Boolean).join(" · ")}
            </span>
          </span>
        </>
      )}
    />
  );
}
