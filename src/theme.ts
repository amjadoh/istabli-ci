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
  // إسطبلي (الجولة ٢٥): لون الخطأ وسطحه في شاشة الفتح من brand.json، لأن الشاشة خارج .app وألوانه.
  document.documentElement.style.setProperty("--opening-paper", palette.paper);
  document.documentElement.style.setProperty("--opening-surface", palette.surface2);
  document.documentElement.style.setProperty("--opening-danger", palette.danger);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.paper);
}
export function saveTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: the choice lasts for this session */ }
  applyTheme(theme);
}
