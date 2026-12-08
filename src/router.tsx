import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { Fragment } from "react";
import { AuthGate } from "./components/AuthGate";
import { TabBar } from "./components/TabBar";
import { useLocale } from "./lib/i18n";
import { About } from "./routes/About";
import { Flights } from "./routes/Flights";
import { Profile } from "./routes/Profile";
import { Globe, Import, Stats } from "./routes/Stubs";

// key={locale}: смена языка мгновенно перерисовывает весь интерфейс.
function Root() {
  const locale = useLocale();
  return (
    <AuthGate>
      <Fragment key={locale}>
        <Outlet />
        <TabBar />
      </Fragment>
    </AuthGate>
  );
}

const root = createRootRoute({ component: Root });
const r = <P extends string>(path: P, component: () => React.JSX.Element) =>
  createRoute({ getParentRoute: () => root, path, component });

const index = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/flights" });
  },
});

const routeTree = root.addChildren([
  index,
  r("/flights", Flights),
  r("/globe", Globe),
  r("/stats", Stats),
  r("/profile", Profile),
  r("/import", Import),
  r("/about", About),
]);

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  defaultViewTransition: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
