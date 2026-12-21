import { FINANCE } from "./finance-terms";
import type { Row } from "./domain";
import { bookingFollowsHorse, slotStart } from "./services";
import { amountText } from "./amount-text";
import { dayText } from "./dates";

export const pushCopy = {
  booking_moved: ["غيّرت الإدارة موعد حجزك", "افتح حجوزاتك لمراجعة الموعد الجديد.", "bookings"],
  boarding_offer: ["عرض إيواء بانتظارك", "افتح طلباتك لمراجعة العرض.", "my_requests"],
  boarding_approved: ["قُبل طلب الإيواء", "افتح طلباتك للاطلاع على التفاصيل.", "my_requests"],
  boarding_rejected: ["تعذّر قبول طلب الإيواء", "افتح طلباتك للاطلاع على التفاصيل.", "my_requests"],
  app_feedback: ["بلاغ جديد", "افتح صندوق البلاغات للاطلاع عليه.", "feedback"],
  management_message: ["رسالة من إدارة الإسطبل", "افتح الإشعارات لقراءة الرسالة.", "notifications"],
  // إسطبلي (G-02): تنبيه قبل الإقفال التلقائي لشهر مفتوح للتعديل، لمالك الإسطبل ونائبه.
  month_reclose: ["إقفال تلقائي قريب لشهر مفتوح للتعديل", "افتح الإشعارات للاطلاع على الموعد.", "notifications"],
  stock_low: ["انخفاض المخزون", "وصل أحد الأصناف إلى حد التنبيه.", "inventory"],
  stock_empty: ["نفاد المخزون", "افتح المخزون لمراجعة الصنف.", "inventory"],
  collection_due: [FINANCE.taskCollection, `افتح الدفعات المستلمة لمراجعة «${FINANCE.today}».`, "collections"],
  booking_new: ["طلب حجز جديد", "افتح الحجوزات لمراجعة الطلب.", "schedule"],
  booking_confirmed: ["تأكّد حجزك", "افتح حجوزاتك للاطلاع على الموعد.", "bookings"],
  booking_rejected: ["تحديث طلب الحجز", "تعذّر قبول الطلب. افتح حجوزاتك للتفاصيل.", "bookings"],
  booking_cancelled: ["ألغى الإسطبل الحجز", "افتح حجوزاتك للاطلاع على التفاصيل.", "bookings"],
  // إسطبلي (الجولة ٣٢، C-01، الصف 189 والصف 8): إلغاء رسوم عدم الحضور يصل لصاحب الحجز.
  fee_waived: ["ألغى الإسطبل رسوم عدم الحضور", "افتح حجوزاتك للاطلاع على التفاصيل.", "bookings"],
  appointment: ["تذكير بالموعد", "اقترب موعد حجزك في الإسطبل.", "bookings"],
  arrears: ["تذكير بالمستحقات", `راجع «${FINANCE.ownerStatement}» لمعرفة المبلغ وموعده.`, "income"],
  boarding_new: ["طلب إيواء جديد", "افتح الطلبات لمراجعته.", "requests"],
  invite_new: ["دعوة من إسطبل", "افتح الدعوة للاطلاع عليها.", "invite"],
  invite_used: ["قُبلت دعوة الإسطبل", "يمكنك مراجعة العضو في قائمة الأعضاء.", "members"],
} as const;
export type PushKind = keyof typeof pushCopy;
export type PushEvent = { kind: PushKind; serviceAddition?:boolean; timingChange?:boolean; timingClosed?:boolean; stableId: string; ownerId?: string; bookerId?:string; visitorId?: string; entityId?: string; recipientId?: string; slot?: string; inviteToken?: string;
  // إسطبلي (الجولة ٣٢): تفاصيل نص الإشعار: سبب الرفض (C-13)، وخروج الخيل (N-08)، وإلغاء الرسوم (C-01).
  reason?: string; horseLeft?: boolean; ownerTransferred?: boolean; horseName?: string; serviceName?: string; bookingDate?: string; amount?: number };
