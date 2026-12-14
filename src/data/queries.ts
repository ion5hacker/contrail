// Хуки TanStack Query: кеш, оптимистичные изменения, откат при ошибке.
import { MutationCache, QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { loadAirlines, loadAirports } from "../lib/reference";
import {
  type Companion,
  createCompanion,
  deleteCompanion,
  listCompanions,
  updateCompanion,
} from "./companions";
import {
  createFlight,
  deleteFlight,
  type Flight,
  type FlightInput,
  listFlights,
  type MilesPatch,
  setFlightMiles,
  updateFlight,
} from "./flights";
import {
  deleteLoyalty,
  type LoyaltyInput,
  type LoyaltyProgram,
  listLoyalty,
  saveLoyalty,
} from "./loyalty";
import { assertOnline } from "./offline";

export const qc = new QueryClient({
  // Без сети любая запись сразу падает с OfflineError (до оптимистичного изменения),
  // а не встаёт в очередь, которая потеряется при закрытии приложения.
  mutationCache: new MutationCache({ onMutate: assertOnline }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Не выбрасывать неиспользуемые запросы: иначе они выпадут и из офлайн-кеша
      // (Infinity — без таймера; конечное значение > 24,8 сут переполняет setTimeout).
      gcTime: Number.POSITIVE_INFINITY,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: { networkMode: "always" },
  },
});

const K = {
  flights: ["flights"] as const,
  companions: ["companions"] as const,
  loyalty: ["loyalty"] as const,
};

/** Оптимистично меняет список в кеше; возвращает функцию отката. */
async function optimistic<T>(key: readonly unknown[], fn: (list: T[]) => T[]) {
  await qc.cancelQueries({ queryKey: key });
  const prev = qc.getQueryData<T[]>(key);
  qc.setQueryData<T[]>(key, (l) => fn(l ?? []));
  return () => qc.setQueryData(key, prev);
}

type Ctx = { rollback: () => void };
const rollback = (_e: unknown, _v: unknown, ctx: Ctx | undefined) => ctx?.rollback();

// ===== справочники =====
// offlineFirst: без сети запрос всё равно идёт — файлы отдаст кеш Service Worker.
export const useAirports = () =>
  useQuery({
    queryKey: ["ref", "airports"],
    queryFn: loadAirports,
    staleTime: Infinity,
    networkMode: "offlineFirst",
  });
export const useAirlines = () =>
  useQuery({
    queryKey: ["ref", "airlines"],
    queryFn: loadAirlines,
    staleTime: Infinity,
    networkMode: "offlineFirst",
  });

// ===== перелёты =====
export const useFlights = () => useQuery({ queryKey: K.flights, queryFn: listFlights });
/** Перелёт из уже загруженного журнала — для горячих клавиш, без запроса в сеть. */
export const cachedFlight = (id: string) =>
  qc.getQueryData<Flight[]>(K.flights)?.find((f) => f.id === id);

export type SaveFlightVars = { id?: string; input: FlightInput; companionIds: string[] };

export const useSaveFlight = () =>
  useMutation<Flight, Error, SaveFlightVars, Ctx>({
    mutationFn: ({ id, input, companionIds }) =>
      id ? updateFlight(id, input, companionIds) : createFlight(input, companionIds),
    onMutate: async ({ id, input, companionIds }) => ({
      rollback: await optimistic<Flight>(K.flights, (l) => {
        if (id)
          return l.map((f) => (f.id === id ? { ...f, ...input, companion_ids: companionIds } : f));
        const temp = {
          ...(input as Flight),
          id: `temp-${Date.now()}`,
          owner_id: "",
          booking_id: null,
          created_at: "",
          updated_at: "",
          companion_ids: companionIds,
        } as Flight;
        return [temp, ...l];
      }),
    }),
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.flights }),
  });

export const useDeleteFlight = () =>
  useMutation<void, Error, string, Ctx>({
    mutationFn: deleteFlight,
    onMutate: async (id) => ({
      rollback: await optimistic<Flight>(K.flights, (l) => l.filter((f) => f.id !== id)),
    }),
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.flights }),
  });

export const useSetMiles = () =>
  useMutation<void, Error, { id: string; patch: MilesPatch }, Ctx>({
    mutationFn: ({ id, patch }) => setFlightMiles(id, patch),
    onMutate: async ({ id, patch }) => ({
      rollback: await optimistic<Flight>(K.flights, (l) =>
        l.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      ),
    }),
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.flights }),
  });

// ===== попутчики =====
export const useCompanions = () => useQuery({ queryKey: K.companions, queryFn: listCompanions });

export const useCreateCompanion = () =>
  useMutation<Companion, Error, string>({
    mutationFn: createCompanion,
    onSuccess: (c) =>
      qc.setQueryData<Companion[]>(K.companions, (l) =>
        [...(l ?? []), c].sort((a, b) => a.name.localeCompare(b.name)),
      ),
  });

export const useUpdateCompanion = () =>
  useMutation<Companion, Error, { id: string; name: string; note: string | null }, Ctx>({
    mutationFn: ({ id, name, note }) => updateCompanion(id, name, note),
    onMutate: async ({ id, name, note }) => ({
      rollback: await optimistic<Companion>(K.companions, (l) =>
        l.map((c) => (c.id === id ? { ...c, name, note } : c)),
      ),
    }),
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.companions }),
  });

export const useDeleteCompanion = () =>
  useMutation<void, Error, string, Ctx>({
    mutationFn: deleteCompanion,
    onMutate: async (id) => {
      const undoFlights = await optimistic<Flight>(K.flights, (l) =>
        l.map((f) => ({ ...f, companion_ids: f.companion_ids.filter((c) => c !== id) })),
      );
      const undo = await optimistic<Companion>(K.companions, (l) => l.filter((c) => c.id !== id));
      return {
        rollback: () => {
          undo();
          undoFlights();
        },
      };
    },
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.companions }),
  });

// ===== программы лояльности =====
export const useLoyalty = () => useQuery({ queryKey: K.loyalty, queryFn: listLoyalty });

export const useSaveLoyalty = () =>
  useMutation<LoyaltyProgram, Error, { id: string | null; input: LoyaltyInput }, Ctx>({
    mutationFn: ({ id, input }) => saveLoyalty(id, input),
    onMutate: async ({ id, input }) => ({
      rollback: await optimistic<LoyaltyProgram>(K.loyalty, (l) =>
        id
          ? l.map((p) => (p.id === id ? { ...p, ...input } : p))
          : [
              ...l,
              {
                id: `temp-${Date.now()}`,
                owner_id: "",
                created_at: "",
                updated_at: "",
                airline_iata: null,
                alliance: null,
                color: null,
                claim_window_days: 180,
                ...input,
              },
            ],
      ),
    }),
    onError: rollback,
    onSettled: () => qc.invalidateQueries({ queryKey: K.loyalty }),
  });

export const useDeleteLoyalty = () =>
  useMutation<void, Error, string, Ctx>({
    mutationFn: deleteLoyalty,
    onMutate: async (id) => ({
      rollback: await optimistic<LoyaltyProgram>(K.loyalty, (l) => l.filter((p) => p.id !== id)),
    }),
    onError: rollback,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: K.loyalty });
      qc.invalidateQueries({ queryKey: K.flights });
    },
  });
