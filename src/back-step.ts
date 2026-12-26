import type { Route } from "./layer-links";

/** زر «رجوع» في رأس الصفحة حين لا صفحة قبلها في سجل المتصفح. صفحة فُتحت من رأس الدليل (الجرس، قائمة الحساب) ترجع إليه، لا إلى الرئيسية.
 *  `browser`: المتصفح يعدّ الصفحات بنفسه (browser-back)، وهنا وصل إلى أولها. وفي التطبيق الأصلي: لا صفحة قبلها في `history`. */
export function pageBackStep(at: { tab: string; fromDirectory: string; browser: boolean; history: string[]; home: string }): { to: "directory" } | { to: "page"; page: string } {
  if (at.fromDirectory && at.fromDirectory === at.tab && (at.browser || !at.history.length)) return { to: "directory" };
  return { to: "page", page: at.history[at.history.length - 1] || at.home };
}
/** إسطبلي (العطل 60، D-131): أين يذهب زر رجوع أندرويد بعد أن لا تبقى نافذة مفتوحة (open-windows). خطوة واحدة كل مرة، ولا خروج من التطبيق إلا من
 *  الشاشة الأولى. كان لا ينظر للمسار، فيخرج من الدليل وصفحة الإسطبل. منطق خالص. */
export type BackStep = { to: "history" } | { to: "path"; path: string } | { to: "page" } | { to: "stable" } | { to: "exit" };
export function backStep(at: {
  route: Route["name"];
  /** كم صفحة فُتحت قبل هذه داخل التطبيق (router.ts). صفحة فُتحت من رابط أو إشعار: صفر. */
  depth: number;
  /** «إدارة المنصة» هي شاشة مشرفها الأولى. */
  platformHome: boolean;
  /** في الإسطبل، وعلى صفحة غير الأولى في شريطه. */
  innerPage: boolean;
  /** «اختر الإسطبل» فُتحت من إسطبل مفتوح. */
  fromStable: boolean;
}): BackStep {
  if (at.route !== "home") {
    if (at.depth > 0) return { to: "history" };
    if (at.route === "platform" && at.platformHome) return { to: "exit" };
    return { to: "path", path: at.route === "stable" ? "/stables" : "/" };
  }
  return at.innerPage ? { to: "page" } : at.fromStable ? { to: "stable" } : { to: "exit" };
}
