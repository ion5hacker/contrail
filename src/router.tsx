import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { AuthGate } from "./components/AuthGate";
import { TabBar } from "./components/TabBar";
import { Flights } from "./routes/Flights";
import { Profile } from "./routes/Profile";
import { Globe, Import, Stats } from "./routes/Stubs";

const root = createRootRoute({
  component: () => (
    <AuthGate>
      <Outlet />
      <TabBar />
    </AuthGate>
  ),
});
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
