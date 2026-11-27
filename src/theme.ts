import { BRAND } from "./brand";
/** Appearance preference, per device. Dark is the default. */
export type Theme = "dark" | "light";
const KEY = "stables.theme";

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; }
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const palette = BRAND.colors[theme];
  document.documentElement.style.setProperty("--opening-ink", palette.ink);
  document.documentElement.style.setProperty("--opening-paper", palette.paper);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.paper);
}
export function saveTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: the choice lasts for this session */ }
  applyTheme(theme);
}
