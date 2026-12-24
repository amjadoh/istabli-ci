import { language, t } from "./i18n";
import type { Row, State } from "../functions/src/domain";
import { bookingFee } from "../functions/src/services";
import { joinBy } from "../functions/src/arabic-count";
import { cleanWhatsapp } from "../functions/src/layer-text";
import { BRAND } from "./brand";
import { countWords, formatDate } from "./format";

const weekday = new Intl.DateTimeFormat(language==="ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-US-u-ca-gregory-nu-latn", { weekday: "long", timeZone: "Asia/Riyadh" });
export function formatDay(ms: number) {
  if (!Number.isFinite(ms)) return "—";
  const date = new Date(ms);
  return weekday.format(date) + " " + formatDate(date.toISOString());
}
function clockTime(value: string) {
  const [hours, minutes] = value.split(":");
  const hour = Number(hours);
  return (hour % 12 || 12) + ":" + minutes + (hour < 12 ? t("am") : t("pm"));
}

export const withStableWord = (name: string) =>
  // إسطبلي: أسماء تبدأ بنوعها («الإسطبل الملكي»، «أكاديمية الفرسان»...) لا يُضاف قبلها «إسطبل».
  /^(ال)?(إسطبل|اسطبل|أسطبل|إصطبل|اصطبل|مربط|مرابط|إسطبلات|اسطبلات|نادي|مركز|مزرعة|أكاديمية|اكاديمية|مدرسة|منتجع)\s/.test(name) ? name : t("whatsappmessagesText1", {value1: name});
// إسطبلي: نفس أسماء الصفات في كل التطبيق.
export const INVITE_ROLE_LABELS: Record<string, string> = { admin: t("deputyStableOwner"), owner: t("horseOwner2"), employee: t("staffMember"), viewer: t("ownerSAgent") };

const greet = (name?: string) => t("hello") + (name?.trim() ? t("label") + name.trim() : "") + ".";
export function inviteMessage(stable: string, role: string, link: string, expires: number, name?: string) {
  return greet(name) + t("youAreInvitedBy") + withStableWord(stable) + t("toJoinAs") + INVITE_ROLE_LABELS[role] +
    t("using") + BRAND.name + t("openTheLinkAndSignInThis") + formatDay(expires) + ".\n" + link;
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
  const appointment = b.serviceName + t("at2") + withStableWord(stable) + t("on") + formatDay(Date.parse(b.date + "T12:00:00Z")) + t("at") + clockTime(b.time);
  switch (kind) {
    case "confirmed": return hello + t("yourBookingIsConfirmedFor") + appointment + "." +
      (Number(b.price) > 0 ? t("amount3") + b.price + t("sar4") : "") +
      (bookingFee(b, "late_cancel") === 0 ? "" : Number(b.policy?.freeHours) > 0 ? joinBy(t("forFreeCancellationCancelAtLeast") + countWords(Number(b.policy.freeHours), "hour", true)) + t("hoursBeforeYourAppointment") : t("youCanCancelFreeUntilTheAppointment"));
    case "cancelled": return hello + t("canceledAppointment", {appointment}) + (b.cancelReason ? t("reason2") + b.cancelReason + "." : "");
    // إسطبلي (الجولة ٣٢، C-13): سبب الرفض إن كتبه الإسطبل («السبب: …»)، كسبب الإلغاء.
    case "rejected": return hello + t("weCouldNotAcceptYourRequestFor") + appointment +
      (b.rejectReason ? "." + t("reason2") + String(b.rejectReason).trim() : "") + t("pleaseChooseAnotherTimeThatSuitsYou");
    case "reminder": return hello + t("thisIsAReminderFor") + appointment + t("weLookForwardToYourVisit");
  }
}
export function arrearsMessage(stable: string, owner: Row, overdue: number) {
  return greet(owner.displayName) + t("yourOverdueAmountAt") + withStableWord(stable) + t("is") +
    overdue.toLocaleString("en-US", {maximumFractionDigits:2}) + t("sarContactUsToReviewTheDetails");
}
