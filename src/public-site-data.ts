import type { ar } from "./i18n/ar";
import { parseRoute } from "./layer-links";
// إسطبلي: روابط الموقع العام قبل الدخول في المتصفح (رأس الصفحة، قائمة ☰ على الجوال، والتذييل الغني في كل صفحة عامة).
// منطق خالص بلا واجهة، يغطيه tests/wide-web.test.ts: كل رابط له وجهة موجودة فعلًا، ولا بيانات تواصل إلا ما كُتب في store-settings.json.
// لا سجل تجاري ولا رقم ضريبي ولا شارات ولا حسابات تواصل هنا: لا يُعرض إلا ما هو موجود.

type Key = keyof typeof ar;
/** أقسام الصفحة الرئيسية التي يُفتح عليها رابط مثل ‎/#faq‎ (المعرّف في الصفحة lw-<القسم>). */
export const HOME_SECTIONS = ["explore", "explore-stable", "explore-owner", "explore-visitor", "directory", "privacy", "knowledge", "phone", "faq"] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];
/** القسم المطلوب من جزء ‎#‎ في العنوان، أو فراغ. */
export function homeSection(hash: string): HomeSection | "" {
  const name = hash.replace(/^#/, "");
  return (HOME_SECTIONS as readonly string[]).includes(name) ? (name as HomeSection) : "";
}

/**
 * إسطبلي: عنوان كل قسم في الصفحة الرئيسية وكل صفحة عامة. الصفحة ترسم العنوان من هنا، والروابط إليه (الرأس، القائمة ☰، التذييل)
 * تأخذ الاسم نفسه، فلا يختلف اسم الرابط عن عنوان ما يفتحه (tests/site-terms.test.ts).
 */
export const SECTION_TITLES = {
  explore: "lwExploreTitle", directory: "lwDirTitle", privacy: "lwPrivacyTitle", knowledge: "knTitle", phone: "lwPhoneTitle", faq: "lwFaqTitle",
} as const satisfies Partial<Record<HomeSection, Key>>;
export const PAGE_TITLES: Record<string, Key> = { "/stables": "stableDirectory", "/knowledge": "knTitle" };

/** label: مفتاح نص، أو "about" لاسم صفحة «عن {الاسم}». */
export type SiteLink = { id: string; label: Key; brand?: true; href: string };
export const SITE_NAV: SiteLink[] = [
  { id: "home", label: "home", href: "/" },
  { id: "explore", label: SECTION_TITLES.explore, href: "/#explore" },
  { id: "directory", label: "stableDirectory", href: "/stables" },
  { id: "knowledge", label: "knTitle", href: "/knowledge" },
];
/** قائمة ☰ في موقع الجوال: روابط الرأس نفسها ثم أقسام الصفحة الرئيسية التي لا يصلها الرأس. */
export const SITE_MENU: SiteLink[] = [
  ...SITE_NAV,
  { id: "privacy-data", label: SECTION_TITLES.privacy, href: "/#privacy" },
  { id: "phone", label: "lwPhoneTitle", href: "/#phone" },
  { id: "faq", label: "lwFaqTitle", href: "/#faq" },
];
export const FOOTER_COLUMNS: { id: string; title: Key; links: SiteLink[] }[] = [
  { id: "product", title: "lwFootProduct", links: [
    { id: "for-stable", label: "lwFootForStable", href: "/#explore-stable" },
    { id: "for-owner", label: "lwFootForOwner", href: "/#explore-owner" },
    { id: "for-visitor", label: "lwFootForVisitor", href: "/#explore-visitor" },
    { id: "explore", label: SECTION_TITLES.explore, href: "/#explore" },
  ] },
  { id: "discover", title: "lwFootDiscover", links: [
    { id: "directory", label: "stableDirectory", href: "/stables" },
    { id: "knowledge", label: "knTitle", href: "/knowledge" },
    { id: "faq", label: "lwFaqTitle", href: "/#faq" },
  ] },
  // «تواصل معنا» يفتح «عن إسطبلي» حيث نموذج البلاغ أو الاقتراح. بريد الدعم وواتسابه يُضافان من store-settings.json إن كُتبا.
  { id: "support", title: "lwFootSupport", links: [
    { id: "contact", label: "lwFootContact", href: "/about" },
  ] },
  { id: "company", title: "lwFootCompany", links: [
    { id: "about", label: "about", brand: true, href: "/about" },
    { id: "privacy-data", label: SECTION_TITLES.privacy, href: "/#privacy" },
  ] },
];
export const LEGAL_ROW: SiteLink[] = [
  { id: "privacy", label: "privacyPolicy", href: "/privacy" },
  { id: "terms", label: "appTermsTitle", href: "/terms" },
  { id: "delete-account", label: "deleteAccount", href: "/delete-account" },
];

/** هل للرابط وجهة موجودة: صفحة عامة معروفة، أو قسم معروف في الصفحة الرئيسية. */
export function siteLinkResolves(href: string): boolean {
  const [path, hash = ""] = href.split("#");
  const route = parseRoute(path);
  if (route.name === "home") return path === "/" && (hash === "" || homeSection(hash) !== "");
  return hash === "" && ["stables", "knowledge", "about", "privacy", "terms", "delete-account"].includes(route.name);
}

/** بريد الدعم كما كُتب في store-settings.json؛ فراغ إن لم يُكتب أو لم يكن بريدًا. */
export function supportEmail(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  return /^[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,}$/.test(value) ? value : "";
}
/** رقم واتساب الدعم بصيغته الدولية أرقامًا فقط (لرابط wa.me)؛ فراغ إن لم يُكتب أو لم يكن رقمًا صالحًا. */
export function supportWhatsapp(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!/^\+?[\d\s-]+$/.test(value)) return "";
  const digits = value.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0") ? digits : "";
}

