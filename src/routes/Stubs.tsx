import { openFlightForm } from "../components/FlightForm";
import { Placeholder, Screen } from "../components/Screen";
import { m } from "../lib/i18n";

export const Globe = () => (
  <Screen title={m.tabGlobe()}>
    <Placeholder text={m.globeSoon()} />
  </Screen>
);
export const Stats = () => (
  <Screen title={m.tabStats()}>
    <Placeholder text={m.statsSoon()} />
  </Screen>
);
export const Import = () => (
  <Screen title={m.importTitle()}>
    <Placeholder text={m.importSoon()} />
    <button
      type="button"
      onClick={() => openFlightForm()}
      className="mt-4 rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 font-semibold text-on-accent"
    >
      {m.addManually()}
    </button>
  </Screen>
);
