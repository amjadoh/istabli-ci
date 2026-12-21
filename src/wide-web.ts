import { useLayoutEffect, useSyncExternalStore } from "react";
import { APP_PACKAGE_ID } from "./update-manifest";
// إسطبلي: نسخة المتصفح. منطق خالص بلا أي مكتبة جوال: أي عرض يظهر (تطبيق، موقع جوال، موقع عريض، ما بعد الدخول على الحاسب).
// تطبيق أندرويد (الأصلي والغلاف القديم WebView) يبقى على شكل التطبيق دائمًا ولا يرى الموقع؛ وبعد تسجيل الدخول على الجوال التطبيق كما هو.
// قواعد العرض العريض في src/wide.css و src/landing-wide.css مشروطة بالصنف html.wide-web وبعرض ١٠٢٤ فأكثر،
// وقواعد موقع الجوال في src/site-mobile.css مشروطة بالصنف html.mobile-site وبعرض أقل من ١٠٢٤.

/** أقل عرض تُعرض عنده نسخة المتصفح العريضة. */
export const WIDE_MIN = 1024;
const QUERY = `(min-width:${WIDE_MIN}px)`;
const ROOT_CLASS = "wide-web";
const MOBILE_CLASS = "mobile-site";

/** هل تُعرض النسخة العريضة: متصفح عادي (لا تطبيق أندرويد ولا متصفح مضمّن WebView) بعرض ١٠٢٤ فأكثر. */
export function wideWeb(width: number, userAgent: string, native: boolean): boolean {
  return !native && !/; wv\)/i.test(userAgent) && width >= WIDE_MIN;
}

/**
 * أي عرض يظهر لمن يفتح الرابط، في دالة واحدة:
 * - "app": شكل التطبيق (عمود الجوال): التطبيق الأصلي وغلاف أندرويد دائمًا، ووضع التطبيق الصريح، وبعد تسجيل الدخول بعرض ضيق.
 * - "app-wide": بعد تسجيل الدخول في متصفح بعرض ١٠٢٤ فأكثر (الشريط الجانبي والشبكات).
 * - "site-wide": الموقع قبل تسجيل الدخول في متصفح عريض.
 * - "site-mobile": الموقع نفسه قبل تسجيل الدخول في متصفح جوال (عمود واحد وقائمة ☰).
 * signedIn: دخل الحساب أو ما زالت جلسته تُستعاد (كل ما ليس «لم يدخل»).
 */
export type SiteView = "app" | "app-wide" | "site-mobile" | "site-wide";
export function siteView({ width, userAgent, native, signedIn, appView }: { width: number; userAgent: string; native: boolean; signedIn: boolean; appView: boolean }): SiteView {
  if (native || appView || /; wv\)/i.test(userAgent)) return "app";
  const wide = width >= WIDE_MIN;
  if (signedIn) return wide ? "app-wide" : "app";
  return wide ? "site-wide" : "site-mobile";
}

/** مفتاح وضع التطبيق في العنوان (‎?view=app‎) واسمه في sessionStorage (يبقى ما بقي التبويب مفتوحًا). */
export const APP_VIEW_PARAM = "view";
export const APP_VIEW_KEY = "stables.view";
/**
 * وضع التطبيق الصريح: يعرض المتصفح شكل التطبيق (شاشة الترحيب وعمود الجوال) كما يراه التطبيق المثبت.
 * تستعمله فحوص الواجهة ولقطات التطبيق التي تفتح الويب بعرض ضيق وتقصد التطبيق لا الموقع. لا يمنح شيئًا: يختار شكل صفحات ما قبل الدخول فقط.
 * ‎?view=app‎ يشغّله ويُحفظ، و‎?view=site‎ يلغيه، وغير ذلك يتبع المحفوظ. store: ما يُكتب في sessionStorage ("" للمسح، null بلا تغيير).
 */
export function appViewRequest(search: string, stored: string | null): { app: boolean; store: "app" | "" | null } {
  const asked = new URLSearchParams(search).get(APP_VIEW_PARAM);
  if (asked === "app") return { app: true, store: stored === "app" ? null : "app" };
  if (asked === "site") return { app: false, store: stored ? "" : null };
  return { app: stored === "app", store: null };
}
/** يُقرأ مرة عند تحميل الصفحة (في المتصفح فقط). */
const APP_VIEW = (() => {
  if (typeof window === "undefined") return false;
  try {
    const request = appViewRequest(location.search, sessionStorage.getItem(APP_VIEW_KEY));
    if (request.store === "app") sessionStorage.setItem(APP_VIEW_KEY, "app");
    if (request.store === "") sessionStorage.removeItem(APP_VIEW_KEY);
    return request.app;
  } catch { return false; }
})();

function subscribe(change: () => void) {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
const matches = () => window.matchMedia(QUERY).matches;

/**
 * يتابع عرض النافذة وحالة الدخول ويعيد العرض الحالي، ويضع على جذر الصفحة الصنف wide-web للعرضين العريضين
 * (الموقع العريض وما بعد الدخول على الحاسب) والصنف mobile-site لموقع الجوال.
 * يُستدعى من داخل App لأن صفحات الفحص تعرض App مباشرة.
 */
export function useSiteView(native: boolean, signedIn: boolean): SiteView {
  const broad = useSyncExternalStore(subscribe, matches, () => false);
  const view = siteView({ width: broad ? WIDE_MIN : 0, userAgent: navigator.userAgent, native, signedIn, appView: APP_VIEW });
  useLayoutEffect(() => {
    const root = document.documentElement.classList;
    root.toggle(ROOT_CLASS, view === "site-wide" || view === "app-wide");
    root.toggle(MOBILE_CLASS, view === "site-mobile");
    return () => { root.remove(ROOT_CLASS); root.remove(MOBILE_CLASS); };
  }, [view]);
  return view;
}

/**
 * رابط التطبيق في Google Play كما كُتب في store-settings.json.
 * لا يُقبل إلا رابط https لصفحة تطبيقنا نفسه؛ أي قيمة أخرى تعني أن قسم أندرويد لا يُعرض.
 */
export function playStoreUrl(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  let url: URL;
  try { url = new URL(raw); } catch { return ""; }
  if (url.protocol !== "https:" || url.hostname !== "play.google.com" || url.port || url.username || url.password) return "";
  if (url.pathname !== "/store/apps/details" || url.searchParams.get("id") !== APP_PACKAGE_ID) return "";
  return url.href;
}
