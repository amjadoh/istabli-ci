import { BRAND } from "./brand";
import * as capacitor from "@capacitor/core";
// إسطبلي (الجولة ٢٨): SystemBars من Capacitor 8 في تطبيق أندرويد وحده. في نسخة الويب وفحص الأنواع يُستبدل
// @capacitor/core ببديل src/web/capacitor-core.ts بلا SystemBars، فيُقرأ هنا من الوحدة نفسها ويُتجاهل إن غاب.
type SystemBarsPlugin = { setStyle(options: { style: "DARK" | "LIGHT" }): Promise<void> };
const systemBars = () => Reflect.get(capacitor, "SystemBars") as SystemBarsPlugin | undefined;
/**
 * إسطبلي (الجولة ٢٨، قرار أمجد ١ ديسمبر): المظهر يتبع وضع الجوال تلقائيًا، ومعه خيار يدوي في «المظهر»:
 * «حسب الجوال» (الافتراضي لكل تثبيت جديد) / «فاتح» / «داكن». كان المحفوظ «داكن» أو «فاتح» فقط والافتراضي داكن؛
 * من حفظ أحدهما سابقًا يبقى عليه.
 */
import { THEME_KEY, parseThemePreference, resolveTheme, type Theme, type ThemePreference } from "./theme-preference";
export * from "./theme-preference";
const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readThemePreference(): ThemePreference {
  try { return parseThemePreference(localStorage.getItem(THEME_KEY)); } catch { return "system"; }
}
export function systemPrefersDark(): boolean {
  try { return typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches; } catch { return false; }
}
/** المظهر المرسوم الآن (للمكوّنات التي لا تملك حالة التطبيق). */
export function readTheme(): Theme {
  return resolveTheme(readThemePreference(), systemPrefersDark());
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // إسطبلي (T-141): شكل «سرج» (src/look-sarj.css). الرجوع بعكس الدمج كامل، لا بحذف هذا السطر: شعار الرأس وأيقونات الساعة مربوطة بالشكل.
  document.documentElement.dataset.look = "sarj";
  const palette = BRAND.colors[theme];
  document.documentElement.style.setProperty("--opening-ink", palette.ink);
  // إسطبلي (الجولة ٢٥): لون الخطأ وسطحه في شاشة الفتح من brand.json، لأن الشاشة خارج .app وألوانه.
  document.documentElement.style.setProperty("--opening-paper", palette.paper);
  document.documentElement.style.setProperty("--opening-line", palette.line);
  document.documentElement.style.setProperty("--opening-surface", palette.surface2);
  document.documentElement.style.setProperty("--opening-danger", palette.danger);
  // إسطبلي (الجولة ٢٨): لون شريط المتصفح والجوال يتبع المظهر المرسوم.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.paper);
  // إسطبلي (الجولة ٢٨): أيقونات شريط الحالة في أندرويد تتبع المظهر المرسوم لا وضع الجوال: «فاتح» على جوال داكن كان
  // يرسم ساعة وبطارية بيضاء فوق الكريمي. Dark = أيقونات فاتحة على خلفية داكنة، وLight = أيقونات داكنة على خلفية فاتحة.
  if (capacitor.Capacitor.isNativePlatform()) systemBars()?.setStyle({ style: systemBarsStyle(theme) }).catch(() => {});
  paintBars(theme);
}
/** نمط أيقونات شريط الحالة لمظهر مرسوم: قيمتا SystemBarsStyle.Dark و.Light في Capacitor 8. */
export function systemBarsStyle(theme: Theme): "DARK" | "LIGHT" {
  return theme === "dark" ? "DARK" : "LIGHT";
}
/** يحفظ الاختيار ويرسم المظهر الناتج عنه، ويعيده. */
export function saveThemePreference(preference: ThemePreference): Theme {
  try {
    localStorage.setItem(THEME_KEY, preference);
  } catch { /* private mode: the choice lasts for this session */ }
  const theme = resolveTheme(preference, systemPrefersDark());
  applyTheme(theme);
  return theme;
}
/** يستمع لتغير وضع الجوال (فاتح/داكن) ما دام الاختيار «حسب الجوال». يعيد دالة الإلغاء. */
export function watchSystemTheme(onChange: (systemDark: boolean) => void): () => void {
  try {
    if (typeof matchMedia !== "function") return () => {};
    const query = matchMedia(DARK_QUERY);
    const listener = (event: MediaQueryListEvent) => onChange(event.matches);
    if (query.addEventListener) { query.addEventListener("change", listener); return () => query.removeEventListener("change", listener); }
    query.addListener(listener);
    return () => query.removeListener(listener);
  } catch { return () => {}; }
}
/** إسطبلي (T-141، سرج): رأس الصفحات قهوة في المظهرين. ما دام ظاهرًا فأيقونات شريط الجوال فاتحة ولون الشريط قهوة، وعند غيابه ترجع لما يكتبه applyTheme. */
let headerShown = 0;
export function paintBars(theme: Theme = readTheme()) {
  if (!headerShown) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#140D08" : "#2A1A10");
  if (capacitor.Capacitor.isNativePlatform()) systemBars()?.setStyle({ style: "DARK" }).catch(() => {});
}
export function showDarkHeader() {
  headerShown++; paintBars();
  return () => { headerShown--; if (!headerShown) applyTheme(readTheme()); };
}
