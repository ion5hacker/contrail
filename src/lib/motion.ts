// Системная настройка «Уменьшить движение».
import { useSyncExternalStore } from "react";

const mq = () => matchMedia("(prefers-reduced-motion: reduce)");

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const q = mq();
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => mq().matches,
  );
}
