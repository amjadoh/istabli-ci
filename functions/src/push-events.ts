import { FINANCE } from "./finance-terms";
import type { Row } from "./domain";
import { bookingFollowsHorse, OPEN_BOOKING, slotStart } from "./services";
import { amountText } from "./amount-text";
import { businessDay, dayText } from "./dates";
import { activeReceipt } from "./receipt-cash";
import { pushTopic, topicTag } from "./push-topics";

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
  attendance_undone: ["ألغى الإسطبل تسجيل حضورك", "افتح حجوزاتك للاطلاع على التفاصيل.", "bookings"],
  appointment: ["تذكير بالموعد", "اقترب موعد حجزك في الإسطبل.", "bookings"],
  arrears: ["تذكير بالمستحقات", `راجع «${FINANCE.ownerStatement}» لمعرفة المبلغ وموعده.`, "income"],
  // إسطبلي (T-040، D-046): الدفعة تُستلم خارج التطبيق، فالإشعار يؤكدها لمن دفعها ولوكيله. والتصحيح والإلغاء كذلك، فلا يبقى عنده تأكيد غير صحيح.
  payment_recorded: ["سُجّلت دفعة", `افتح «${FINANCE.ownerStatement}» للاطلاع عليها.`, "income"],
  payment_corrected: ["صُحّحت دفعة مسجّلة", `افتح «${FINANCE.ownerStatement}» للاطلاع عليها.`, "income"],
  payment_voided: ["أُلغيت دفعة مسجّلة", `افتح «${FINANCE.ownerStatement}» للاطلاع على التفاصيل.`, "income"],
  boarding_new: ["طلب إيواء جديد", "افتح الطلبات لمراجعته.", "requests"],
  invite_new: ["دعوة من إسطبل", "افتح الدعوة للاطلاع عليها.", "invite"],
  invite_used: ["قُبلت دعوة الإسطبل", "يمكنك مراجعة العضو في قائمة الأعضاء.", "members"],
  // إسطبلي (D-127): إلغاء الزائر حجزه وقرار المنصة على الصفحة العامة لمالك الإسطبل ونائبه، والرد على سؤال الزائر وحل البلاغ لصاحبه.
  booking_withdrawn: ["ألغى الزائر حجزه", "افتح الحجوزات للاطلاع على التفاصيل.", "schedule"],
  page_approved: ["نُشرت الصفحة العامة للإسطبل", "وافقت إدارة المنصة على صفحة الإسطبل، وهي ظاهرة الآن في دليل الإسطبلات.", "notifications"],
  page_rejected: ["لم تُقبل الصفحة العامة للإسطبل", "افتح الإشعارات لقراءة السبب.", "notifications"],
  // إسطبلي (D-131): إدارة المنصة أخفت الصفحة العامة: لمالك الإسطبل ونائبه بالسبب، مثل الرفض.
  page_hidden: ["أُخفيت الصفحة العامة للإسطبل", "افتح الإشعارات لقراءة السبب.", "notifications"],
  // إسطبلي (P-079، D-131): إيقاف المنصة للإسطبل، بالسبب كذلك.
  stable_suspended: ["أُوقف الإسطبل مؤقتًا", "افتح الإشعارات لقراءة السبب.", "notifications"],
  // إسطبلي (D-128): دعوة أنشأها موظف، ورسوم عدم حضور ألغاها موظف، لمالك الإسطبل ونائبه.
  employee_invite: ["دعوة جديدة أنشأها موظف", "افتح الإشعارات للاطلاع على التفاصيل.", "notifications"],
  employee_attendance: ["ألغى موظف تسجيل حضور", "افتح الإشعارات للاطلاع على التفاصيل.", "notifications"],
  employee_waiver: ["ألغى موظف رسوم عدم الحضور", "افتح الإشعارات للاطلاع على التفاصيل.", "notifications"],
  inquiry_new: ["سؤال جديد من زائر", "افتح صندوق البلاغات للرد عليه.", "feedback"],
  feedback_answered: ["رد الإسطبل على سؤالك", "افتح الإشعارات لقراءة الرد.", "notifications"],
  feedback_resolved: ["تم حل بلاغك", "افتح الإشعارات للاطلاع على التفاصيل.", "notifications"],
} as const;
export type PushKind = keyof typeof pushCopy;
export type PushEvent = { kind: PushKind; serviceAddition?:boolean; timingChange?:boolean; timingClosed?:boolean; /** إسطبلي (C-21): عرض إيواء عدّله الإسطبل. */ offerRevised?:boolean; stableId: string; ownerId?: string; bookerId?:string; visitorId?: string; entityId?: string; recipientId?: string; slot?: string; inviteToken?: string;
  // إسطبلي (الجولة ٣٢): تفاصيل نص الإشعار: سبب الرفض (C-13)، وخروج الخيل (N-08)، وإلغاء الرسوم (C-01).
  reason?: string; horseLeft?: boolean; ownerTransferred?: boolean; horseName?: string; serviceName?: string; bookingDate?: string; amount?: number;
  /** إسطبلي (D-127): ساعة الموعد، واسم صاحب الحجز (للإدارة وحدها)، واسم الإسطبل الداعي. */
  bookingTime?: string; bookerName?: string; stableName?: string;
  /** إسطبلي (D-131): نوع عضوية من قبل الدعوة (والاسم في bookerName)، لمالك الإسطبل ونائبه. */
  memberRole?: string };