/**
 * إسطبلي (الجولة ٢٨): صور خيل الإسطبل في الصفحة الرئيسية، من صور أمجد لخيله (public/horses، يصنعها scripts/make-horse-photos.py
 * من النسخ المنظفة: مقصوصة بلا أشخاص ولا مبانٍ ولا كتابة، بتدريج دافئ خفيف، WebP بعرضين حيث يلزم لـ srcset).
 * width وheight مقاس أكبر ملف (نسبة الصورة، فلا تقفز الصفحة حين تُحمَّل)، والنص البديل باللغتين هنا لأن الصور للموقع وحده.
 */
export type HorsePhoto = { file: string; widths: number[]; width: number; height: number; alt: Record<"ar" | "en", string> };
/** رأس الحصان الأبيض الذي رُسم منه الشعار: توقيع التعريف، في إطار على شكل الحذوة. */
export const HERO_HORSE: HorsePhoto = { file: "grey-head", widths: [400, 800], width: 800, height: 1000,
  alt: { ar: "رأس حصان عربي أبيض في ضوء الغروب، وهو الحصان الذي رُسم منه الشعار", en: "The head of a white Arabian horse in the evening light, the horse the logo was drawn from" } };
/** حصان أحمر يخبّ في الميدان: الدعوة الختامية. */
export const CLOSING_HORSE: HorsePhoto = { file: "bay-trot", widths: [720, 1280], width: 1280, height: 874,
  alt: { ar: "حصان عربي أحمر يخبّ في الميدان وعرفه وذيله في الهواء", en: "A bay Arabian horse trotting in the paddock, mane and tail flying" } };
/** شريط «من إسطبلنا» بين الأقسام: أربع صور بلا نص فوقها. */
export const GALLERY_HORSES: HorsePhoto[] = [
  { file: "bay-standing", widths: [480, 930], width: 930, height: 455,
    alt: { ar: "حصان عربي أحمر واقف ورأسه مرفوع وذيله منثور", en: "A bay Arabian horse standing tall, head raised and tail flowing" } },
  { file: "grey-standing", widths: [448], width: 448, height: 560,
    alt: { ar: "حصان عربي أبيض عند سياج الميدان يلتفت نحو الكاميرا", en: "A white Arabian horse at the paddock fence, looking toward the camera" } },
  { file: "bay-mane", widths: [430], width: 430, height: 500,
    alt: { ar: "رأس حصان أحمر وعرفه يتطاير أثناء الخبب", en: "A bay horse's head with its mane flying as it trots" } },
  { file: "grey-profile", widths: [480], width: 480, height: 640,
    alt: { ar: "رأس حصان عربي أبيض ورقبته من الجانب عند السياج", en: "A white Arabian horse's head and neck in profile by the fence" } },
];
export const horseSrc = (photo: HorsePhoto) => `/horses/${photo.file}-${photo.widths[photo.widths.length - 1]}.webp`;
export const horseSrcSet = (photo: HorsePhoto) => photo.widths.map((width) => `/horses/${photo.file}-${width}.webp ${width}w`).join(", ");
