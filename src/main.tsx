import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { registerSW } from "virtual:pwa-register";
import { CACHE_BUSTER, CACHE_MAX_AGE, idbPersister, persistable } from "./data/offline";
import { qc } from "./data/queries";
import { syncDocument } from "./lib/i18n";
import { warmReferenceCache } from "./lib/reference";
import { initTheme } from "./lib/theme";
import { router } from "./router";

initTheme();
syncDocument();
registerSW({ immediate: true });
warmReferenceCache();

// biome-ignore lint/style/noNonNullAssertion: root exists in index.html
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Кеш журнала в IndexedDB: в авиарежиме список, карточки, глобус и статистика работают. */}
    <PersistQueryClientProvider
      client={qc}
      persistOptions={{
        persister: idbPersister,
        maxAge: CACHE_MAX_AGE,
        buster: CACHE_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.state.status === "success" && persistable(q.queryKey),
          shouldDehydrateMutation: () => false,
        },
      }}
    >
      <RouterProvider router={router} />
    </PersistQueryClientProvider>
  </StrictMode>,
);
