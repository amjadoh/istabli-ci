import { t } from "./i18n";
// إسطبلي (المرحلة ٣): منطق نصي خالص لطبقات ما قبل الدخول — المسارات، روابط الدعوة والصفحة العامة، ورسائل واتساب.
// التطبيق يجهّز النص ويفتح واتساب المستخدم نفسه؛ لا يرسل شيئاً بنفسه ولا يحفظ رقم أحد.
import { BRAND } from "./brand";

export type Route =
  | { name: "home" }
  | { name: "privacy" }
  | { name: "terms" }
  | { name: "delete-account" }
  | { name: "stables" }
  | { name: "stable"; id: string }
  | { name: "invite"; token: string }
  | { name: "platform" }
  | { name: "about" }
  | { name: "knowledge" };

/** مسار الصفحة ← الشاشة. أي مسار غير معروف يفتح التطبيق نفسه. */
export function parseRoute(pathname: string): Route {
  const [first = "", second = ""] = pathname.split("/").filter(Boolean);
  if (first === "stables" && !second) return { name: "stables" };
  if (first === "s" && /^[A-Za-z0-9_-]{6,64}$/.test(second)) return { name: "stable", id: second };
  if (first === "i" && second) return { name: "invite", token: second };
  if (first === "platform" && !second) return { name: "platform" };
  if (first === "terms" && !second) return { name: "terms" };
  if (first === "privacy" && !second) return {name:"privacy"};
  if (first === "delete-account" && !second) return { name: "delete-account" };
  if (first === "about" && !second) return { name: "about" };
  // إسطبلي: صفحة «معرفة الخيل» العامة.
  if (first === "knowledge" && !second) return { name: "knowledge" };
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
export { formatDay, INVITE_ROLE_LABELS, inviteMessage, whatsappShareUrl } from "./whatsapp-messages";
import { withStableWord } from "./whatsapp-messages";
export function sharePageMessage(stableName: string, link: string) {
  return t("layerlinksText1", {value1: withStableWord(stableName), value2: BRAND.name, value3: link});
}
/** يفتح واتساب على جوال المستخدم نفسه ليختار جهة الاتصال ويرسل من رقمه. */
/** واتساب إسطبل نشر رقمه باختياره: يفتح محادثة معه مباشرة. */
export const whatsappChatUrl = (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`;
/** رابط خارجي آمن للعرض: HTTPS فقط. */
export const safeHttps = (url: string) => (/^https:\/\/[^\s]+$/i.test(url) ? url : "");
/** متصفحات مضمّنة داخل تطبيقات (واتساب وغيره) قد تعيق دخول Google. */
/** متصفح داخل تطبيق آخر (واتساب، سناب…). تطبيق إسطبلي نفسه على أندرويد (native = true) ليس منها رغم أن متصفحه WebView. */
export const isInAppBrowser = (userAgent: string, native = false) =>
  !native && /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly|Twitter|WhatsApp|; wv\)/i.test(userAgent);

/** كلمة «إسطبل» بكل طرق كتابتها (همزة أو بدونها، سين أو صاد، طاء أو تاء، مفرد أو جمع)، وما يشبهها من أسماء المكان. */
const GENERIC = /^(ال)?([اأإآ][سص][طت]بل(ات)?|مربط|مرابط|مزرعة|نادي|مركز)$|^stables?$/i;
/** الحرف مكان الشعار لإسطبل بلا شعار: أول حرف من اسمه، وإن بدأ الاسم بكلمة «إسطبل» فمن الكلمة التي بعدها (قرار أمجد)، وبدون «ال». */
export function monogram(name: string): string {
  const words = name.normalize("NFC").replace(/[\u0640\u064B-\u0652\u0670]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const word = words.find((w) => !GENERIC.test(w)) || words[0] || "";
  return (Array.from(word.replace(/^ال(?=.{2,})/, ""))[0] || "").toUpperCase();
}
/** الحرف كما يُرسم وحده في مربع: الهاء المفردة تشبه الرقم ٥، فتُكتب «هـ». */
export const drawnLetter = (letter: string) => (letter === "ه" ? "هـ" : letter);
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

export function isCurrentOwnerStable(id:string, current:string|null|undefined, memberships:ReadonlyArray<{id:string;role?:string}>) {
  return id===current && memberships.some(m=>m.id===id && (m.role==="owner" || m.role==="viewer"));
}
