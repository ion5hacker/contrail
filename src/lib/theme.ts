import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "dark" | "light";
const KEY = "contrail.theme";
const listeners = new Set<() => void>();
const mq = () => matchMedia("(prefers-color-scheme: dark)");

export function resolveTheme(pref: ThemePref, systemDark: boolean): "dark" | "light" {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

export function getPref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === "dark" || v === "light" ? v : "system";
}

export function applyTheme() {
  const t = resolveTheme(getPref(), mq().matches);
  document.documentElement.dataset.theme = t;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", t === "dark" ? "#070b18" : "#f4efe6");
}

export function setPref(p: ThemePref) {
  localStorage.setItem(KEY, p);
  applyTheme();
  for (const l of listeners) l();
}

export function initTheme() {
  applyTheme();
  mq().addEventListener("change", applyTheme);
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore((cb) => {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  }, getPref);
}

const readTheme = (): "dark" | "light" =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

/** Текущая (применённая) тема: следит за data-theme на <html>. */
export function useResolvedTheme(): "dark" | "light" {
  return useSyncExternalStore((cb) => {
    const mo = new MutationObserver(cb);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, readTheme);
}