/** إسطبلي (D-127): أحداث الطلبات والحجوزات التي تُحفظ في صفحة «الإشعارات» مع إشعار الجوال، ونوع صندوقها: «staff_request» للإدارة والموظف،
 *  و«request_update» لصاحب الطلب (مالك الخيل ووكيله، والزائر). القواعد تفصل النوعين، فلا يقرأ من تغيّرت عضويته تنبيه إدارة قديمًا. */
export const INBOX_EVENTS: Partial<Record<PushKind, "staff_request" | "request_update" | "invite_used">> = {
  // «قبل العضو دعوتك» لمالك الإسطبل ونائبه وحدهما، فله نوعه: الموظف لا يقرأ قائمة الأعضاء (P-057).
  invite_used: "invite_used",
  booking_new: "staff_request", boarding_new: "staff_request", booking_withdrawn: "staff_request",
  booking_moved: "request_update", booking_confirmed: "request_update", booking_rejected: "request_update", booking_cancelled: "request_update",
  fee_waived: "request_update", attendance_undone: "request_update", boarding_offer: "request_update", boarding_approved: "request_update", boarding_rejected: "request_update",
  payment_recorded: "request_update", payment_corrected: "request_update", payment_voided: "request_update",
};
export function bookingTransition(before: Record<string, any> | undefined, after: Record<string, any>): PushKind | undefined {
  // إسطبلي (الجولة ٣٢، C-01): الحالة تبقى «لم يحضر»؛ الإلغاء يُعرف بظهور feeWaiver.
  if (after.feeWaiver && !before?.feeWaiver) return "fee_waived";
  // إسطبلي (D-139): «إلغاء الحضور» يرجع الحجز مؤكدًا: ليس «تأكيد حجز» جديدًا. بلا مبلغ: لا إشعار.
  if (after.attendanceUndone && after.attendanceUndone.at !== before?.attendanceUndone?.at) return Number(after.attendanceUndone.amount || 0) > 0 ? "attendance_undone" : undefined;
  if (before && (before.date !== after.date || before.time !== after.time)) {
    if (after.lastMoveByStaff && OPEN_BOOKING.includes(after.status)) return "booking_moved";
    if (before.status === "confirmed" && after.status === "pending") return "booking_new";
  }
  if (before?.status === after.status) return;
  if (!before && after.status === "pending") return "booking_new";
  if (after.status === "confirmed") return "booking_confirmed";
  if (after.status === "rejected") return "booking_rejected";
  if (after.status === "cancelled" && after.cancelledByStaff) return "booking_cancelled";
  // إسطبلي (D-127): الزائر ألغى حجزه أو طلبه بنفسه (في المهلة أو بعدها): يُبلَّغ مالك الإسطبل ونائبه.
  if (after.who === "visitor" && before && (after.status === "cancelled" || after.status === "late_cancelled")) return "booking_withdrawn";
}
/** إسطبلي (الجولة ٣٢، الإصلاح، R-2): صاحب الحجز الآن. حجز مالك يتبع الخيل (bookingFollowsHorse: مؤكد أو أمواله على كشف الخيل) يُشعَر به
 *  مالك الخيل الحالي (horseOwnerId يقرؤه المشغّل من وثيقة الخيل)، لا معرّف محفوظ في الحجز؛ والطلب المعلّق ونحوه لمن طلبه. */
