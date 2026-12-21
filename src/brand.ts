import { language } from "./i18n";
import type { CSSProperties } from "react";
import brand from "../brand.json";

/** الاسم الظاهر والألوان: من ملف واحد (brand.json). لا تكتب الاسم في مكان آخر. */
// إسطبلي (إصلاحات الإطلاق): الشعار تحت الاسم يتبع لغة الواجهة كالاسم (latinTagline في الإنجليزية)، فلا تبقى جملة عربية في «عن إسطبلي».
export const BRAND = {...brand, name: language === "ar" ? brand.name : brand.latinName, tagline: language === "ar" ? brand.tagline : brand.latinTagline} as { name: string; latinName: string; tagline: string; latinTagline: string; logo: string; colors: Record<string, Record<string, string>> };

/**
 * إسطبلي (الجولة ٢٨): صور هوية «إسطبلي / Stably». الشعار الكامل (الحصان في الحذوة والاسمان) للمواضع الكبيرة،
 * والعلامة بلا كتابة لما دون ٦٤ بكسل ولدوائر العلامة الصغيرة. لكل مظهر صورته: كريمي للفاتح، وقهوة للداكن.
 */
export const BRAND_LOGO = { light: "/brand/logo-light.webp", dark: "/brand/logo-dark.webp" } as const;
// إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): العلامة بلا كتابة لم تعد تُعرض في الواجهة (كل موضع صار الشعار الكامل
// BRAND_SITE_LOGO)، وتبقى صورتها ضمن صور الهوية المعتمدة التي يولّدها scripts/make-identity-assets.py.
export const BRAND_MARK = { light: "/brand/mark-light.webp", dark: "/brand/mark-dark.webp" } as const;
// إسطبلي (الجولة ٣٠، طلب أمجد «الشعار المعتمد الكامل وابغاه واضح وبجودة عالية»): الشعار الكامل في رأس صفحة الموقع الأولى،
// من الأصل المعتمد ١٢٥٤ بكسل، مقصوصًا حول الرسم وبخلفية شفافة (٥٦٨×٧٢٠). وبطلبه «الشعار مقصوص» صار شعار كل موضع في التطبيق والموقع.
export const BRAND_SITE_LOGO = { light: "/brand/site-logo-light.webp", dark: "/brand/site-logo-dark.webp" } as const;

export function brandAccentStyle(theme: string) {
  const c = BRAND.colors[theme];
  const { accent, accentInk, accentSoft, ink, paper, surface, surface2, line, ok, danger } = c;
  const {metalTop,metalBottom,metalEdge} = c;
  // إسطبلي (الجولة ٢٨): ألوان المعنى القديمة (teal/coral/amber/blue) صارت من لوحة الهوية نفسها: السليم والخطر والتنبيه،
  // والرسوم بالسيبيا. سطوحها الخفيفة مزيج قليل من اللون على سطح البطاقة، يُحسب هنا لونًا ثابتًا (لا color-mix،
  // لأن تطبيق أندرويد يقبل WebView من الإصدار 108، وcolor-mix لا يعمل قبل 111).
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const soft = (color: string, share: number) => "#" + channels(color).map((v, i) =>
    Math.round(v * share / 100 + channels(surface)[i] * (1 - share / 100)).toString(16).padStart(2, "0")).join("").toUpperCase();
  return { "--help-outline": BRAND.colors.light.ink, "--help-metal": BRAND.colors.light.metalTop, "--metal-top":metalTop,"--metal-bottom":metalBottom,"--metal-edge":metalEdge,"--brand-edge": c.edge, "--gold": ink, "--gold-ink": accentInk, "--gold-soft": accentSoft,
    "--ink": ink, "--muted": ink, "--paper": paper, "--line": line, "--surface": surface, "--surface-2": surface2,
    "--status-good": ok, "--status-bad": danger, "--status-warn": c.warn,
    "--primary-top": c.primaryTop, "--primary-bottom": c.primaryBottom, "--primary-ink": accentInk, "--accent": accent,
    "--feature-edge": c.featureEdge, "--card-shadow": c.shadow, "--overlay": c.overlay, "--chart": c.chart, "--chart-soft": c.chartSoft,
    "--muted-on-surface-2": c.mutedOnSurface2,
    "--teal": ok, "--teal-soft": soft(ok, 14), "--coral": danger, "--coral-soft": soft(danger, 13),
    "--amber": c.warn, "--amber-soft": soft(c.warn, 13), "--blue": c.chart, "--blue-soft": soft(c.chart, 14) } as CSSProperties;
}
