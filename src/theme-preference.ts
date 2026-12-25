// إسطبلي (الجولة ٢٨): منطق اختيار «المظهر» الخالص (بلا متصفح)، ليُختبر وحده. التطبيق يستعمله عبر src/theme.ts.
/** المظهر المرسوم فعلًا. */
export type Theme = "dark" | "light";
/** اختيار المستخدم في «المظهر». */
export type ThemePreference = "system" | Theme;
export const THEME_KEY = "stables.theme";
export const THEME_PREFERENCES: readonly ThemePreference[] = ["system", "light", "dark"];

/** يقرأ القيمة المحفوظة: «light» و«dark» كما هما، وأي شيء آخر (لا شيء، «system»، قيمة تالفة) = حسب الجوال. */
export function parseThemePreference(stored: string | null | undefined): ThemePreference {
  return stored === "light" || stored === "dark" ? stored : "system";
}
/** المظهر المرسوم من الاختيار ووضع الجوال. */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): Theme {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}