export function bookingHolder(b: Record<string, any>, horseOwnerId?: string) {
  // إسطبلي (T-091): حجز بقي باسم المالك القديم عند النقل (keptWithOwner) يُشعَر به هو، لا مالك الخيل الحالي.
  return b.who === "owner" && horseOwnerId && !b.keptWithOwner && bookingFollowsHorse(b) ? horseOwnerId : b.ownerId;
}
export function bookingEvent(kind: PushKind, stableId: string, id: string, b: Record<string, any>, horseOwnerId?: string): PushEvent {
  const holder = kind === "attendance_undone" && b.attendanceUndone?.ownerId ? String(b.attendanceUndone.ownerId) : bookingHolder(b, horseOwnerId);
  // إسطبلي (D-127): كل إشعار حجز يذكر الخدمة والخيل واليوم والساعة. اسم صاحب الحجز لإشعارات الإدارة وحدها.
  const forStaff = kind === "booking_new" || kind === "booking_withdrawn";
  const reason = String(kind === "booking_rejected" ? b.rejectReason || "" : kind === "booking_cancelled" ? b.cancelReason || "" : kind === "fee_waived" ? b.feeWaiver?.reason || "" : kind === "attendance_undone" ? b.attendanceUndone?.reason || "" : "").trim();
  const detail = {
    ...(b.serviceName ? { serviceName: String(b.serviceName) } : {}), ...(b.who === "owner" && b.horseName ? { horseName: String(b.horseName) } : {}),
    ...(b.date ? { bookingDate: String(b.date) } : {}), ...(b.time ? { bookingTime: String(b.time) } : {}), ...(reason ? { reason } : {}),
    ...(kind === "booking_cancelled" && b.horseLeft ? { horseLeft: true } : kind === "booking_cancelled" && b.ownerTransferred ? { ownerTransferred: true } : {}),
    ...(kind === "fee_waived" && b.feeWaiver ? { amount: Number(b.feeWaiver.amount || 0) } : {}),
    ...(kind === "attendance_undone" && b.attendanceUndone ? { amount: Number(b.attendanceUndone.amount || 0) } : {}),
    ...(forStaff ? { bookerName: String((b.who === "owner" ? b.ownerName : b.visitorName) || "") } : {}),
  };
  return {kind,stableId,entityId:id,...detail,...(kind === "booking_moved" ? {slot:b.date+" الساعة "+b.time} : {}),...(b.who === "owner" ? {ownerId:holder,...(!b.createdByStaff && b.createdBy && holder === b.ownerId && !b.ownerChangedAt ? {bookerId:b.createdBy} : {})} : {visitorId:b.visitorId})};
}
/** إسطبلي (C-21): الإسطبل عدّل عرض إيواء ينتظر صاحبه: يصله إشعار، ولو لم تتغير حالة الطلب. */
export const offerRevised = (before: Record<string, any> | undefined, after: Record<string, any>) =>
  after.status === "awaiting_owner_approval" && before?.status === after.status && Number(after.offerVersion || 1) > Number(before?.offerVersion || 1);
/** حدث هذه النسخة من العرض ما زال آخرها؟ إشعار العرض الأول المتأخر لا يصل بعد إشعار تعديله. ومفتاحه الطلب ونسخته، فلا يتكرر لها. */
export const offerIsCurrent = (event: Record<string, any>, saved: Record<string, any> | undefined) =>
  !!saved && saved.status === event.status && (event.status !== "awaiting_owner_approval" || Number(saved.offerVersion || 1) === Number(event.offerVersion || 1));
