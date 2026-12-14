import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";
import { Fragment } from "react";
import { AuthGate } from "./components/AuthGate";
import { DesktopExtras, SideNav } from "./components/Desktop";
import { ErrorScreen } from "./components/ErrorScreen";
import { FlightFormHost } from "./components/forms";
import { TabBar } from "./components/TabBar";
import { Toaster } from "./components/Toaster";
import { useLocale } from "./lib/i18n";
import { useDesktop } from "./lib/media";
import { About } from "./routes/About";
import { CompanionDetail, Companions } from "./routes/Companions";
import { FlightDetail } from "./routes/FlightDetail";
import { FlightsIndex, FlightsShell } from "./routes/Flights";
import { Profile } from "./routes/Profile";

// key={locale}: смена языка мгновенно перерисовывает весь интерфейс.
// Десктоп: боковое меню слева вместо таб-бара; Outlet в одной и той же обёртке — при смене
// ширины окна экран не пересоздаётся.
function Root() {
  const locale = useLocale();
  const desktop = useDesktop();
  return (
    <AuthGate>
      <Fragment key={locale}>
        <div className={desktop ? "h-full pl-(--nav-w)" : "h-full"}>
          <Outlet />
        </div>
        {desktop ? (
          <>
            <SideNav />
            <DesktopExtras />
          </>
        ) : (
          <TabBar />
        )}
        <FlightFormHost />
      </Fragment>
      <Toaster />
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

// Журнал — общий родитель списка и карточки: на десктопе список остаётся на месте
// (прокрутка, поиск), справа меняется карточка.
const flights = createRoute({
  getParentRoute: () => root,
  path: "/flights",
  component: FlightsShell,
});

const routeTree = root.addChildren([
  index,
  flights.addChildren([
    createRoute({ getParentRoute: () => flights, path: "/", component: FlightsIndex }),
    createRoute({
      getParentRoute: () => flights,
      path: "$id",
      component: function FlightRoute() {
        const { id } = useParams({ from: "/flights/$id" });
        return <FlightDetail id={id} />;
      },
    }),
  ]),
  createRoute({
    getParentRoute: () => root,
    path: "/globe",
    // Экран глобуса — отдельный чанк; сам globe.gl/three.js грузится из него ещё одним чанком.
    component: lazyRouteComponent(() => import("./routes/Globe"), "Globe"),
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/stats",
    // Статистика (агрегаты, графики, мили) — отдельный чанк; итоги года и картинка — ещё позже.
    component: lazyRouteComponent(() => import("./routes/Stats"), "Stats"),
  }),
  r("/profile", Profile),
  createRoute({
    getParentRoute: () => root,
    path: "/import",
    // Импорт (парсер, экран проверки) — отдельный чанк; pdf.js грузится ещё позже.
    component: lazyRouteComponent(() => import("./routes/Import"), "Import"),
  }),
  r("/about", About),
  r("/companions", Companions),
  createRoute({
    getParentRoute: () => root,
    path: "/companions/$id",
    component: function CompanionRoute() {
      const { id } = useParams({ from: "/companions/$id" });
      return <CompanionDetail id={id} />;
    },
  }),
]);

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  defaultViewTransition: true,
  defaultErrorComponent: ErrorScreen,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
