// Язык интерфейса: Paraglide + форматирование через Intl.
import { useSyncExternalStore } from "react";
import { m } from "../paraglide/messages.js";
import { getLocale, type Locale, locales, setLocale } from "../paraglide/runtime.js";

export { getLocale, type Locale, locales, m };

export const LOCALE_NAMES: Record<Locale, string> = { ru: "Русский", en: "English", ja: "日本語" };

const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Текущий язык; компонент перерисуется при смене. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale);
}

export function isLocale(x: unknown): x is Locale {
  return locales.includes(x as Locale);
}

/** Мгновенная смена языка без перезагрузки страницы. */
export function changeLocale(l: Locale) {
  if (l !== getLocale()) setLocale(l, { reload: false });
  syncDocument();
  for (const f of subs) f();
}

export function syncDocument() {
  if (typeof document !== "undefined") document.documentElement.lang = getLocale();
}

export function formatDate(
  d: Date | string | number,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "long" },
  locale: Locale = getLocale(),
): string {
  return new Intl.DateTimeFormat(locale, opts).format(new Date(d));
}

export function formatNumber(n: number, locale: Locale = getLocale()): string {
  return new Intl.NumberFormat(locale).format(n);
}

export function countryName(code: string, locale: Locale = getLocale()): string {
  try {
    return new Intl.DisplayNames(locale, { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatDuration(minutes: number, locale: Locale = getLocale()): string {
  const h = Math.floor(Math.abs(minutes) / 60);
  const min = Math.abs(minutes) % 60;
  const sign = minutes < 0 ? "−" : "";
  return sign + (h ? m.durationHm({ h, min }, { locale }) : m.durationM({ min }, { locale }));
}

/** Дата из местного времени «YYYY-MM-DDTHH:mm» без сдвига поясом устройства. */
export function formatLocalDate(
  local: string,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
  locale: Locale = getLocale(),
): string {
  return formatDate(`${local.slice(0, 10)}T12:00:00Z`, { ...opts, timeZone: "UTC" }, locale);
}

export const localTime = (local: string | null | undefined) => local?.slice(11, 16) ?? "";
