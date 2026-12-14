// Десктопная раскладка: боковое меню, список и карточка рядом, окна вместо шторок.
// Порог совпадает с брейкпоинтом lg в Tailwind (64rem).
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 64rem)";
const mq = typeof matchMedia === "function" ? matchMedia(QUERY) : null;

const subscribe = (f: () => void) => {
  mq?.addEventListener("change", f);
  return () => mq?.removeEventListener("change", f);
};
export const isDesktop = () => !!mq?.matches;

export function useDesktop(): boolean {
  return useSyncExternalStore(subscribe, isDesktop, isDesktop);
}

/** Фокус в поле ввода — горячие клавиши не перехватываем. */
export function isTyping(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
}

/** Открыто модальное окно (шторка, итоги года) — клавиши разделов не работают. */
export const dialogOpen = () => !!document.querySelector('[aria-modal="true"]');
