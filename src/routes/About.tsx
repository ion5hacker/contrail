import { Link } from "@tanstack/react-router";
import { ChevronLeft, ExternalLink, Plane } from "lucide-react";
import { useEffect, useState } from "react";
import { Screen } from "../components/Screen";
import { formatDate, m, useLocale } from "../lib/i18n";
import { loadAirlines, loadAirports } from "../lib/reference";
import { REFERENCE_BUILT } from "../lib/reference-files";

const sources: { label: () => string; name: string; url: string; license: string }[] = [
  {
    label: m.srcAirports,
    name: "OurAirports",
    url: "https://ourairports.com/data/",
    license: "Public Domain",
  },
  {
    label: m.srcAirlines,
    name: "OpenFlights",
    url: "https://openflights.org/data",
    license: "ODbL 1.0",
  },
  { label: m.srcNames, name: "Wikidata", url: "https://www.wikidata.org/", license: "CC0 1.0" },
  {
    label: m.srcTz,
    name: "timezone-boundary-builder",
    url: "https://github.com/evansiroky/timezone-boundary-builder",
    license: "ODbL 1.0",
  },
  {
    label: m.srcLand,
    name: "Natural Earth",
    url: "https://www.naturalearthdata.com/",
    license: "Public Domain",
  },
  {
    label: m.srcNight,
    name: "NASA Earth Observatory — Black Marble",
    url: "https://earthobservatory.nasa.gov/features/NightLights",
    license: "Public Domain",
  },
  {
    label: m.srcGlobe,
    name: "globe.gl, three.js",
    url: "https://globe.gl/",
    license: "MIT",
  },
  {
    label: m.srcFonts,
    name: "Inter, JetBrains Mono, Lucide",
    url: "https://lucide.dev/",
    license: "OFL 1.1 / ISC",
  },
];

export function About() {
  const locale = useLocale();
  const [counts, setCounts] = useState<[number, number] | null>(null);
  useEffect(() => {
    Promise.all([loadAirports(), loadAirlines()]).then(
      ([a, l]) => setCounts([a.all.length, l.all.length]),
      () => {},
    );
  }, []);

  return (
    <Screen title={m.about()}>
      <Link to="/profile" className="-mt-2 mb-3 flex items-center gap-1 text-accent">
        <ChevronLeft size={20} /> {m.tabProfile()}
      </Link>
      <section className="glass mb-4 flex items-center gap-4 rounded-card p-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-accent to-accent2 text-on-accent">
          <Plane size={28} />
        </div>
        <div>
          <p className="text-lg font-semibold">Contrail</p>
          <p className="text-sm text-muted">{m.version({ version: __APP_VERSION__ })}</p>
        </div>
      </section>
      <p className="mb-4 px-1">{m.aboutText()}</p>
      <section className="glass mb-4 rounded-card p-4">
        <h2 className="mb-1 text-sm font-medium text-muted">{m.dataSources()}</h2>
        <p className="mb-3 text-sm text-muted">
          {m.dataUpdated({ date: formatDate(REFERENCE_BUILT, { dateStyle: "long" }, locale) })}
          {counts &&
            ` · ${m.airportsCount({ count: counts[0] })}, ${m.airlinesCount({ count: counts[1] })}`}
        </p>
        <ul className="flex flex-col divide-y divide-line">
          {sources.map((s) => (
            <li key={s.name}>
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block">{s.label()}</span>
                  <span className="block truncate text-sm text-muted">
                    {s.name} · {s.license}
                  </span>
                </span>
                <ExternalLink size={16} className="shrink-0 text-muted" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
}
