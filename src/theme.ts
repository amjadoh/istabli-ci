/** Appearance preference, per device. Dark is the default. */
export type Theme = "dark" | "light";
const KEY = "stables.theme";
const BAR: Record<Theme, string> = { dark: "#131314", light: "#212325" };

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; }
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
}
export function saveTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: the choice lasts for this session */ }
  applyTheme(theme);
}