export function bookingTransition(before: Record<string, any> | undefined, after: Record<string, any>): PushKind | undefined {
  // إسطبلي (الجولة ٣٢، C-01): الحالة تبقى «لم يحضر»؛ الإلغاء يُعرف بظهور feeWaiver.
  if (after.feeWaiver && !before?.feeWaiver) return "fee_waived";
  if (before && (before.date !== after.date || before.time !== after.time)) {
    if (after.lastMoveByStaff && ["pending","confirmed"].includes(after.status)) return "booking_moved";
    if (before.status === "confirmed" && after.status === "pending") return "booking_new";
  }
  if (before?.status === after.status) return;
  if (!before && after.status === "pending") return "booking_new";
  if (after.status === "confirmed") return "booking_confirmed";
  if (after.status === "rejected") return "booking_rejected";
  if (after.status === "cancelled" && after.cancelledByStaff) return "booking_cancelled";
}
/** إسطبلي (الجولة ٣٢، الإصلاح، R-2): صاحب الحجز الآن. حجز مالك يتبع الخيل (bookingFollowsHorse: مؤكد أو أمواله على كشف الخيل) يُشعَر به
 *  مالك الخيل الحالي (horseOwnerId يقرؤه المشغّل من وثيقة الخيل)، لا معرّف محفوظ في الحجز؛ والطلب المعلّق ونحوه لمن طلبه. */
