// إسطبلي (المرحلة ٣): منطق نصي خالص لطبقات ما قبل الدخول — المسارات، روابط الدعوة والصفحة العامة، ورسائل واتساب.
// التطبيق يجهّز النص ويفتح واتساب المستخدم نفسه؛ لا يرسل شيئاً بنفسه ولا يحفظ رقم أحد.
import { BRAND } from "./brand";

export type Route =
  | { name: "home" }
  | { name: "stables" }
  | { name: "stable"; id: string }
  | { name: "invite"; token: string }
  | { name: "platform" }
  | { name: "about" };

/** مسار الصفحة ← الشاشة. أي مسار غير معروف يفتح التطبيق نفسه. */
export function parseRoute(pathname: string): Route {
  const [first = "", second = ""] = pathname.split("/").filter(Boolean);
  if (first === "stables" && !second) return { name: "stables" };
  if (first === "s" && /^[A-Za-z0-9_-]{6,64}$/.test(second)) return { name: "stable", id: second };
  if (first === "i" && second) return { name: "invite", token: second };
  if (first === "platform" && !second) return { name: "platform" };
  if (first === "about" && !second) return { name: "about" };
  return { name: "home" };
}

/** أصل الروابط التي يشاركها المستخدم: في تطبيق أندرويد المستقل عنوان الموقع (من إعداد البناء)، وفي المتصفح عنوان الصفحة نفسها. */
export const shareOrigin = () => import.meta.env.VITE_SHARE_ORIGIN || location.origin;
export const inviteLink = (origin: string, token: string) => `${origin}/i/${token}`;
export const publicPageLink = (origin: string, stableId: string) => `${origin}/s/${stableId}`;
/** رمز الدعوة من رابط ملصوق كاملاً أو من الرمز وحده. نص فارغ إن لم يكن رابط دعوة. */
export function tokenFromInviteText(text: string): string {
  const clean = text.trim();
  // إسطبلي: الرابط ملصوق ومعه نص بعده (نقطة، سطر جديد، رمز اتجاه مخفي) يبقى مقبولاً.
  const match = /\/i\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(clean) || /^([A-Za-z0-9_-]{43})$/.exec(clean.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ""));
  return match ? match[1] : "";
}

// إسطبلي: اليوم بتوقيت الرياض (نهاية الدعوة آخر يوم الرياض المكتوب).
const dateFormat = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" });
export const formatDay = (ms: number) => dateFormat.format(new Date(ms));

const withStableWord = (name: string) =>
  // إسطبلي: أسماء تبدأ بنوعها («الإسطبل الملكي»، «أكاديمية الفرسان»...) لا يُضاف قبلها «إسطبل».
  /^(ال)?(إسطبل|اسطبل|أسطبل|إصطبل|اصطبل|مربط|مرابط|إسطبلات|اسطبلات|نادي|مركز|مزرعة|أكاديمية|اكاديمية|مدرسة|منتجع)\s/.test(name) ? name : `إسطبل ${name}`;
// إسطبلي: نفس أسماء الصفات في كل التطبيق.
export const INVITE_ROLE_LABELS: Record<string, string> = { owner: "مالك خيل", employee: "موظف التشغيل", viewer: "مشاهد" };
const INVITE_PURPOSE: Record<string, string> = {
  owner: "لمتابعة خيلك",
  employee: "للانضمام إلى فريقه",
  viewer: "للانضمام إليه",
};
export function inviteMessage(stableName: string, role: string, link: string, expiresAtMs: number) {
  return `يدعوك ${withStableWord(stableName)} ${INVITE_PURPOSE[role] || INVITE_PURPOSE.viewer} عبر ${BRAND.name}. ` +
    `افتح الرابط وسجّل الدخول. الرابط خاص بك وصالح حتى ${formatDay(expiresAtMs)}.\n${link}`;
}
export function sharePageMessage(stableName: string, link: string) {
  return `${withStableWord(stableName)} على ${BRAND.name}:\n${link}`;
}
/** يفتح واتساب على جوال المستخدم نفسه ليختار جهة الاتصال ويرسل من رقمه. */
export const whatsappShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
/** واتساب إسطبل نشر رقمه باختياره: يفتح محادثة معه مباشرة. */
export const whatsappChatUrl = (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`;
/** رابط خارجي آمن للعرض: HTTPS فقط. */
export const safeHttps = (url: string) => (/^https:\/\/[^\s]+$/i.test(url) ? url : "");
/** متصفحات مضمّنة داخل تطبيقات (واتساب وغيره) قد تعيق دخول Google. */
/** متصفح داخل تطبيق آخر (واتساب، سناب…). تطبيق إسطبلي نفسه على أندرويد (native = true) ليس منها رغم أن متصفحه WebView. */
export const isInAppBrowser = (userAgent: string, native = false) =>
  !native && /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly|Twitter|WhatsApp|; wv\)/i.test(userAgent);

const GENERIC = /^(ال)?(إسطبل|اسطبل|أسطبل|مربط|مرابط|مزرعة|نادي|مركز|إسطبلات|اسطبلات)$/;
/** الحرف الأول للشعار التلقائي: يتجاوز كلمات مثل «إسطبل» و«مربط» ليتميز كل إسطبل بحرفه. */
export function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const word = words.find((w) => !GENERIC.test(w)) || words[0] || "";
  return Array.from(word.replace(/^ال(?=.{2,})/, ""))[0] || "";
}
/** حجم الصورة الفعلي من data URL (بالبايت). */
export const dataUrlBytes = (url: string) => {
  const body = url.slice(url.indexOf(",") + 1);
  return Math.floor((body.length * 3) / 4) - (body.endsWith("==") ? 2 : body.endsWith("=") ? 1 : 0);
};
/** أبعاد الصورة بعد التصغير بحيث لا يتجاوز أطول ضلع الحد، مع حفظ النسبة. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
