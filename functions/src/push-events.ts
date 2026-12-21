import { FINANCE } from "./finance-terms";
import type { Row } from "./domain";
import { slotStart } from "./services";

export const pushCopy = {
  booking_moved: ["غيّرت الإدارة موعد حجزك", "افتح حجوزاتك لمراجعة الموعد الجديد.", "bookings"],
  boarding_offer: ["عرض إيواء بانتظارك", "افتح طلباتك لمراجعة العرض.", "my_requests"],
  boarding_approved: ["قُبل طلب الإيواء", "افتح طلباتك للاطلاع على التفاصيل.", "my_requests"],
  boarding_rejected: ["تعذّر قبول طلب الإيواء", "افتح طلباتك للاطلاع على التفاصيل.", "my_requests"],
  app_feedback: ["بلاغ جديد", "افتح صندوق البلاغات للاطلاع عليه.", "feedback"],
  management_message: ["رسالة من إدارة الإسطبل", "افتح الإشعارات لقراءة الرسالة.", "notifications"],
  stock_low: ["انخفاض المخزون", "وصل أحد الأصناف إلى حد التنبيه.", "inventory"],
  stock_empty: ["نفاد المخزون", "افتح المخزون لمراجعة الصنف.", "inventory"],
  collection_due: [FINANCE.taskCollection, `افتح الدفعات المستلمة لمراجعة «${FINANCE.today}».`, "collections"],
  booking_new: ["طلب حجز جديد", "افتح الحجوزات لمراجعة الطلب.", "schedule"],
  booking_confirmed: ["تأكّد حجزك", "افتح حجوزاتك للاطلاع على الموعد.", "bookings"],
  booking_rejected: ["تحديث طلب الحجز", "تعذّر قبول الطلب. افتح حجوزاتك للتفاصيل.", "bookings"],
  booking_cancelled: ["ألغى الإسطبل الحجز", "افتح حجوزاتك للاطلاع على التفاصيل.", "bookings"],
  appointment: ["تذكير بالموعد", "اقترب موعد حجزك في الإسطبل.", "bookings"],
  arrears: ["تذكير بالمستحقات", `راجع «${FINANCE.ownerStatement}» لمعرفة المبلغ وموعده.`, "income"],
  boarding_new: ["طلب إيواء جديد", "افتح الطلبات لمراجعته.", "requests"],
  invite_new: ["دعوة من إسطبل", "افتح الدعوة للاطلاع عليها.", "invite"],
  invite_used: ["قُبلت دعوة الإسطبل", "يمكنك مراجعة العضو في قائمة الأعضاء.", "members"],
} as const;
export type PushKind = keyof typeof pushCopy;
export type PushEvent = { kind: PushKind; serviceAddition?:boolean; stableId: string; ownerId?: string; bookerId?:string; visitorId?: string; entityId?: string; recipientId?: string; slot?: string; inviteToken?: string };
export function bookingTransition(before: Record<string, any> | undefined, after: Record<string, any>): PushKind | undefined {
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
export function bookingEvent(kind: PushKind, stableId: string, id: string, b: Record<string, any>): PushEvent {
  return {kind,stableId,entityId:id,...(kind === "booking_moved" ? {slot:b.date+" الساعة "+b.time} : {}),...(b.who === "owner" ? {ownerId:b.ownerId,...(!b.createdByStaff && b.createdBy ? {bookerId:b.createdBy} : {})} : {visitorId:b.visitorId})};
}
export function pushRecipients(event: PushEvent, members: Row[]) {
  return members.filter(u => {
    if (u.disabled !== false || u.deleted || u.membershipApproved !== true) return false;
    if (event.kind === "invite_used") return u.role === "admin";
    if (["boarding_new","booking_new"].includes(event.kind)) return ["admin","employee"].includes(u.role);
    if (event.ownerId && ["booking_moved","booking_confirmed","booking_rejected","booking_cancelled","appointment","arrears","boarding_offer","boarding_approved","boarding_rejected"].includes(event.kind) && ["owner","viewer"].includes(u.role)) return (u.ownerRecordId || u.id) === event.ownerId;
    if (event.recipientId && u.id !== event.recipientId) return false;
    if (["stock_empty","stock_low","collection_due"].includes(event.kind)) return !!event.recipientId && ["admin","employee"].includes(u.role);
    if (event.kind === "app_feedback") return !!event.recipientId && u.role === "admin";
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
export function pushMessage(event: PushEvent, userId: string, tag: string, ttl = 7200000, language: "ar"|"en" = "ar") {
  const [, ,page] = pushCopy[event.kind];
  const [defaultTitle,defaultBody] = language === "en" ? englishPushCopy[event.kind] : pushCopy[event.kind];
  const titles:Partial<Record<PushKind,string>>=language==="en" ? {boarding_new:"Additional service request", boarding_offer:"Service offer awaiting approval", boarding_approved:"Horse service enabled",boarding_rejected:"Service request declined"} : {boarding_new:"طلب إضافة خدمة",boarding_offer:"عرض خدمة بانتظار موافقتك",boarding_approved:"فُعّلت الخدمة للخيل",boarding_rejected:"رُفض طلب إضافة الخدمة"};
  const title=event.serviceAddition?titles[event.kind]||defaultTitle:defaultTitle;
  const body=event.serviceAddition?(language==="en" ? "Open My requests for details." : "افتح الطلبات لمراجعة التفاصيل."):defaultBody;
  return {notification:{title,body:event.kind === "booking_moved" && event.slot ? (language === "en" ? englishAppointment(event.slot) : "موعدك الجديد يوم " + event.slot + ".") : body},data:{stableId:event.stableId,userId,page,entityId:event.entityId || "",...(event.inviteToken ? {inviteToken:event.inviteToken} : {})},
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