export function bookingHolder(b: Record<string, any>, horseOwnerId?: string) {
  // إسطبلي (T-091): حجز بقي باسم المالك القديم عند النقل (keptWithOwner) يُشعَر به هو، لا مالك الخيل الحالي.
  return b.who === "owner" && horseOwnerId && !b.keptWithOwner && bookingFollowsHorse(b) ? horseOwnerId : b.ownerId;
}
export function bookingEvent(kind: PushKind, stableId: string, id: string, b: Record<string, any>, horseOwnerId?: string): PushEvent {
  const holder = bookingHolder(b, horseOwnerId);
  const detail = kind === "booking_rejected" && String(b.rejectReason || "").trim() ? {reason:String(b.rejectReason).trim()}
    : kind === "booking_cancelled" && b.horseLeft ? {horseLeft:true,horseName:String(b.horseName || ""),serviceName:String(b.serviceName || ""),bookingDate:String(b.date || "")}
    : kind === "booking_cancelled" && b.ownerTransferred ? {ownerTransferred:true,horseName:String(b.horseName || ""),serviceName:String(b.serviceName || ""),bookingDate:String(b.date || "")}
    : kind === "fee_waived" && b.feeWaiver ? {reason:String(b.feeWaiver.reason || ""),amount:Number(b.feeWaiver.amount || 0),serviceName:String(b.serviceName || ""),bookingDate:String(b.date || "")}
    : {};
  return {kind,stableId,entityId:id,...detail,...(kind === "booking_moved" ? {slot:b.date+" الساعة "+b.time} : {}),...(b.who === "owner" ? {ownerId:holder,...(!b.createdByStaff && b.createdBy && holder === b.ownerId && !b.ownerChangedAt ? {bookerId:b.createdBy} : {})} : {visitorId:b.visitorId})};
}
export function pushRecipients(event: PushEvent, members: Row[]) {
  return members.filter(u => {
    if (u.disabled !== false || u.deleted || u.membershipApproved !== true) return false;
    if (event.kind === "invite_used") return u.role === "admin";
    // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» يراجعه مالك الإسطبل وحده، فلا يُنبَّه به الموظف.
    if (event.kind === "boarding_new" && event.timingChange) return u.role === "admin";
    if (["boarding_new","booking_new"].includes(event.kind)) return ["admin","employee"].includes(u.role);
    if (event.ownerId && ["booking_moved","booking_confirmed","booking_rejected","booking_cancelled","fee_waived","appointment","arrears","boarding_offer","boarding_approved","boarding_rejected"].includes(event.kind) && ["owner","viewer"].includes(u.role)) return (u.ownerRecordId || u.id) === event.ownerId;
    if (event.recipientId && u.id !== event.recipientId) return false;
    if (["stock_empty","stock_low","collection_due"].includes(event.kind)) return !!event.recipientId && ["admin","employee"].includes(u.role);
    if (event.kind === "app_feedback" || event.kind === "month_reclose") return !!event.recipientId && u.role === "admin";
    if (event.kind === "management_message") return !!event.recipientId && ["admin","employee","owner","viewer","visitor"].includes(u.role);
    if (["boarding_offer","boarding_rejected","boarding_approved"].includes(event.kind))
      return ["owner","viewer","visitor"].includes(u.role) && (u.ownerRecordId || u.id) === event.ownerId &&
        (!!event.recipientId || u.role !== "viewer");
    if (event.visitorId) return u.id === event.visitorId;
    return false;
  }).map(u => u.id);
}
export function appointmentDue(b: Record<string, any>, now: number) {
  const remaining = slotStart(b.date,b.time) - now;
  return b.status === "confirmed" && remaining > 0 && remaining <= 2 * 3600000;
}
const englishPushCopy = {
  "booking_moved": [
    "Booking rescheduled",
    "Open My bookings to see the new time."
  ],
  "boarding_offer": [
    "Boarding offer",
    "Open My requests to review the offer."
  ],
  "boarding_approved": [
    "Boarding request approved",
    "Open My requests for details."
  ],
  "boarding_rejected": [
    "Boarding request declined",
    "Open My requests for details."
  ],
  "app_feedback": [
    "New report",
    "Open the reports inbox to review it."
  ],
  "management_message": [
    "Message from stable management",
    "Open Notifications to read it."
  ],
  "month_reclose": [
    "A month open for editing will close automatically soon",
    "Open Notifications to see the date."
  ],
  "stock_low": [
    "Low stock",
    "An item reached its alert level."
  ],
  "stock_empty": [
    "Out of stock",
    "Open Inventory to review the item."
  ],
  "collection_due": [
    "Owner collections today",
    "Open Payments received to review amounts due today."
  ],
  "booking_new": [
    "New booking request",
    "Open Bookings to review the request."
  ],
  "booking_confirmed": [
    "Booking confirmed",
    "Open My bookings for the appointment details."
  ],
  "booking_rejected": [
    "Booking request updated",
    "The request was declined. Open My bookings for details."
  ],
  "booking_cancelled": [
    "Stable canceled the booking",
    "Open My bookings for details."
  ],
  "fee_waived": [
    "The stable waived the no-show fee",
    "Open My bookings for details."
  ],
  "appointment": [
    "Appointment reminder",
    "Your stable appointment is approaching."
  ],
  "arrears": [
    "Payment reminder",
    "Review your account statement for the amount and due date."
  ],
  "boarding_new": [
    "New boarding request",
    "Open Requests to review it."
  ],
  "invite_new": [
    "Stable invitation",
    "Open the invitation for details."
  ],
  "invite_used": [
    "Stable invitation accepted",
    "Find the member in Members."
  ]
} satisfies Record<PushKind,[string,string]>;
function englishAppointment(slot: string) {
  const [day, time] = slot.split(" الساعة ");
  const date = new Date(day + "T" + time + ":00+03:00");
  if (!Number.isFinite(date.getTime())) return englishPushCopy.booking_moved[1];
  const zone = {timeZone: "Asia/Riyadh"};
  const when = date.toLocaleDateString("en-US", {...zone, weekday: "long", month: "short", day: "numeric"});
  const clock = date.toLocaleTimeString("en-US", {...zone, hour: "numeric", minute: "2-digit"});
  return "Your new appointment is " + when + " at " + clock + ".";
}
/** إسطبلي (الجولة ٣٣، مراجعة ١٠): «11/12/2026 الساعة 17:00» بدل «2026-12-11 الساعة 17:00» الخام. event.slot نفسه لا يتغير (يقرؤه
 *  englishAppointment بتاريخه الأصلي، ومفتاح التذكير يُبنى منه). */
