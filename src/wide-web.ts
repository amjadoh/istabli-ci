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

/**
 * إسطبلي (الجولة ٣٠، طلب أمجد): «عرض نسخة الحاسب» في متصفح الجوال، مثل «موقع سطح المكتب» في المتصفح نفسه.
 * عند اختياره يصير وسم viewport بعرض ثابت ١٢٨٠، فيرى المتصفح الصفحة كأنها على حاسب: شروط ١٠٢٤ في CSS وmatchMedia تصدق من نفسها،
 * ويظهر العرض العريض كله مصغّرًا ليملأ الشاشة. والعودة تعيد الوسم الأصلي. يُحفظ للتبويب بالمفتاح نفسه (stables.view = "desktop")،
 * فوضع التطبيق (‎?view=app‎) يحل محله، و‎?view=site‎ يلغيه. لا يُطبَّق في غلاف أندرويد (WebView) ولا في التطبيق الأصلي.
 */
export const DESKTOP_WIDTH = 1280;
export const DESKTOP_STORED = "desktop";
/** وسم viewport الأصلي في index.html، ووسم نسخة الحاسب. */
export const PHONE_VIEWPORT = "width=device-width,initial-scale=1,viewport-fit=cover";
export const DESKTOP_VIEWPORT = `width=${DESKTOP_WIDTH},viewport-fit=cover`;
/** صنف الجذر ما دامت نسخة الحاسب مختارة. */
export const DESKTOP_CLASS = "desktop-view";
/** هل تُطبَّق نسخة الحاسب عند فتح الصفحة: اختارها الزائر في هذا التبويب، وليس في العنوان ‎?view=app‎ أو ‎?view=site‎، وليس غلاف أندرويد. */
export function desktopViewRequest(search: string, stored: string | null, userAgent: string): boolean {
  if (/; wv\)/i.test(userAgent)) return false;
  const asked = new URLSearchParams(search).get(APP_VIEW_PARAM);
  if (asked === "app" || asked === "site") return false;
  return stored === DESKTOP_STORED;
}
/**
 * أي زر تبديل يُعرض: "desktop" («عرض نسخة الحاسب») في موقع الجوال على جهاز لمس (الجوال واللوحي)، و"phone" («عرض نسخة الجوال»)
 * ما دامت نسخة الحاسب مختارة، ولا شيء غير ذلك: لا في شكل التطبيق (التطبيق الأصلي، غلاف أندرويد، وضع التطبيق، وما بعد الدخول على الجوال)،
 * ولا في متصفح حاسب ضُيّقت نافذته (لا يقرأ وسم viewport أصلًا فلا فائدة من الزر).
 */
export function desktopViewSwitch({ view, active, coarse }: { view: SiteView; active: boolean; coarse: boolean }): "desktop" | "phone" | null {
  if (view === "app") return null;
  if (active) return "phone";
  return view === "site-mobile" && coarse ? "desktop" : null;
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
/** نسخة الحاسب عند التحميل: تُقرأ بعد وضع التطبيق (‎?view=app‎ كتب "app" فوقها، و‎?view=site‎ مسحها). لا في التطبيق الأصلي. */
const DESKTOP_AT_LOAD = (() => {
  if (typeof window === "undefined") return false;
  try {
    const native = !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
    return !native && desktopViewRequest(location.search, sessionStorage.getItem(APP_VIEW_KEY), navigator.userAgent);
  } catch { return false; }
})();

let desktop = DESKTOP_AT_LOAD;
const desktopListeners = new Set<() => void>();
function applyViewport(on: boolean) {
  // index.html يطبّقه قبل أول رسم؛ هنا للصفحات التي بلا ذلك السطر (صفحات الفحص) وللتبديل أثناء التصفح.
  document.querySelector('meta[name="viewport"]')?.setAttribute("content", on ? DESKTOP_VIEWPORT : PHONE_VIEWPORT);
  document.documentElement.classList.toggle(DESKTOP_CLASS, on);
}
if (desktop) applyViewport(true);
/** يبدّل بين نسخة الحاسب ونسخة الجوال في الصفحة نفسها بلا إعادة تحميل، ويحفظ الاختيار للتبويب. */
export function setDesktopView(on: boolean) {
  try {
    if (on) sessionStorage.setItem(APP_VIEW_KEY, DESKTOP_STORED);
    else if (sessionStorage.getItem(APP_VIEW_KEY) === DESKTOP_STORED) sessionStorage.removeItem(APP_VIEW_KEY);
  } catch { /* بلا تخزين: يبقى الاختيار لهذه الصفحة فقط. */ }
  desktop = on;
  applyViewport(on);
  desktopListeners.forEach((listener) => listener());
}
function subscribeDesktop(change: () => void) {
  desktopListeners.add(change);
  return () => { desktopListeners.delete(change); };
}
/** هل نسخة الحاسب مختارة الآن. */
export function useDesktopView(): boolean {
  return useSyncExternalStore(subscribeDesktop, () => desktop, () => false);
}
/** جهاز لمس (جوال أو لوحي): المتصفحات هناك تقرأ وسم viewport. */
export function coarsePointer(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
}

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
