import { Placeholder, Screen } from "../components/Screen";
import { m } from "../lib/i18n";

export const Stats = () => (
  <Screen title={m.tabStats()}>
    <Placeholder text={m.statsSoon()} />
  </Screen>
);