export const offerKey = (requestId: string, after: Record<string, any>, eventId: string) =>
  after.status === "awaiting_owner_approval" && after.reviewedAt ? `offer:${requestId}:${Number(after.offerVersion || 1)}` : eventId;
/** إسطبلي (T-040): ما جرى لدفعة مالك خيل: تسجيل، أو تصحيح (الدفعة الجديدة تحمل correctsReceiptId)، أو إلغاء. أي كتابة أخرى على الدفعة تحديث داخلي بلا إشعار. */
export function paymentTransition(before: Record<string, any> | undefined, after: Record<string, any>): PushKind | undefined {
  if (!before) return !activeReceipt(after as Row) ? undefined : after.correctsReceiptId ? "payment_corrected" : "payment_recorded";
  if (activeReceipt(before as Row) && after.status === "void") return "payment_voided";
}
/** يوم استلام الدفعة: `paidAt`، وفي سجل أقدم وقت تحصيلها (نص أو توقيت Firestore) بيوم الرياض. */
const paymentDay = (r: Record<string, any>) => { const at = r.paidAt || r.collectedAt; return businessDay(typeof at?.toDate === "function" ? at.toDate().toISOString() : at); };
/** دفعة أقدم من هذا إدخال لدفتر سابق، لا دفعة استُلمت الآن: لا إشعار بتسجيلها. بأيام الرياض من وقت التسجيل (`at`)، فلا تتغير بالساعة ولا بإعادة المشغّل. */
export const PAYMENT_NOTICE_DAYS = 31;
export const paymentIsRecent = (r: Record<string, any>, at: string) => Date.parse(businessDay(at)) - Date.parse(paymentDay(r)) <= PAYMENT_NOTICE_DAYS * 86400000;
export function paymentEvent(kind: PushKind, stableId: string, id: string, r: Record<string, any>): PushEvent {
  return { kind, stableId, entityId: id, ownerId: String(r.ownerId || ""), horseName: String(r.horseName || ""),
    amount: Number(r.amount || 0), bookingDate: paymentDay(r) };
}
export function pushRecipients(event: PushEvent, members: Row[]) {
  return members.filter(u => {
    if (u.disabled !== false || u.deleted || u.membershipApproved !== true) return false;
    if (event.kind === "invite_used" || event.kind === "booking_withdrawn") return u.role === "admin";
    // إسطبلي (D-128، P-020): «طلب تغيير موعد الدفع» يراجعه الموظف كذلك، فيصله تنبيهه كبقية الطلبات (كان لمالك الإسطبل ونائبه وحدهما).
    if (["boarding_new","booking_new"].includes(event.kind)) return ["admin","employee"].includes(u.role);
    if (event.ownerId && ["booking_moved","booking_confirmed","booking_rejected","booking_cancelled","fee_waived","attendance_undone","appointment","arrears","boarding_offer","boarding_approved","boarding_rejected","payment_recorded","payment_corrected","payment_voided"].includes(event.kind) && ["owner","viewer"].includes(u.role)) return (u.ownerRecordId || u.id) === event.ownerId;
    if (event.recipientId && u.id !== event.recipientId) return false;
    if (["stock_empty","stock_low","collection_due"].includes(event.kind)) return !!event.recipientId && ["admin","employee"].includes(u.role);
    // إسطبلي (D-143، P-070): البلاغ والسؤال لمن له صندوقهما، ومنهم موظف فُتح له؛ المفتاح نفسه يُفحص عند الكتابة (inboxMembers) وقبل كل جهاز (staffAlertPush).
    if (["app_feedback","inquiry_new"].includes(event.kind)) return !!event.recipientId && ["admin","employee"].includes(u.role);
    if (["month_reclose","page_approved","page_rejected","page_hidden","stable_suspended","employee_invite","employee_waiver","employee_attendance"].includes(event.kind)) return !!event.recipientId && u.role === "admin";
    if (["management_message","feedback_answered","feedback_resolved"].includes(event.kind)) return !!event.recipientId && ["admin","employee","owner","viewer","visitor"].includes(u.role);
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
  "attendance_undone": ["The stable undid your attendance record", "Open My bookings for details."],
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
  "payment_recorded": [
    "Payment recorded",
    "Open your account statement to see it."
  ],
  "payment_corrected": [
    "A recorded payment was corrected",
    "Open your account statement to see it."
  ],
  "payment_voided": [
    "A recorded payment was canceled",
    "Open your account statement for details."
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
  ],
  "booking_withdrawn": [
    "Visitor canceled a booking",
    "Open Bookings for details."
  ],
  "page_approved": [
    "Your stable's public page is live",
    "Platform administration approved the page. It is now shown in the stable directory."
  ],
  "page_hidden": [
    "Your stable's public page was hidden",
    "Open Notifications to read the reason."
  ],
  "stable_suspended": [
    "Your stable was temporarily suspended",
    "Open Notifications to read the reason."
  ],
  "page_rejected": [
    "Your stable's public page was not approved",
    "Open Notifications to read the reason."
  ],
  "employee_invite": [
    "A staff member created an invitation",
    "Open Notifications for details."
  ],
  "employee_attendance": ["A staff member undid an attendance record", "Open Notifications for details."],
  "employee_waiver": [
    "A staff member waived a no-show fee",
    "Open Notifications for details."
  ],
  "inquiry_new": [
    "New question from a visitor",
    "Open the reports inbox to answer it."
  ],
  "feedback_answered": [
    "The stable answered your question",
    "Open Notifications to read the answer."
  ],
  "feedback_resolved": [
    "Your report was resolved",
    "Open Notifications for details."
  ]
} satisfies Record<PushKind,[string,string]>;
function englishAppointment(slot: string, what = "") {
  const [day, time] = slot.split(" الساعة ");
  const date = new Date(day + "T" + time + ":00+03:00");
  if (!Number.isFinite(date.getTime())) return englishPushCopy.booking_moved[1];
  const zone = {timeZone: "Asia/Riyadh"};
  const when = date.toLocaleDateString("en-US", {...zone, weekday: "long", month: "short", day: "numeric"});
  const clock = date.toLocaleTimeString("en-US", {...zone, hour: "numeric", minute: "2-digit"});
  return "Your new appointment" + (what && " for " + what) + " is " + when + " at " + clock + ".";
}
/** إسطبلي (الجولة ٣٣، مراجعة ١٠): «11/12/2026 الساعة 17:00» بدل «2026-12-11 الساعة 17:00» الخام. event.slot نفسه لا يتغير (يقرؤه
 *  englishAppointment بتاريخه الأصلي، ومفتاح التذكير يُبنى منه). */
function arabicAppointment(slot: string) {
  const [day, time] = slot.split(" الساعة ");
  return time === undefined ? slot : dayText(day) + " الساعة " + time;
}
const MEMBER_TYPE: Record<string, [string, string]> = { admin: ["نائب مالك الإسطبل", "Deputy stable owner"], employee: ["الموظف", "Staff member"],
  owner: ["مالك الخيل", "Horse owner"], viewer: ["وكيل المالك", "Owner's agent"] };
/** إسطبلي (الجولة ٣٢، ثم D-127): نص الإشعار بتفاصيله (الخدمة والخيل واليوم والساعة والسبب)، أو "" فيبقى النص الثابت. لا مبالغ فيه إلا لمن
 *  تخصه وحده: رسوم أُلغيت عنه (C-01)، ودفعة سجّلها الإسطبل باسمه (T-040). */
function eventDetailBody(event: PushEvent, language: "ar"|"en") {
  const en = language === "en", { serviceName: service = "", horseName: horse = "", reason = "", kind } = event;
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): تاريخ الحجز «11/12/2026» كما في التطبيق، لا «2026-12-11» الخام.
  const day = event.bookingDate ? dayText(event.bookingDate) : "", time = event.bookingTime || "";
  if (kind === "invite_used") {
    const [ar, english] = MEMBER_TYPE[event.memberRole || ""] || ["", ""];
    return event.bookerName && ar ? (en ? event.bookerName + " joined as " + english + "." : "انضم " + event.bookerName + ". نوع العضوية: " + ar + ".") : "";
  }
  if (["page_rejected", "page_hidden", "stable_suspended"].includes(kind)) return reason && (en ? "Reason: " : "السبب: ") + reason;
  if (event.timingChange) return horse && (en ? "Horse: " + horse + "." : "الخيل: «" + horse + "».");
  if (event.serviceAddition) return service && horse && (en ? service + " for " + horse + "." : "خدمة " + service + " للخيل «" + horse + "».");
  if (kind.startsWith("boarding_")) return horse && (en ? "Boarding request for " + horse + "." : "طلب إيواء الخيل «" + horse + "».");
  if (kind === "booking_cancelled" && event.horseLeft)
    return en ? horse + " left the stable, so your booking (" + service + ", " + day + ") was canceled with no fee."
      : "خرج «" + horse + "» من الإسطبل، فأُلغي حجزك (" + service + "، " + day + ") بلا رسوم.";
  if (kind === "booking_cancelled" && event.ownerTransferred)
    return en ? "Ownership of " + horse + " was transferred, so your booking request (" + service + ", " + day + ") was canceled with no fee."
      : "نُقلت ملكية «" + horse + "»، فأُلغي طلب حجزك (" + service + "، " + day + ") بلا رسوم.";
  if (kind === "attendance_undone" && reason) {
    const amount = amountText(Number(event.amount || 0));
    return en ? "Your attendance for " + service + " on " + day + " was removed, with its " + amount + " SAR. Reason: " + reason
      : "أُلغي تسجيل حضورك لحجز " + service + " يوم " + day + "، ومعه مبلغ " + amount + " ر.س. السبب: " + reason;
  }
  if (kind === "fee_waived" && reason) {
    const amount = amountText(Number(event.amount || 0));
    return en ? "The " + amount + " SAR no-show fee for your " + service + " booking on " + day + " was waived. Reason: " + reason
      : "أُلغيت رسوم عدم الحضور " + amount + " ر.س عن حجز " + service + " يوم " + day + ". السبب: " + reason;
  }
  if (kind === "payment_recorded" || kind === "payment_corrected" || kind === "payment_voided") {
    const sum = amountText(Number(event.amount || 0));
    if (en) {
      const rest = (horse && " for " + horse) + (day && ", dated " + day);
      return kind === "payment_voided" ? "The " + sum + " SAR payment" + rest + " was canceled."
        : (kind === "payment_corrected" ? "Corrected amount: " : "The stable received ") + sum + " SAR" + rest + ".";
    }
    const rest = (horse && " عن الخيل «" + horse + "»") + (day && " بتاريخ " + day) + ".";
    return kind === "payment_voided" ? "أُلغيت دفعة بمبلغ " + sum + " ر.س" + rest
      : (kind === "payment_corrected" ? "المبلغ بعد التصحيح " : "استلم الإسطبل ") + sum + " ر.س" + rest;
  }
  const what = service + (service && horse ? (en ? " for " + horse : " للخيل «" + horse + "»") : "");
  if (kind === "booking_moved" && event.slot)
    return en ? englishAppointment(event.slot, what) : "موعدك الجديد" + (what && " لحجز " + what) + " يوم " + arabicAppointment(event.slot) + ".";
  const why = reason && (en ? " Reason: " : " السبب: ") + reason;
  if (!what || !day || !time) return kind === "booking_rejected" && reason ? (en ? "The request was declined." : "تعذّر قبول الطلب.") + why : "";
  const at = what + (en ? " on " + day + " at " + time : " يوم " + day + " الساعة " + time);
  switch (kind) {
    case "booking_new": case "booking_withdrawn": return (event.bookerName ? event.bookerName + ": " : "") + at + ".";
    case "booking_confirmed": return (en ? "Your booking: " : "حجزك: ") + at + ".";
    case "booking_rejected": return (en ? "Your request was declined: " : "تعذّر قبول طلب حجز ") + at + "." + why;
    case "booking_cancelled": return (en ? "Canceled booking: " : "أُلغي حجز ") + at + "." + why;
    case "appointment": return (en ? "Your booking: " : "موعد حجزك: ") + at + ".";
  }
  return "";
}
/** عنوان الإشعار ونصه بلغة المستلم: للجوال ولصفحة «الإشعارات» معًا. */
export function eventText(event: PushEvent, language: "ar"|"en" = "ar") {
  const [defaultTitle,defaultBody] = language === "en" ? englishPushCopy[event.kind] : pushCopy[event.kind];
  const titles:Partial<Record<PushKind,string>>=language==="en" ? {boarding_new:"Additional service request", boarding_offer:"Service offer awaiting approval", boarding_approved:"Horse service enabled",boarding_rejected:"Service request declined"} : {boarding_new:"طلب إضافة خدمة",boarding_offer:"عرض خدمة بانتظار موافقتك",boarding_approved:"فُعّلت الخدمة للخيل",boarding_rejected:"رُفض طلب إضافة الخدمة"};
  // إسطبلي (الجولة ٢٩، ق-4): عناوين «طلب تغيير موعد الدفع» بلغة كل مستلم.
  const timingTitles:Partial<Record<PushKind,string>>=language==="en" ? {boarding_new:"Due date change request",boarding_approved:"Due date change approved",boarding_rejected:event.timingClosed?"Due date change request closed":"Due date change declined"}
    : {boarding_new:"طلب تغيير موعد الدفع",boarding_approved:"قُبل طلب تغيير موعد الدفع",boarding_rejected:event.timingClosed?"أُغلق طلب تغيير موعد الدفع":"رُفض طلب تغيير موعد الدفع"};
  // إسطبلي (D-127): إشعار الدعوة يذكر اسم الإسطبل الداعي.
  const invited=event.kind === "invite_new" && event.stableName ? (language === "en" ? "Invitation from " + event.stableName : "دعوة من «" + event.stableName + "»") : "";
  const revised=event.offerRevised ? (language === "en" ? "Boarding offer updated" : "عُدّل عرض الإيواء") : "";
  const title=invited || revised || (event.timingChange?timingTitles[event.kind]||defaultTitle:event.serviceAddition?titles[event.kind]||defaultTitle:defaultTitle);
  const fallback=event.timingChange && event.kind!=="boarding_new" || event.serviceAddition?(language==="en" ? "Open My requests for details." : "افتح الطلبات لمراجعة التفاصيل."):defaultBody;
  return {title,body:eventDetailBody(event,language) || fallback};
}
/** إسطبلي (العطل 63): وسم الحدث في درج الجوال، بموضوعه لا بمعرّفه. */
export const eventTag = (event: PushEvent) => topicTag(pushTopic(event.kind, pushCopy[event.kind][2]), event.stableId, event.entityId);
export function pushMessage(event: PushEvent, userId: string, tag: string, ttl = 7200000, language: "ar"|"en" = "ar") {
  const page = pushCopy[event.kind][2];
  // إسطبلي (D-127): `inbox` = الحدث محفوظ في «الإشعارات»، فالتطبيق المفتوح في الإسطبل نفسه يعرضه من هناك ولا يكرره.
  return {notification:eventText(event,language),data:{stableId:event.stableId,userId,page,entityId:event.entityId || "",inbox:INBOX_EVENTS[event.kind] || STORED_ALERTS.has(event.kind) ? "1" : "",...(event.inviteToken ? {inviteToken:event.inviteToken} : {})},
    android:{priority:"high" as const, ttl, notification:{tag}}};
}
/** إشعارات مصدرها تنبيه محفوظ أصلًا (staffAlerts): تُرسل بعد حفظه. */
export const STORED_ALERTS: ReadonlySet<PushKind> = new Set<PushKind>(["app_feedback","inquiry_new","management_message","stock_low","stock_empty","collection_due","month_reclose","page_approved","page_rejected","page_hidden","stable_suspended","employee_invite","employee_waiver","feedback_answered","feedback_resolved"]);
export type PushTransport = (token: string, message: ReturnType<typeof pushMessage>) => Promise<void>;
export async function deliverDevice(token: string, message: ReturnType<typeof pushMessage>, send: PushTransport) {
  try { await send(token,message); return "sent"; }
  catch (error) {
    const code=(error as {code?:string}).code;
    if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") return "dead";
    throw error;
  }
}
