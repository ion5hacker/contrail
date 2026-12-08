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
  </Screen>
);