function arabicAppointment(slot: string) {
  const [day, time] = slot.split(" الساعة ");
  return time === undefined ? slot : dayText(day) + " الساعة " + time;
}
/** إسطبلي (الجولة ٣٢): نص الإشعار بتفاصيل الحجز إن وُجدت (C-13 وN-08 وC-01)، وإلا النص الثابت. */
function bookingDetailBody(event: PushEvent, language: "ar"|"en") {
  const en = language === "en";
  if (event.kind === "booking_rejected" && event.reason)
    return en ? "The request was declined. Reason: " + event.reason : "تعذّر قبول الطلب. السبب: " + event.reason;
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): تاريخ الحجز «11/12/2026» كما في التطبيق، لا «2026-12-11» الخام.
  const day = dayText(event.bookingDate);
  if (event.kind === "booking_cancelled" && event.horseLeft)
    return en ? event.horseName + " left the stable, so your booking (" + event.serviceName + ", " + day + ") was canceled with no fee."
      : "خرج «" + event.horseName + "» من الإسطبل، فأُلغي حجزك (" + event.serviceName + "، " + day + ") بلا رسوم.";
  if (event.kind === "booking_cancelled" && event.ownerTransferred)
    return en ? "Ownership of " + event.horseName + " was transferred, so your booking request (" + event.serviceName + ", " + day + ") was canceled with no fee."
      : "نُقلت ملكية «" + event.horseName + "»، فأُلغي طلب حجزك (" + event.serviceName + "، " + day + ") بلا رسوم.";
  if (event.kind === "fee_waived" && event.reason) {
    const amount = amountText(Number(event.amount || 0));
    return en ? "The " + amount + " SAR no-show fee for your " + event.serviceName + " booking on " + day + " was waived. Reason: " + event.reason
      : "أُلغيت رسوم عدم الحضور " + amount + " ر.س عن حجز " + event.serviceName + " يوم " + day + ". السبب: " + event.reason;
  }
  return "";
}
export function pushMessage(event: PushEvent, userId: string, tag: string, ttl = 7200000, language: "ar"|"en" = "ar") {
  const [, ,page] = pushCopy[event.kind];
  const [defaultTitle,defaultBody] = language === "en" ? englishPushCopy[event.kind] : pushCopy[event.kind];
  const titles:Partial<Record<PushKind,string>>=language==="en" ? {boarding_new:"Additional service request", boarding_offer:"Service offer awaiting approval", boarding_approved:"Horse service enabled",boarding_rejected:"Service request declined"} : {boarding_new:"طلب إضافة خدمة",boarding_offer:"عرض خدمة بانتظار موافقتك",boarding_approved:"فُعّلت الخدمة للخيل",boarding_rejected:"رُفض طلب إضافة الخدمة"};
  // إسطبلي (الجولة ٢٩، ق-4): عناوين «طلب تغيير موعد الدفع» بلغة كل مستلم.
  const timingTitles:Partial<Record<PushKind,string>>=language==="en" ? {boarding_new:"Due date change request",boarding_approved:"Due date change approved",boarding_rejected:event.timingClosed?"Due date change request closed":"Due date change declined"}
    : {boarding_new:"طلب تغيير موعد الدفع",boarding_approved:"قُبل طلب تغيير موعد الدفع",boarding_rejected:event.timingClosed?"أُغلق طلب تغيير موعد الدفع":"رُفض طلب تغيير موعد الدفع"};
  const title=event.timingChange?timingTitles[event.kind]||defaultTitle:event.serviceAddition?titles[event.kind]||defaultTitle:defaultTitle;
  const body=event.timingChange && event.kind!=="boarding_new" || event.serviceAddition?(language==="en" ? "Open My requests for details." : "افتح الطلبات لمراجعة التفاصيل."):bookingDetailBody(event,language) || defaultBody;
  return {notification:{title,body:event.kind === "booking_moved" && event.slot ? (language === "en" ? englishAppointment(event.slot) : "موعدك الجديد يوم " + arabicAppointment(event.slot) + ".") : body},data:{stableId:event.stableId,userId,page,entityId:event.entityId || "",...(event.inviteToken ? {inviteToken:event.inviteToken} : {})},
    android:{priority:"high" as const, ttl, notification:{tag}}};
}
export type PushTransport = (token: string, message: ReturnType<typeof pushMessage>) => Promise<void>;
export async function deliverDevice(token: string, message: ReturnType<typeof pushMessage>, send: PushTransport) {
  try { await send(token,message); return "sent"; }
  catch (error) {
    const code=(error as {code?:string}).code;
    if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") return "dead";
    throw error;
  }
}
