import type { Row, State } from "../functions/src/domain";
import { bookingFee } from "../functions/src/services";
import { cleanWhatsapp } from "../functions/src/layer-text";
import { BRAND } from "./brand";
import { formatDate } from "./format";

const weekday = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", timeZone: "Asia/Riyadh" });
export function formatDay(ms: number) {
  if (!Number.isFinite(ms)) return "—";
  const date = new Date(ms);
  return weekday.format(date) + " " + formatDate(date.toISOString());
}
function clockTime(value: string) {
  const [hours, minutes] = value.split(":");
  const hour = Number(hours);
  return (hour % 12 || 12) + ":" + minutes + (hour < 12 ? " ص" : " م");
}

export const withStableWord = (name: string) =>
  // إسطبلي: أسماء تبدأ بنوعها («الإسطبل الملكي»، «أكاديمية الفرسان»...) لا يُضاف قبلها «إسطبل».
  /^(ال)?(إسطبل|اسطبل|أسطبل|إصطبل|اصطبل|مربط|مرابط|إسطبلات|اسطبلات|نادي|مركز|مزرعة|أكاديمية|اكاديمية|مدرسة|منتجع)\s/.test(name) ? name : `إسطبل ${name}`;
// إسطبلي: نفس أسماء الصفات في كل التطبيق.
export const INVITE_ROLE_LABELS: Record<string, string> = { admin: "نائب المدير", owner: "مالك خيل", employee: "موظف التشغيل", viewer: "مشاهد" };

const greet = (name?: string) => "السلام عليكم" + (name?.trim() ? "، " + name.trim() : "") + ".";
export function inviteMessage(stable: string, role: string, link: string, expires: number, name?: string) {
  return greet(name) + " يدعوك " + withStableWord(stable) + " للانضمام بصفة " + INVITE_ROLE_LABELS[role] +
    " عبر " + BRAND.name + ". افتح الرابط وسجّل الدخول. الرابط خاص بك وصالح حتى " + formatDay(expires) + ".\n" + link;
}
export function whatsappShareUrl(text: string, phone?: string) {
  let number = "";
  try { number = cleanWhatsapp(phone); } catch { /* اختيار المستلم عند غياب رقم دولي صالح. */ }
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
}
export function bookingPhone(s: State, b: Row) {
  if (b.who === "visitor") return s.users.find(u => u.id === b.visitorId)?.phoneNumber || s.visitorAccounts.find(v => v.id === b.visitorId)?.phone;
  const owner = s.owners.find(o => o.id === b.ownerId);
  return s.users.find(u => u.id === (owner?.linkedUserId || b.ownerId))?.phoneNumber || owner?.phoneNumber;
}
export function bookingMessage(kind: "confirmed" | "cancelled" | "rejected" | "reminder", stable: string, b: Row) {
  const hello = greet(b.who === "owner" ? b.ownerName : b.visitorName);
  const appointment = b.serviceName + " في " + withStableWord(stable) + " يوم " + formatDay(Date.parse(b.date + "T12:00:00Z")) + " الساعة " + clockTime(b.time);
  switch (kind) {
    case "confirmed": return hello + " تأكّد حجزك لخدمة " + appointment + "." +
      (Number(b.price) > 0 ? " المبلغ " + b.price + " ر.س." : "") +
      (bookingFee(b) === 0 ? "" : Number(b.policy?.freeHours) > 0 ? " للإلغاء المجاني، ألغِ قبل الموعد بـ " + b.policy.freeHours + " ساعة على الأقل." : " يمكنك الإلغاء مجانًا حتى الموعد.");
    case "cancelled": return hello + " نعتذر عن إلغاء حجزك لخدمة " + appointment + "." + (b.cancelReason ? " السبب: " + b.cancelReason + "." : "");
    case "rejected": return hello + " نعتذر عن تعذّر قبول طلبك لخدمة " + appointment + ". يسعدنا اختيار موعد آخر يناسبك.";
    case "reminder": return hello + " نذكّرك بموعد " + appointment + ". يسعدنا حضورك.";
  }
}
export function arrearsMessage(stable: string, owner: Row, overdue: number) {
  return greet(owner.displayName) + " نذكّرك بلطف بأن المتأخر على حسابك لدى " + withStableWord(stable) + " يبلغ " +
    overdue.toLocaleString("en-US", {maximumFractionDigits:2}) + " ر.س. يُسعدنا مراجعة التفاصيل معك.";
}
