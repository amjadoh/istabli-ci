/**
 * Server commands for services and bookings. Called from applyCommand inside
 * the same Firestore transaction, so a booking, its place in the slot and any
 * charge it creates are saved together or not at all.
 */
import { ensure, date, money, OPEN_REQUEST, staff, statementHorizon, type Actor, type Collection, type Command, type Row, type State } from "./domain";
import {historyFull,missedSession,readSchedule,horseSchedule,agreedSchedule,missingSchedule,subscribeSchedule} from "./service-schedule";
import {TIMES_COMPLETE,agreeTimes,latestTimes,maxRecorded,maxTimes,performanceProblem,performedAmount,readTimes,recallHeld,reduceTimes} from "./service-times";
import {changedService,changedServiceText} from "./boarding-offer";
import { assertCountedToday, assertOpenFrom, assertOpenPeriod, assertShownMonth, settledMonth } from "./periods";
import { LAYER_LIMITS, riyadhDay, safeName } from "./layer-text";
import { chargeBookingId, endOfMonth, horseAccount, ownerViews, refreshAccountBalance, standingPeriods, wholeItemId } from "./accounts";
import { stayDates, MAX_PAUSES, PAUSE_NOT_FOUND, PAUSE_NOT_MONTHLY, PAUSE_RESUME_CLOSED, endPause, pauseInMonth, pauseMonths, pauseProblem, pausesOf } from "./service-pause";
import { accountingStart } from "./accounting-boundary";
import { assignServiceOwner, EXPENSE_OWNER_CHOICES, EXPENSE_OWNER_INVALID, holderAt, OWNER_CHOICE_NEEDED, ownerOnDate, ownershipKnown, ownershipOn, periodsRow, SERVICE_OWNER_NO_PREVIOUS } from "./owner-transfer";
import { horsePresentOn } from "./feeding";
import { amountText } from "./amount-text";
import { arabicCount } from "./arabic-count";
import { paidItems, staffServiceCancelProblem } from "./staff-rules";
import { can } from "./switches";
import {
  BOARDING_SERVICE_ID, SERVICE_UNITS, SESSION_DURATIONS, BOOKING_WINDOW_DAYS, MAX_SERVICE_CHARGES, raiseKept, serviceHistoryFull,
  OPEN_BOOKING, addDays, bookingFee, bookingPolicy, policyWording, bookingPrice, cents, generateSlots,
  ownsBooking, isLateCancellation, isPrivateHorse, lineTotal, perUsePrice, slotDocId, slotStart,
  subscriptionPrice, subscribedPrice, upcomingService, serviceStartProblem, servedUntil, startedHistory, upcomingServiceBookings, validTime, visitorBalance, weekday, normalizePhone, overlaps, EXIT_CANCELS_BOOKING,
} from "./services";

export const serviceActions = new Set([
  "service.add.request", "service.add.review", "service.add.respond","service.performance",
  "service.save",
  "horse.services.save",
  "horse.service.pause",
  "horse.service.resume",
  "service.record",
  "service.record.cancel",
  "booking.create",
  "booking.review",
  "booking.cancel",
  "booking.move",
  "booking.attendance",
  "booking.fee.waive",
  "visitor.payment",
  "visitor.payment.void",
]);
/** Commands open to owners and visitors; every other service command is for staff. */
export const bookerActions = new Set(["booking.create", "booking.cancel", "booking.move","service.add.request","service.add.respond"]);

const text = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
const required = (v: unknown, label: string, max = 100) => {
  const s = text(v, max);
  ensure(s, `أكمل ${label}`);
  return s;
};
const amount = (v: unknown, label: string) => {
  const n = Number(v);
  ensure(v !== "" && v !== null && v !== undefined && Number.isFinite(n) && n >= 0 && n <= 1000000,
    `قيمة ${label} غير صحيحة`);
  return money(n);
};
const integer = (v: unknown, label: string, min: number, max: number) => {
  const n = Number(v);
  ensure(Number.isInteger(n) && n >= min && n <= max, `قيمة ${label} غير صحيحة`);
  return n;
};
function find(s: State, c: Collection, id?: string) {
  const r = (s[c] || []).find((x) => x.id === id);
  ensure(r, "السجل غير موجود");
  return r;
}
const ownerKey = (a: Actor) => a.ownerRecordId || a.uid;
const isBooker = (a: Actor) => a.role === "owner" || a.role === "viewer" || a.role === "visitor";
export { ownsBooking } from "./services";
/** إسطبلي (D-124): تاريخ بدء خدمة شهرية لا يسبق دخول الخيل ولا بداية الحسابات، ولا يمس شهرًا مقفلًا. */
function assertServiceStart(s: State, h: Row, entry: Row | undefined, start: string, today: string) {
  const problem = serviceStartProblem(h, entry, start, today, s.financialPeriods.filter((p) => p.closed).map((p) => String(p.id)), accountingStart(s));
  ensure(!problem, problem);
}
/** رسالة منع الحجز لمن عليه رسوم عدم حضور أو إلغاء متأخر غير مسددة في حسابه كزائر. */
const blockedText = (mine: boolean, unpaidFees: number) =>
  `على ${mine ? "حسابك" : "حساب الزائر"} رسوم عدم حضور أو إلغاء متأخر غير مسددة بقيمة ${amountText(unpaidFees)} ر.س، ويمكن الحجز بعد سدادها في الإسطبل`;
const sameName = (a: unknown, b: unknown) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** Horse charge from a per-use service or an owner booking; a closed month is never changed. */
function chargeHorse(s: State, h: Row, charge: Row, today: string, now: string) {
  ensure(!isPrivateHorse(h), "الخيل ملك الإسطبل ولا يُحتسب عليه سداد");
  const charges = [...(h.serviceCharges || [])];
  ensure(charges.length < MAX_SERVICE_CHARGES, serviceHistoryFull(h.name));
  ensure(!charges.some((c: Row) => c.id === charge.id), "الخدمة مسجلة سابقًا");
  charges.push(charge);
  h.serviceCharges = charges;
  h.updatedAt = now;
  if (h.accountVersion) refreshAccountBalance(s, h, today, now);
}
const chargeDay = (s: State, day: string, today: string) =>
  settledMonth(s, day.slice(0, 7)) ? today : day;

function visitorAccount(s: State, id: string) {
  return (s.visitorAccounts || []).find((x) => x.id === id);
}
function changeSlot(s: State, b: Row, delta: 1 | -1, now: string) {
  const id = slotDocId(b.serviceId, b.date);
  let doc = s.bookingSlots.find((x) => x.id === id);
  if (!doc) {
    // إسطبلي: إنقاص عداد يوم غير محمّل لا يمنع رفض أو إلغاء طلب قديم (العداد لا ينزل تحت الصفر أصلاً).
    if (delta < 0) return;
    doc = { id, serviceId: b.serviceId, date: b.date, counts: {} };
    s.bookingSlots.push(doc);
  }
  const next = Math.max(0, Number(doc.counts?.[b.time] || 0) + delta);
  doc.counts = { ...(doc.counts || {}), [b.time]: next };
  doc.updatedAt = now;
}
/** صفة الحجوزات بعد العدد: «3 حجوزات قائمة»، «11 حجزًا قائمًا»، «100 حجز قائم». */
const standing = (n: number) => (n % 100 < 3 ? "قائم" : n % 100 <= 10 ? "قائمة" : "قائمًا");
function setStatus(b: Row, status: string, a: Actor, now: string, extra: Record<string, any> = {}) {
  Object.assign(b, extra, { status, updatedAt: now });
  b.history = [...(b.history || []), { status, at: now, by: a.uid, byName: a.displayName }];
}
/** Visitor charges (sessions and fees) go to the visitor account, separate from horses. */
function chargeVisitor(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, today: string, now: string) {
  if (!(value > 0)) return;
  const account = visitorAccount(s, b.visitorId);
  ensure(account, "حساب الزائر غير موجود");
  const name = kind === "session" ? b.serviceName
    : kind === "no_show" ? `رسوم عدم حضور: ${b.serviceName}` : `رسوم إلغاء متأخر: ${b.serviceName}`;
  const id = lineId(`${kind}_${b.id}`, account.charges, b, kind);
  ensure(!(account.charges || []).some((c: Row) => c.id === id), "الرسوم مسجلة سابقًا");
  account.charges = [...(account.charges || []), {
    // إسطبلي (مراجعة المحاسب، D-110 «في شهر الموعد عشان لو ما جا»): ورسوم عدم الحضور مثلها، كرسوم مالك الخيل. كانت بيوم تسجيلها.
    // إسطبلي (D-110، مراجعة الدفعة): الجلسة إيراد شهر موعدها، إلا لو انقفل الشهر قبل تسجيل الحضور (D-011): تنحسب في الشهر المفتوح، مثل رسوم مالك الخيل.
    id, bookingId: b.id, kind, name, amount: value,
    // وموعد قبل بداية الحسابات سُجّل بعدها: من أول يوم فيها، أو من اليوم إن أُقفل شهره. كان يبقى على الزائر مبلغ لا يدخل إيراد أي شهر.
    date: chargeDay(s, [kind === "late_cancel" ? today : b.date, accountingStart(s)].sort().pop()!, today),
    bookingDate: b.date, bookingTime: b.time, createdAt: now,
  }];
  account.updatedAt = now;
}
function chargeOwner(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, a: Actor, today: string, now: string) {
  if (!(value > 0)) return;
  const h = find(s, "horses", b.horseId);
  const day = chargeDay(s, kind === "late_cancel" ? today : b.date, today);
  const name = kind === "session" ? b.serviceName
    : kind === "no_show" ? `رسوم عدم حضور: ${b.serviceName}` : `رسوم إلغاء متأخر: ${b.serviceName}`;
  chargeHorse(s, h, {
    id: lineId(`booking_${kind}_${b.id}`, h.serviceCharges, b, kind), source: "booking", bookingId: b.id, serviceId: b.serviceId,
    name, unit: "session", quantity: 1, unitPrice: value, amount: value, date: day,
    createdAt: now, createdBy: a.uid, createdByName: a.displayName,
  }, today, now);
}
/** إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): طلب حجز مالك تغيّر مالك خيله بعده: لا يُؤكَّد (الخادم في booking.review، والواجهة تخفي «تأكيد»). */
export const BOOKING_OWNER_CHANGED = "تغيّر مالك الخيل بعد طلب هذا الحجز، فلا يمكن تأكيده. ارفض الطلب، ويطلب المالك الحالي حجزًا جديدًا.";
// إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): وخيل غير موجود في الحالة يُعدّ تغيّرًا. في حالة مالك الخيل لا تظهر إلا خيوله، فخيل نُقل إلى
// غيره يغيب عنها، فتخفي الواجهة «إلغاء» و«تغيير الموعد» للمالك السابق بالدالة نفسها التي يرفض بها الخادم.
// إسطبلي (T-091، متابعة النقل): حجز بقي باسم المالك القديم باختيار «يبقى على المالك القديم» (keptWithOwner يكتبه الخادم عند النقل)
// ليس «تغيّر مالكه»: صاحبه يلغيه ويغيّر موعده كما كان، ورسومه على كشفه هو.
export const bookingOwnerChanged = (s: State, b: Row) => {
  if (b.who !== "owner" || b.keptWithOwner === true) return false;
  const h = (s.horses || []).find((x) => x.id === b.horseId);
  return !h || String(h.ownerId || "") !== String(b.ownerId || "");
};
/** إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): «حجز المالك: استغنينا بقرارك. ينسّق زيارته بواتساب، وحجوزاته القديمة
 *  تبقى ظاهرة». مالك الخيل ووكيله لا ينشئان حجزًا؛ الزائر كما هو، والإدارة تحجز لخيل المالك. حجوزاتهما السابقة تبقى بإلغائها كما هو. */
export const OWNER_BOOKING_VIA_WHATSAPP = "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب.";
/** إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): حجز مالك لخيل لم يعد له: لا يلغيه ولا يغيّر موعده بنفسه (الإدارة كما هي). */
export const BOOKING_HORSE_NOT_YOURS = "لم يعد هذا الخيل مسجّلًا باسمك، فلا يمكنك إلغاء هذا الحجز أو تغيير موعده. تواصل مع الإسطبل.";
/** إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، Cx٨-٤): شروط الخيل لحجز مالك، دالة واحدة للإنشاء والتأكيد والواجهة. */
export function bookingHorseProblem(h: Row, price: number) {
  if (h.status === "archived") return "الخيل خارج الإسطبل";
  if (price > 0 && isPrivateHorse(h)) return "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه";
  return "";
}
/** سبب منع تأكيد طلب حجز، أو "": طلب مالك سابق، أو خيل لا يُحجز له (الإصلاحان العاشر والحادي عشر). الخادم والواجهة. */
export function bookingConfirmProblem(s: State, b: Row) {
  if (b.who !== "owner") return "";
  if (bookingOwnerChanged(s, b)) return BOOKING_OWNER_CHANGED;
  return bookingHorseProblem((s.horses || []).find((x) => x.id === b.horseId)!, Number(b.price || 0));
}
/** إسطبلي (الجولة ٣٢، N-08، الصف 4): إخراج الخيل يلغي حجوزاته المؤكدة بعد تاريخ الخروج بلا رسوم، ويُبلَّغ صاحب كل حجز
 *  (horseLeft في نص الإشعار). الحجوزات التي حضرها والمنتهية كما هي، والطلبات المعلّقة لا تُؤكَّد بعد الخروج (bookingHorseProblem). */
// إسطبلي (الجولة ٣٣، حكم المدير للجولة الأخيرة، ومراجعة ٥ و٦): «يُلغى بلا رسوم كل حجز مؤكد تاريخه في يوم الخروج أو بعده ولم يُسجَّل حضوره»؛
// كان بعد يوم الخروج وحده، فيبقى حجز يوم الخروج مؤكدًا ويمكن تسجيل «لم يحضر» برسومه. والطلب المعلّق في يوم الخروج أو بعده يُلغى كذلك بلا رسوم
// ويُبلَّغ صاحبه بالإشعار نفسه (حكم قائد الجولة ٣٣)؛ كان يبقى معلّقًا حتى ترفضه الإدارة. ما سُجّل حضوره (حضر / لم يحضر) وما قبل يوم الخروج كما هو.
export function cancelBookingsAfterExit(s: State, h: Row, exit: string, a: Actor, now: string) {
  for (const b of s.bookings || []) {
    if (b.horseId !== h.id || b.who !== "owner" || !EXIT_CANCELS_BOOKING.includes(b.status) || !(String(b.date) >= exit)) continue;
    setStatus(b, "cancelled", a, now, { cancelledByStaff: true, horseLeft: true });
    changeSlot(s, b, -1, now);
  }
}
/** إسطبلي (T-091، متابعة النقل): عند نقل ملكية الخيل تُلغى طلبات الحجز المعلّقة باسم المالك القديم بلا رسوم ويُبلَّغ بها
 *  (ownerTransferred في نص الإشعار)؛ كانت تبقى معلّقة لا تُؤكَّد ولا يراها أحد المالكين حتى ترفضها الإدارة. */
export function cancelPendingOnTransfer(s: State, horseId: string, oldOwnerId: string, a: Actor, now: string) {
  for (const b of s.bookings || []) {
    if (b.horseId !== horseId || b.who !== "owner" || b.status !== "pending" || String(b.ownerId ?? "") !== oldOwnerId) continue;
    setStatus(b, "cancelled", a, now, { cancelledByStaff: true, ownerTransferred: true });
    changeSlot(s, b, -1, now);
  }
}
/** إسطبلي (الجولة ٣٢، N-08): خيل خرج من الإسطبل لا يُغيَّر موعد حجزه ولا يُسجَّل عليه «لم يحضر» لموعد بعد خروجه. */
export const HORSE_LEFT_BOOKING = "خرج الخيل من الإسطبل؛ لا يمكن تغيير موعد هذا الحجز أو تسجيل حضوره.";
const horseLeftBefore = (s: State, b: Row) => {
  if (b.who !== "owner") return false;
  const h = (s.horses || []).find((x) => x.id === b.horseId), day = String(b.date);
  // خرج ثم عاد: موعد في غيابه (ومنه يوم خروجه) ليس في إقامته.
  if (h && !stayDates(h, day.slice(0, 7)).has(day) && ((h.stayPeriods || []) as Row[]).some((p) => p.exitDate && day >= String(p.exitDate).slice(0, 10))) return true;
  // إسطبلي (الجولة ٣٣، حكم يوم الخروج): ويوم الخروج نفسه (كان بعده وحده)، لحجز بقي مؤكدًا من بيانات قبل الحكم.
  return !!h && h.status === "archived" && (!h.exitDate || String(b.date) >= String(h.exitDate).slice(0, 10));
};
/** إسطبلي (الجولة ٣٢، C-01، الصف 189): رسائل «إلغاء رسوم عدم الحضور». */
export const FEE_WAIVE_STAFF = "إلغاء رسوم عدم الحضور لإدارة الإسطبل والموظف فقط";
export const FEE_WAIVE_NONE = "لا رسوم عدم حضور على هذا الحجز";
export const FEE_WAIVE_DONE = "أُلغيت رسوم عدم الحضور سابقًا";
export const FEE_WAIVE_PAID = "على رسوم عدم الحضور هذه دفعة مسجلة، فلا يمكن إلغاؤها";
/** بند حجز قائم (غير ملغى) في كشف الخيل أو حساب الزائر. بعد إلغاء حضور وتسجيله من جديد يكون للحجز بندان: الملغى والقائم. */
const bookingLines = (rows: Row[] | undefined, b: Row, kind: "session" | "no_show") => (rows || []).filter((x) =>
  x.id === `booking_${kind}_${b.id}` || x.id === `${kind}_${b.id}` || (x.bookingId === b.id && String(x.id).startsWith(`${x.source === "booking" ? "booking_" : ""}${kind}_`)));
const standingLine = (rows: Row[] | undefined, b: Row, kind: "session" | "no_show") => bookingLines(rows, b, kind).find((x) => !x.cancelled && !x.void);
/** معرّف بند الحجز: ثابت أول مرة، وبرقم بعد إلغاء حضور سابق للحجز نفسه (المعرّف الملغى يبقى أثره). */
const lineId = (base: string, rows: Row[] | undefined, b: Row, kind: "session" | "no_show" | "late_cancel") => {
  const before = kind === "late_cancel" ? 0 : bookingLines(rows, b, kind).length;
  return before && !standingLine(rows, b, kind as "session" | "no_show") ? `${base}_${before + 1}` : base;
};
/** إسطبلي (D-139، P-085): «إلغاء الحضور» المسجّل بالغلط: رسائله، وسبب منعه أو "". الخادم والواجهة. */
export const BOOKING_LINE_CANCEL = "مبلغ حجز؛ يُلغى من بطاقة الحجز في «الخدمات والحجوزات»";
export const ATTENDANCE_CHANGED = "تغيّر هذا الحجز بعد فتحه؛ راجع حالته ثم أعد المحاولة";
export const ATTENDANCE_NONE = "لا حضور مسجّلًا على هذا الحجز";
export const ATTENDANCE_PAID = "على مبلغ هذا الحجز دفعة مسجلة، فلا يمكن إلغاء الحضور قبل إلغاء الدفعة";
export function attendanceUndoProblem(s: State, b: Row, today: string): string {
  if (b.status !== "attended") return ATTENDANCE_NONE;
  if (!(Number(b.price || 0) > 0)) return "";
  if (b.who === "owner") {
    const h = (s.horses || []).find((x) => x.id === b.horseId), line = standingLine(h?.serviceCharges, b, "session");
    if (!h || !line) return ATTENDANCE_NONE;
    return paidItems(s, h, today).has(`service_charge_${line.id}`) ? ATTENDANCE_PAID : "";
  }
  const line = standingLine(visitorBalance(visitorAccount(s, b.visitorId)).lines, b, "session");
  if (!line) return ATTENDANCE_NONE;
  return Number(line.paid || 0) > 0 ? ATTENDANCE_PAID : "";
}
/**
 * إسطبلي (الجولة ٣٢، C-01): سبب منع إلغاء رسوم عدم الحضور لحجز، أو "" إن أمكن. الخادم والواجهة (يظهر «إلغاء الرسوم» حين تكون "").
 * يمكن ما دامت الرسوم غير مسددة بأي جزء: للزائر من سطرها في حساب الزيارات، ولمالك الخيل من بندها في كشف الحساب.
 */
export function noShowFeeWaiveProblem(s: State, b: Row, today: string): string {
  if (b.status !== "no_show" || !(Number(b.fee || 0) > 0)) return FEE_WAIVE_NONE;
  if (b.feeWaiver) return FEE_WAIVE_DONE;
  if (b.who === "owner") {
    const h = (s.horses || []).find((x) => x.id === b.horseId);
    const fee = standingLine(h?.serviceCharges, b, "no_show");
    if (!h || !fee || fee.cancelled) return FEE_WAIVE_NONE;
    // إسطبلي (D-021): رسوم حجز بقي باسم مالك سابق («يبقى») على كشفه هو؛ كان يُقرأ كشف الحالي وحده فتُلغى وهي مسددة.
    return paidItems(s, h, today).has(`service_charge_${fee.id}`) ? FEE_WAIVE_PAID : "";
  }
  const line = standingLine(visitorBalance(visitorAccount(s, b.visitorId)).lines, b, "no_show");
  if (!line) return FEE_WAIVE_NONE;
  return Number(line.paid || 0) > 0 ? FEE_WAIVE_PAID : "";
}
function charge(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, a: Actor, today: string, now: string) {
  b.charged = money(Number(b.charged || 0) + value);
  if (b.who === "owner") chargeOwner(s, b, kind, value, a, today, now);
  else chargeVisitor(s, b, kind, value, today, now);
}

function validateBookingService(d: Record<string, any>) {
  const duration = Number(d.duration);
  ensure((SESSION_DURATIONS as readonly number[]).includes(duration), "اختر مدة الجلسة");
  const breakMinutes = integer(d.breakMinutes ?? 0, "الاستراحة بين الجلسات", 0, 120);
  ensure(Array.isArray(d.days) && d.days.length > 0, "اختر أيام العمل");
  const days = [...new Set(d.days.map((x: unknown) => integer(x, "يوم العمل", 0, 6)))].sort() as number[];
  ensure(validTime(d.from) && validTime(d.to) && d.from < d.to, "حدد ساعات العمل: من الساعة وإلى الساعة");
  const slots = generateSlots({ from: d.from, to: d.to, duration, breakMinutes });
  ensure(slots.length > 0, "ساعات العمل أقصر من مدة الجلسة");
  const capacity = integer(d.capacity, "عدد الأشخاص في الموعد", 1, 200);
  const visitorPrice = amount(d.visitorPrice, "سعر الزائر");
  const ownerFree = d.ownerFree === true;
  const ownerPrice = ownerFree ? 0 : amount(d.ownerPrice, "سعر مالك الخيل");
  const p = d.policy || {};
  const freeHours = integer(p.freeHours, "مهلة الإلغاء المجاني", 0, 168);
  ensure(["none", "percent", "full"].includes(p.noShow), "حدد رسوم عدم الحضور أو الإلغاء المتأخر");
  const percent = p.noShow === "percent" ? integer(p.percent, "النسبة", 1, 100) : 0;
  // إسطبلي (D-020): رسمين = رسم مستقل للإلغاء المتأخر (`late`)، و`noShow` لعدم الحضور.
  let late: { noShow: string; percent: number } | undefined;
  if (p.late) {
    ensure(["none", "percent", "full"].includes(p.late.noShow), "حدد رسوم الإلغاء المتأخر");
    late = { noShow: p.late.noShow, percent: p.late.noShow === "percent" ? integer(p.late.percent, "النسبة", 1, 100) : 0 };
  }
  return {
    duration, breakMinutes, days, from: d.from, to: d.to, capacity, visitorPrice, ownerFree, ownerPrice,
    policy: { freeHours, noShow: p.noShow, percent, ...(late ? { late } : {}) },
  };
}
/** كل مالك على كشفه الآن مبلغ من بند (`expense_…` أو `service_charge_…`)، ومبلغه: الحالي أولًا، ثم السابقون. */
export const itemShares = (s: State, h: Row, item: string, today: string) => ownerViews(s, h).map((x) => ({ id: String(x.id), name: x.name,
  amount: horseAccount(s, h, today, statementHorizon(s, h, today), x.key).items.filter((i) => wholeItemId(i.id) === item).reduce((n, i) => n + cents(i.amount), 0) / 100 })).filter((x) => x.amount > 0);
const lineShares = (s: State, h: Row, chargeId: string, today: string) => itemShares(s, h, `service_charge_${chargeId}`, today);
const lineHolders = (s: State, h: Row, chargeId: string, today: string) => lineShares(s, h, chargeId, today).map((x) => x.id);
/** إسطبلي (T-153): أصحاب مبلغ الحجز القائم (جلسة، أو رسوم عدم حضور) إن صار كله أو بعضه على غير صاحب الحجز بنقل الملكية، وإلا []. دالة واحدة للخادم ونص التأكيد. */
export function movedBookingShares(s: State, b: Row, today: string) {
  const h = b.who === "owner" ? (s.horses || []).find((x) => x.id === b.horseId) : undefined, line = standingLine(h?.serviceCharges, b, b.status === "attended" ? "session" : "no_show");
  const shares = h && line ? lineShares(s, h, line.id, today) : [];
  return shares.some((x) => x.id !== String(b.ownerId ?? "")) ? shares : [];
}
/** إسطبلي (T-157): من تقع عليهم رسوم حجز لم يُسجَّل حضوره بعد، إن كان غير صاحبه (نُقل الخيل قبل تسجيله)، وإلا []. بقاعدة التسجيل نفسها على نسخة، لنص التأكيد. */
export function attendanceHolders(s: State, b: Row, attended: boolean, today: string, now: string) {
  const value = Number((attended ? b.price : bookingFee(b)) || 0), h = b.who === "owner" ? (s.horses || []).find((x) => x.id === b.horseId) : undefined;
  if (!h || !(value > 0) || !ownershipKnown(s, h) || isPrivateHorse(h)) return [];
  const copy = structuredClone(h), next = { ...s, horses: s.horses.map((x) => x.id === h.id ? copy : x) } as State, kind = attended ? "session" : "no_show";
  if (standingLine(copy.serviceCharges, b, kind)) return [];
  // ما يرفضه الخادم (سجل خدمات مكتمل) يقوله عند الضغط؛ نص التأكيد لا يوقف الشاشة.
  try { chargeOwner(next, b, kind, value, { uid: "", role: "admin", displayName: "" }, today, now); } catch { return []; }
  const shares = lineShares(next, copy, String(standingLine(copy.serviceCharges, b, kind)?.id), today);
  return shares.some((x) => x.id !== String(b.ownerId ?? "")) ? shares : [];
}
/** إسطبلي (T-157): `moneyMoved` على كل حجز للخيل عليه رسوم صارت كلها أو بعضها على غير صاحبه. بلا اسم: يقرؤه صاحب الحجز. */
export function markMovedMoney(s: State, h: Row, today: string) {
  for (const b of s.bookings || []) {
    if (b.horseId !== h.id || b.who !== "owner") continue;
    const line = ((h.serviceCharges || []) as Row[]).find((x) => x.bookingId === b.id && !x.cancelled), moved = !!line && lineShares(s, h, String(line.id), today).some((x) => x.id !== String(b.ownerId ?? ""));
    if (moved) b.moneyMoved = true; else delete b.moneyMoved;
  }
}
/** إسطبلي (T-153): ما رآه الموظف قبل تأكيد الإلغاء: نسخة الحجز، ومعها أصحاب مبلغه إن انتقل. نقل الخيل لا يغيّر وثيقة الحجز الفائت، فكان طلب فُتح قبله يحذف المبلغ من المالك الجديد. */
export const bookingChargeVersion = (s: State, b: Row, today: string) =>
  [String(b.updatedAt || ""), ...movedBookingShares(s, b, today).map((x) => `${x.id}:${cents(x.amount)}`)].join("|");
/** إسطبلي (T-153): لمن يُكتب سطر «سجل العمليات» لتأكيد خدمة أو إلغائها: صاحب مبلغها قبل الأمر وبعده. `divided`: المبلغ على أكثر من مالك، فالسطر للحالي إن كان
 *  منهم (بلا مبلغ)، وإلا فللإدارة والموظف وحدهم. وبلا مبلغ: لمن كان الخيل باسمه وقتها. */
export function chargeHolder(before: State, after: State, horseId: string, chargeId: string, today: string): { ownerId?: string; divided?: boolean } {
  const h = find(after, "horses", horseId), current = String(h.ownerId ?? ""), periods = standingPeriods(after, h);
  const charge = ((h.serviceCharges || []) as Row[]).find((x) => x.id === chargeId);
  if (!charge || (!periods.length && !ownershipKnown(after, h))) return { ownerId: current };
  const was = (before.horses || []).find((x) => x.id === horseId);
  const holders = [...new Set([...(was ? lineHolders(before, was, chargeId, today) : []), ...lineHolders(after, h, chargeId, today)])];
  if (holders.length > 1) return { ownerId: holders.includes(current) ? current : undefined, divided: true };
  if (holders.length) return { ownerId: holders[0] };
  const kept = periods.filter((p) => (p.bookingIds || []).includes(chargeBookingId(charge) || chargeId)).at(-1);
  if (kept) return { ownerId: String(kept.ownerId) };
  // موعد يُحتسب بالمرة ولم يُحفظ لأحد انتقل مع الخيل («ينتقل»). وجلسة خدمة شهرية ليومها، وما سُجّل بيد لوقت تسجيله.
  if (charge.source === "scheduled") return { ownerId: charge.billing === "per_use" ? current : String(ownershipOn(after, h, String(charge.scheduledFor || charge.date))?.ownerId ?? current) };
  return { ownerId: holderAt(after, h, charge.createdAt) ?? undefined };
}
/** بند حجز المالك الذي سجّله الأمر على الخيل أو ألغاه، أو undefined (حجز زائر، أو بلا مبلغ). */
export function changedBookingCharge(before: State, after: State, bookingId: string) {
  const b = find(after, "bookings", bookingId), of = (s: State) => (((s.horses || []).find((x) => x.id === b.horseId)?.serviceCharges || []) as Row[]).filter((x) => x.bookingId === bookingId);
  const was = new Map(of(before).map((x) => [x.id, !!x.cancelled])), line = b.who === "owner" ? of(after).find((x) => was.get(x.id) !== !!x.cancelled) : undefined;
  return line && { horseId: String(b.horseId), chargeId: String(line.id) };
}
/** يلغي بند حجز غير مسدد (جلسة أو رسوم عدم حضور). شهره مقفل: تقريره كما حُفظ، والعكس في الشهر المفتوح الحالي (reversalDate). */
function voidBookingLine(s: State, b: Row, kind: "session" | "no_show", reason: string, a: Actor, today: string, now: string) {
  const mark = kind === "no_show" ? { feeWaived: true } : { attendanceUndone: true };
  const reversal = (line: Row) => {
    if (!settledMonth(s, String(line.date).slice(0, 7))) return {};
    assertOpenPeriod(s, today);
    return { reversalDate: today };
  };
  if (b.who === "owner") {
    const h = find(s, "horses", b.horseId), line = standingLine(h.serviceCharges, b, kind);
    if (!line) return;
    const patch = { cancelled: true, cancelledAt: now, cancelledBy: a.uid, cancelledByName: a.displayName, cancelReason: reason, ...mark, ...reversal(line) };
    h.serviceCharges = (h.serviceCharges as Row[]).map((x) => (x.id === line.id ? { ...x, ...patch } : x));
    h.updatedAt = now;
    if (h.accountVersion) refreshAccountBalance(s, h, today, now);
    return;
  }
  const acc = find(s, "visitorAccounts", b.visitorId), line = standingLine(acc.charges, b, kind);
  if (!line) return;
  const patch = { void: true, voidReason: reason, voidedAt: now, voidedBy: a.uid, ...mark, ...reversal(line) };
  acc.charges = (acc.charges as Row[]).map((x) => (x.id === line.id ? { ...x, ...patch } : x));
  acc.updatedAt = now;
}

/** الخدمة واليوم والوقت يقبلون حجزًا؟ شرط الإنشاء وتغيير الموعد معًا (T-132 ب). يعيد اليوم. */
function ensureSlot(svc: Row, d: Record<string, any>, today: string, now: string) {
  ensure(svc.kind === "booking" && svc.active !== false, "الخدمة غير متاحة للحجز");
  const day = date(d.date);
  ensure(day >= today && day <= addDays(today, BOOKING_WINDOW_DAYS - 1), `اختر يومًا خلال ${BOOKING_WINDOW_DAYS} يومًا`);
  ensure(svc.days.includes(weekday(day)), "لا يوجد عمل في هذا اليوم");
  ensure(generateSlots(svc as any).includes(d.time), "الموعد غير متاح");
  ensure(slotStart(day, d.time) > Date.parse(now), "انتهى وقت هذا الموعد");
  return day;
}
/** إسطبلي (D-142): عدد المرات كما اختاره مالك الخيل لخدمة بسعر للمرة. نسخة قديمة من التطبيق لا ترسله: كل مواعيد الجدول. */
function askedTimes(svc: Row, value: unknown) {
  const times = svc.billing === "per_use" ? readTimes(value) : undefined;
  ensure(!times || times <= maxTimes(readSchedule(svc.schedule)), "عدد المرات أكثر من مواعيد الخدمة في الشهر");
  return times;
}
/** أيام الخدمة التي رآها مالك الخيل في طلبه، وما بقي منها في الدليل. */
const requestedDays = (r: Row): number[] => r.requestedDays || r.schedule?.days || [];
export const allowedDays = (r: Row, svc?: Row) => requestedDays(r).filter((d) => svc?.schedule?.days?.includes(d));
/** Returns the owner (or visitor) the activity belongs to. */
export function applyServiceCommand(s: State, a: Actor, c: Command, now: string, today: string): string | undefined {
  const d = c.data ?? {};
  const id = c.id || c.requestId;
  if (!bookerActions.has(c.action)) ensure(staff(a), "هذه العملية متاحة للإدارة والموظف فقط");
  switch (c.action) {
    case "service.add.request": {
      const h=s.horses.find(h=>h.id===id && (a.role==="owner" || a.role==="viewer") && h.ownerId===ownerKey(a));
      ensure(h,"الخيل غير موجود ضمن الخيل المسجلة");
      ensure(!isPrivateHorse(h) && h.status!=="archived","اختر خيل إيواء نشطًا");
      const svc=find(s,"services",d.serviceId);
      ensure(svc.kind==="horse" && svc.id!==BOARDING_SERVICE_ID && svc.active!==false,"اختر خدمة خيل نشطة");
      const price=amount(d.expectedPrice,"السعر");
      ensure(JSON.stringify(readSchedule(d.expectedSchedule))===JSON.stringify(readSchedule(svc.schedule)),"تغيّر جدول الخدمة. راجع المواعيد وأعد الطلب");
      ensure(price===Number(svc.price),"تغيّر سعر الخدمة. راجع السعر وأرسل الطلب مرة أخرى");
      ensure(!(h.services || []).some((e:Row)=>e.serviceId===svc.id && subscribedPrice(e,today.slice(0,7))!==null),"الخدمة مفعّلة لهذا الخيل");
      const open=s.registrationRequests.filter(r=>r.ownerId===h.ownerId && OPEN_REQUEST.includes(r.status));
      ensure(open.length<LAYER_LIMITS.openRequestsPerOwner,"اكتمل عدد الطلبات المفتوحة");
      ensure(!open.some(r=>r.horseId===h.id && r.serviceId===svc.id),"يوجد طلب مفتوح لهذه الخدمة");
      const times=askedTimes(svc,d.times);
      s.registrationRequests.push({id:c.requestId,requestType:"service_add",horseId:h.id,horseName:h.name,ownerId:h.ownerId,ownerName:h.ownerName || a.displayName,
        applicantId:a.uid,serviceId:svc.id,serviceName:svc.name,billing:svc.billing,unit:svc.unit||"",requestedPrice:price,
        ...(svc.schedule?{schedule:readSchedule(svc.schedule)}:{}),...(times?{times}:{}),frequency:text(d.frequency,100),notes:text(d.notes,200),status:"pending",createdAt:now,updatedAt:now});
      return h.ownerId;
    }
    case "service.add.review":
    case "service.add.respond": {
      const r=find(s,"registrationRequests",id);
      ensure(r.requestType==="service_add","طلب إضافة الخدمة غير موجود");
      const review=c.action==="service.add.review";
      ensure(review?staff(a):(a.role==="owner" || a.role==="viewer") && r.ownerId===ownerKey(a),"هذا الإجراء غير متاح لحسابك");
      ensure(r.status===(review?"pending":"awaiting_owner_approval"),"تغيرت حالة الطلب. راجع آخر تحديث");
      ensure(["reject",review?"offer":"accept",...(review?["approve"]:[])].includes(d.decision),"اختر إجراءً للطلب");
      if(d.decision==="reject"){
        // إسطبلي (D-127): رفض المالك للعرض غير رفض الإسطبل للطلب: صيغته مختلفة، ولا يصله إشعار «رُفض طلبك» بقراره هو.
        Object.assign(r,{status:"rejected",updatedAt:now,decisionBy:a.uid,...(review?{}:{declinedByOwner:true})});return r.ownerId;
      }
      const h=find(s,"horses",r.horseId),svc=find(s,"services",r.serviceId);
      ensure(h.ownerId===r.ownerId && !isPrivateHorse(h) && h.status!=="archived","تعذر التفعيل بعد تغير بيانات الخيل");
      // إسطبلي (D-142): أيام الطلب التي رآها مالك الخيل وما زالت من أيام الخدمة. والعرض الذي تغيّرت خدمته بعد إرساله يعود إلى الإسطبل، ولا يُفعَّل بشروط قديمة.
      const changed=changedService(s,[{...r,name:r.serviceName}]);
      if(!review && changed){
        Object.assign(r,{status:"pending",returned:{name:changed.name,change:changed.change},updatedAt:now});
        delete r.offeredPrice;delete r.offeredStartDate;return r.ownerId;
      }
      ensure(svc.active!==false && svc.kind==="horse" && svc.billing===r.billing && (svc.unit||"")===r.unit,"تغيرت الخدمة. أرسل طلبًا جديدًا");
      const price=amount(review?d.price:r.offeredPrice,"سعر الخدمة");
      const month=today.slice(0,7),monthly=svc.billing==="monthly";
      const list=((h.services||[]) as Row[]).map(e=>({...e}));
      const entry=list.find(e=>e.serviceId===svc.id);
      ensure(!entry || subscribedPrice(entry,month)===null,"الخدمة مفعّلة لهذا الخيل");
      // إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): «تحسب متى ما تقدم الخدمه». من يوافق يحدد تاريخ بدء الخدمة الشهرية (الافتراضي اليوم)، والحساب منه.
      // والعرض المعدّل لا يبدأ قبل موافقة المالك عليه: تاريخ عرض مضى يصير يوم موافقته.
      const offered=String(r.offeredStartDate||"");
      const start=!monthly?"":review?String(d.startDate??today):offered>today?offered:today;
      if(monthly) assertServiceStart(s,h,entry,start,today);
      // إسطبلي (D-142، P-017): من يوافق أو يرسل العرض يحدد أيام هذا الخيل، والعدد كما طلبه مالك الخيل. وعرض ينتظر موافقته يحمل أيامه.
      if(review && r.schedule && !monthly){
        const open=allowedDays(r,svc);
        ensure(open.length && (d.days!==undefined || r.schedule.days.every((x:number)=>open.includes(x))),changedServiceText({serviceId:svc.id,name:svc.name,change:"days"}));
        r.requestedDays=requestedDays(r);
        r.schedule=horseSchedule(r.schedule,d.days,r.times,open);
      }
      if(review)delete r.returned;
      if(d.decision==="offer"){
        Object.assign(r,{status:"awaiting_owner_approval",offeredPrice:price,...(monthly?{offeredStartDate:start}:{}),reviewedBy:a.uid,updatedAt:now});return r.ownerId;
      }
      ensure(price===(review?r.requestedPrice:d.expectedPrice),"راجع السعر واطلب موافقة المالك على العرض المعدل");
      const started=(history:Row[])=>monthly?startedHistory(history,price,start,today):[...history.filter((p:Row)=>p.month!==month),{month,price} as unknown as Row];
      if(entry) entry.history=started(entry.history||[]);
      else list.push({serviceId:svc.id,name:svc.name,billing:svc.billing,unit:svc.unit||"",history:started([])} as unknown as Row);
      const accepted=list.find(e=>e.serviceId===svc.id)!;
      subscribeSchedule(accepted,r.schedule,now,start);
      if(!monthly)agreeTimes(h,accepted,month,r.times);
      h.services=list;h.updatedAt=now;
      if(h.accountVersion) refreshAccountBalance(s,h,today,now);
      Object.assign(r,{status:"approved",agreedPrice:price,...(monthly?{startDate:start}:{}),decisionBy:a.uid,updatedAt:now});
      return r.ownerId;
    }
    case "service.save": {
      // إسطبلي (D-128، P-021): مالك الإسطبل ونائبه والموظف (الفحص في أول الدالة). السعر الجديد لا يغيّر سعر خيل مسجّلًا.
      const old = s.services.find((x) => x.id === id);
      const boarding = id === BOARDING_SERVICE_ID;
      const kind = boarding ? "horse" : old?.kind || d.kind;
      ensure(["horse", "booking"].includes(kind), "حدد نوع الخدمة");
      ensure(!old || !d.kind || d.kind === old.kind, "لا يمكن تغيير نوع الخدمة بعد إضافتها");
      // إسطبلي: اسم خدمة الحجز يُنسخ إلى الصفحة العامة؛ بلا رموز مخفية وبطول محدد.
      const name = boarding ? "الإيواء" : safeName(d.name, "", LAYER_LIMITS.serviceNameMax);
      ensure(name, "أكمل اسم الخدمة");
      ensure(!s.services.some((x) => x.id !== id && sameName(x.name, name)), "توجد خدمة بنفس الاسم");
      const base: Row = {
        ...old, id, kind, name,
        description: boarding && d.description === undefined ? old?.description || "" : text(d.description, 300),
        active: boarding ? true : d.active !== false,
        createdAt: old?.createdAt ?? now, createdBy: old?.createdBy ?? a.uid, updatedAt: now,
      };
      if (kind === "horse") {
        const billing = boarding ? "monthly" : old?.billing || d.billing;
        ensure(["monthly", "per_use"].includes(billing), "حدد احتساب الخدمة: شهرية ثابتة أو حسب عدد المرات");
        ensure(!old || !d.billing || d.billing === old.billing, "لا يمكن تغيير احتساب الخدمة بعد إضافة الخدمة؛ أضف خدمة جديدة");
        const unit = billing === "per_use" ? d.unit || "session" : "";
        ensure(billing !== "per_use" || Object.hasOwn(SERVICE_UNITS, unit), "حدد الوحدة");
        const price = boarding && old && d.price === undefined ? Number(old.price) : amount(d.price, "السعر");
        // إسطبلي (D-142): سعر «إيواء وتشبيه» لحاله. فارغ: سعر الإيواء نفسه. نسخة قديمة لا ترسله: يبقى المحفوظ.
        const breedingPrice = !boarding ? null : d.breedingPrice === undefined ? old?.breedingPrice ?? null
          : d.breedingPrice === "" || d.breedingPrice === null ? null : amount(d.breedingPrice, "سعر الإيواء والتشبيه");
        const priceHistory = [...(old?.priceHistory || [])];
        if (!old || Number(old.price) !== price || (old.breedingPrice ?? null) !== breedingPrice)
          priceHistory.push({ price, ...(breedingPrice === null ? {} : { breedingPrice }), at: now, by: a.uid });
        Object.assign(base, {
          ...(boarding?{}:{schedule:d.schedule===undefined?old?.schedule||null:readSchedule(d.schedule)}),
          billing, unit, price, priceHistory: priceHistory.slice(-200),
          inRegistration: boarding ? true : d.inRegistration === true,
          ...(boarding ? { system: true, breedingPrice } : {}),
        });
      } else {
        Object.assign(base, validateBookingService(d));
        // إسطبلي (قرار أمجد 2026-11-27): إيقاف خدمة حجز يلغي حجوزاتها القائمة القادمة، ويظهر الإلغاء وسببه لأصحابها،
        // ويُعيد أماكنها. لا رسوم على إلغاء من الإسطبل. يشترط تأكيداً صريحاً من المدير حتى لا يُلغى شيء دون علمه.
        if (old && old.active !== false && base.active === false) {
          const open = upcomingServiceBookings(s.bookings, id, Date.parse(now));
          const n = open.length, count = n === 1 ? "حجزًا واحدًا قائمًا" : n === 2 ? "حجزين قائمين" : `${arabicCount(n, "booking")} ${standing(n)}`;
          ensure(!n || d.confirmCancelBookings === true, `إيقاف الخدمة يلغي ${count}؛ أكّد الإيقاف لإلغائها`);
          if (n || d.expectedBookingIds !== undefined) {
            const reviewed = Array.isArray(d.expectedBookingIds) ? new Set(d.expectedBookingIds) : undefined;
            ensure(reviewed && reviewed.size === n && open.every(b => reviewed.has(b.id)),
              "تغيّرت الحجوزات أو لم تُراجع؛ راجع الحجوزات القادمة وأكّد الإيقاف مرة أخرى");
          }
          for (const b of open) {
            setStatus(b, "cancelled", a, now, { cancelledByStaff: true, serviceStopped: true, cancelReason: "أوقف الإسطبل هذه الخدمة" });
            changeSlot(s, b, -1, now);
          }
        }
        // إسطبلي: تعديل الأيام أو الساعات أو المدة لا يُيتِّم حجوزات قائمة (كانت تختفي من جدول الإدارة،
        // أو يتداخل حجز قديم مع موعد جديد رغم اكتمال السعة).
        if (old) {
          const grid = new Set(generateSlots(base as any));
          const stranded = s.bookings
            .filter((b) => b.serviceId === id && OPEN_BOOKING.includes(b.status) && slotStart(b.date, b.time) > Date.parse(now)
              && (!base.days.includes(weekday(b.date)) || !grid.has(b.time) || Number(b.duration) !== Number(base.duration)))
            .sort((x, y) => `${x.date}${x.time}`.localeCompare(`${y.date}${y.time}`));
          // إسطبلي: العدد بصيغة المفرد والمثنى والجمع.
          const n = stranded.length, count = n === 1 ? "حجز قائم لا يناسب" : n === 2 ? "حجزان قائمان لا يناسبان" : `${arabicCount(n, "booking")} ${standing(n)} لا تناسب`;
          ensure(!n,
            `يوجد ${count} الجدول الجديد (أقربها ${stranded[0]?.date} ${stranded[0]?.time}). غيّر موعدها أو ألغها أولاً، أو أبقِ الأيام والساعات والمدة كما هي.`);
        }
      }
      // إسطبلي: ما يقرؤه الزائر (القواعد تسمح له بهذه الوثائق وحدها): خدمات الحجز المفعّلة، وخدمات الخيل المعروضة
      // في نموذج طلب الإيواء. الخدمات الموقوفة وخدمات الخيل الأخرى لا تصله.
      base.visitorVisible = base.active !== false && (kind === "booking" || base.inRegistration === true);
      if(kind==="horse" && old?.active!==false && base.active===false){
        for(const h of s.horses)for(const sub of h.services||[])if(sub.serviceId===id && sub.schedule && !sub.scheduleEndsAt)sub.scheduleEndsAt=now;
      }
      const n = s.services.findIndex((x) => x.id === id);
      if (n < 0) s.services.push(base);
      else s.services[n] = base;
      return undefined;
    }
    case "horse.services.save": {
      // إسطبلي (D-128، P-022): والموظف، بلا تغيير مبلغ حلّ موعده (STAFF_STATEMENT_ACTIONS في domain.ts).
      const h = find(s, "horses", id);
      ensure(h.status !== "archived", "استعد الخيل قبل تعديل خدماته");
      ensure(!missedSession(h, now), serviceHistoryFull(h.name));
      ensure(Array.isArray(d.services) && d.services.length <= 30, "قائمة الخدمات غير صحيحة");
      ensure(!d.services.length || !isPrivateHorse(h), "الخيل ملك الإسطبل ولا يُحتسب عليه سداد");
      const month = today.slice(0, 7);
      const wanted = new Map<string, number>(), starts = new Map<string, string>(), applied = new Set<string>(), plans = new Map<string, { days?: unknown; times?: unknown }>();
      for (const x of d.services) {
        const svc = find(s, "services", x.serviceId);
        ensure(svc.kind === "horse" && svc.id !== BOARDING_SERVICE_ID, "اختر خدمة من خدمات الخيل");
        ensure(!wanted.has(svc.id), "لا يمكن تكرار الخدمة");
        wanted.set(svc.id, amount(x.price, "سعر " + svc.name));
        // إسطبلي (D-124): تاريخ بدء الخدمة الشهرية المضافة (الافتراضي اليوم). خدمة قائمة لا يتغير تاريخها بتعديل سعرها.
        if (svc.billing === "monthly") starts.set(svc.id, String(x.startDate ?? today));
        // إسطبلي (العطل 41): اشتراك قائم بلا جدول لا يتغير وحده؛ من يعدّل خدمات الخيل يطلب تطبيق جدول الخدمة عليه، من أول موعد قادم.
        if (x.applySchedule === true) applied.add(svc.id);
        // إسطبلي (D-142): أيام هذا الخيل وعدد مراته، للمواعيد القادمة. بلا قيمة: لا يتغير ما عليه؛ و`times: null` كل مواعيد الجدول (لخدمة بلا عدد فقط).
        if (svc.billing === "per_use" && (x.days !== undefined || x.times !== undefined)) plans.set(svc.id, { days: x.days, times: x.times });
      }
      const entries = ((h.services || []) as Row[]).map((e) => ({ ...e, history: [...(e.history || [])] }) as Row);
      const setPrice = (e: Row, price: number | null) => {
        const current = subscriptionPrice(e, month), next = current === null ? upcomingService(e, month) : null;
        // خدمة لم تبدأ بعد: يتغير سعرها بتاريخ بدئها نفسه، أو تُلغى قبل أن تبدأ.
        if (next) {
          if (price === null) e.history = e.history.filter((x: Row) => x.month <= month);
          else if (Number(next.price) !== price) e.history = e.history.map((x: Row) => x === next ? { ...x, price } : x);
          return;
        }
        if (current === price) return;
        if (current === null && starts.has(e.serviceId)) {
          assertServiceStart(s, h, e, starts.get(e.serviceId)!, today);
          e.history = startedHistory(e.history, price!, starts.get(e.serviceId)!, today);
          return;
        }
        // تعديل السعر يبقي تاريخ البدء المسجل في الشهر نفسه. والإيقاف النهائي يبقي الأيام التي قُدّمت إلى أمس (T-123)، وما بعد الشهر لا يُحتسب.
        const same = e.history.find((x: Row) => x.month === month);
        const served = e.billing !== "monthly" ? [] : price === null ? servedUntil(e, month, today) : same?.served || [];
        const kept = price !== null && same?.startDate ? { startDate: same.startDate, startSetOn: same.startSetOn } : {};
        e.history = [...e.history.filter((x: Row) => x.month !== month), { month, price, ...kept, ...(served.length ? { served } : {}) }]
          .sort((x: Row, y: Row) => x.month.localeCompare(y.month));
      };
      for (const e of entries) {
        if(!wanted.has(e.serviceId) && e.schedule){delete e.schedule;delete e.nextServiceDay;delete e.scheduleEndsAt;}
        const active = subscribedPrice(e, month) !== null, svc = s.services.find((x) => x.id === e.serviceId);
        setPrice(e, wanted.has(e.serviceId) ? wanted.get(e.serviceId)! : null);
        // خدمة عادت بعد إيقافها تأخذ جدولها كالمضافة الآن.
        const taken = wanted.has(e.serviceId) && svc?.active !== false && (!active || (applied.has(e.serviceId) && missingSchedule(e, svc)));
        if (taken)
          subscribeSchedule(e, svc?.schedule, now, active ? "" : starts.get(e.serviceId));
        // إسطبلي (D-142): العدد الذي وافق عليه مالك الخيل يبقى مع الخدمة الموقوفة، فلا تعيدها البطاقة بلا حد (reduceTimes).
        const plan = plans.get(e.serviceId);
        if (!wanted.has(e.serviceId) || e.billing !== "per_use") continue;
        const times = plan || !active ? reduceTimes(h, e, month, plan?.times) : latestTimes(e);
        // من أيام الخدمة، أو يوم على الخيل من جدول أقدم (يبقى أو يُلغى، ولا يمنع الحفظ). وجدول يُطبَّق الآن يكفي العدد المحفوظ.
        if (e.schedule && (plan || taken)) e.schedule = horseSchedule(e.schedule, plan?.days, times, [...e.schedule.days, ...(svc?.schedule?.days || [])]);
      }
      for (const [serviceId, price] of wanted) {
        if (entries.some((e) => e.serviceId === serviceId)) continue;
        const svc = find(s, "services", serviceId);
        ensure(svc.active !== false, `الخدمة «${svc.name}» موقوفة`);
        const start = starts.get(serviceId);
        if (start !== undefined) assertServiceStart(s, h, undefined, start, today);
        const added = { serviceId, name: svc.name, billing: svc.billing, unit: svc.unit || "",
          history: start !== undefined ? startedHistory([], price, start, today) : [{ month, price }] } as unknown as Row;
        const plan = plans.get(serviceId), n = readTimes(plan?.times);
        subscribeSchedule(added, horseSchedule(svc.schedule, plan?.days, n), now, start);
        if (n) reduceTimes(h, added, month, n);
        entries.push(added);
      }
      h.services = entries.filter((e) => e.history.length);
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    // إسطبلي (الجولة ٣٠، م٧-١، approved-decisions.md:132): «إيقاف مؤقت» لخدمة شهرية على خيل، بالمدة والسبب واختيار الرسوم:
    // «تبقى الرسوم كاملة» أو «تُخصم أيام الإيقاف». لا يمس شهرًا سابقًا (مقفلًا أو محسوبًا)، ولا يخصم من شهر سُدّد من بنده شيء.
    case "horse.service.pause": {
      const h = find(s, "horses", id);
      ensure(h.status !== "archived", "استعد الخيل قبل تعديل خدماته");
      ensure(!missedSession(h, now), serviceHistoryFull(h.name));
      const entry = ((h.services || []) as Row[]).find((e) => e.serviceId === d.serviceId);
      const reason = required(d.reason, "سبب الإيقاف", 200);
      const valid = typeof d.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.from) && typeof d.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.to);
      const paidMonths = valid && d.to >= d.from && d.to.slice(0, 4) < "2100"
        ? horseAccount(s, h, today, endOfMonth(d.to)).items
          .filter((x) => x.serviceId === d.serviceId && !x.id.startsWith("service_charge_") && x.paid > 0).map((x) => x.id.slice(-7)) : [];
      const problem = pauseProblem(entry, { from: d.from, to: d.to, feeRule: d.feeRule }, today, paidMonths);
      ensure(!problem, problem);
      ensure(subscriptionPrice(entry!, d.from.slice(0, 7)) !== null, PAUSE_NOT_MONTHLY);
      ensure(pausesOf(entry).length < MAX_PAUSES, "اكتمل سجل إيقافات هذه الخدمة؛ تواصل مع الدعم قبل إيقاف آخر");
      entry!.pauses = [...pausesOf(entry), { id: c.requestId, from: d.from, to: d.to, reason, feeRule: d.feeRule, createdAt: now, createdBy: a.uid }];
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    case "horse.service.resume": {
      const h = find(s, "horses", id);
      const entry = ((h.services || []) as Row[]).find((e) => e.serviceId === d.serviceId);
      const next = entry ? endPause(entry, d.pauseId, today) : null;
      ensure(next, PAUSE_NOT_FOUND);
      // إسطبلي (الجولة ٣١، م١٤): الإنهاء المبكر يعيد احتساب الأيام المستأنفة (قرار الجولة ٣٠، والتنبيه قبله يذكر الزيادة على المالك)،
      // لكنه لا يغيّر رسوم شهر مقفل: التقارير المقفلة لا تتغير.
      const pause = pausesOf(entry).find((x) => x.id === d.pauseId)!;
      const closed = new Set(s.financialPeriods.filter((x) => x.closed).map((x) => String(x.id)));
      ensure(!pauseMonths(pause.from, pause.to).some((m) => closed.has(m) &&
        pauseInMonth(entry, h, m).deducted !== pauseInMonth({ ...entry!, pauses: next } as Row, h, m).deducted), PAUSE_RESUME_CLOSED);
      entry!.pauses = next;
      if (pause.feeRule === "deduct") for (const m of pauseMonths(pause.from, pause.to)) raiseKept(h, entry!, m);
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    case "service.performance": {
      const h=find(s,"horses",id),record=((h.serviceCharges||[]) as Row[]).find(r=>r.id===d.chargeId && r.source==="scheduled");
      ensure(record,"موعد الخدمة غير موجود");
      ensure(Number.isInteger(d.version) && d.version===record.version,"تغيّرت الخدمة؛ راجع حالتها");
      ensure(d.decision==="done" || d.decision==="skip","اختر تمت أو لم تتم");
      const skipped=d.decision==="skip",quantity=skipped?0:integer(d.quantity??1,"الكمية",1,100);
      // إسطبلي (T-132 ب، D-142): الشهر، والعدد، وصفة من يقرر: دالة واحدة مع أزرار «خدمات اليوم».
      const problem=performanceProblem(s,a.role,h,record,d.decision,quantity);
      ensure(!problem,problem);
      const reason=skipped || !record.pending ? required(d.reason,"سبب التصحيح",200) : text(d.reason,200);
      record.history=[...(record.history||[]),{version:record.version,pending:record.pending,cancelled:!!record.cancelled,quantity:record.quantity,amount:record.amount,at:now,by:a.uid,reason}];
      ensure(record.history.length<=50,"اكتمل سجل تصحيحات هذا الموعد");
      Object.assign(record,{pending:false,cancelled:skipped,quantity,amount:performedAmount(h,record,skipped,quantity),reason,version:record.version+1,updatedAt:now});
      delete record.horseLeft;delete record.heldBack; // قرار الفريق يغلب إلغاء الخروج، فلا يغيّره رجوع الخيل.
      recallHeld(s,h,now,historyFull);
      h.updatedAt=now;if(h.accountVersion)refreshAccountBalance(s,h,today,now);
      return h.ownerId;
    }
    case "service.record": {
      const svc = find(s, "services", d.serviceId);
      ensure(svc.kind === "horse" && svc.billing === "per_use", "اختر خدمة تُحتسب حسب عدد المرات");
      ensure(svc.active !== false, "الخدمة موقوفة");
      const h = find(s, "horses", d.horseId);
      ensure(["boarding", "boarding_breeding"].includes(h.status), "الخيل غير مشمول بالدفعات المستلمة");
      const day = date(d.date);
      ensure(!(h.services||[]).some((e:Row)=>e.serviceId===svc.id && e.schedule),"افتح موعد الخدمة المجدولة لتسجيل التنفيذ أو تصحيحه");
      ensure(day <= today, "لا يمكن تسجيل خدمة بتاريخ مستقبلي");
      const start = accountingStart(s);
      ensure(!start || day >= start, "التاريخ قبل بداية الحسابات");
      // إسطبلي (T-109، D-112): شهره مقفل، أو بعده شهر مقفل: يُحتسب اليوم ومعه تاريخه الأصلي. والوجود والسعر والعدد والمالك بالتاريخ الأصلي.
      const forgotten = settledMonth(s, day.slice(0, 7));
      if (forgotten) assertCountedToday(s, day, today, d.countedMonth);
      assertShownMonth(forgotten ? today : day, d.countedMonth);
      ensure(horsePresentOn(h, day), "الخيل لم يكن في الإسطبل بهذا التاريخ");
      const quantity = integer(d.quantity, "الكمية", 1, 100);
      // إسطبلي (D-142): حد مالك الخيل على التسجيل اليدوي كذلك، بجدول أو بدونه.
      ensure(quantity <= maxRecorded(h, svc.id, day.slice(0, 7)), TIMES_COMPLETE);
      const unitPrice = perUsePrice(h, svc, day);
      ensure(cents(d.expectedUnitPrice) === cents(unitPrice), "تغيّر سعر الخدمة؛ راجع المبلغ قبل التسجيل");
      const billedOwner = String(d.billedOwner ?? "");
      ensure(!billedOwner || EXPENSE_OWNER_CHOICES.includes(billedOwner), EXPENSE_OWNER_INVALID);
      const previousOwner = billedOwner === "previous" ? assignServiceOwner(s, h, c.requestId, day, now) : "";
      ensure(billedOwner !== "previous" || previousOwner, SERVICE_OWNER_NO_PREVIOUS);
      ensure(billedOwner || !ownerOnDate(s, h, day), OWNER_CHOICE_NEEDED);
      chargeHorse(s, h, {
        id: c.requestId, source: "record", serviceId: svc.id, name: svc.name, unit: svc.unit,
        quantity, unitPrice, amount: lineTotal(unitPrice, quantity), date: forgotten ? today : day, ...(forgotten ? { originalDate: day } : {}),
        ...(previousOwner ? { billedOwner } : {}), notes: text(d.notes, 200),
        createdAt: now, createdBy: a.uid, createdByName: a.displayName,
      }, today, now);
      return previousOwner || h.ownerId;
    }
    case "service.record.cancel": {
      const h = find(s, "horses", id);
      const charges = ((h.serviceCharges || []) as Row[]).map((x) => ({ ...x }));
      const target = charges.find((x) => x.id === d.chargeId);
      ensure(target, "السجل غير موجود");
      ensure(target.source!=="scheduled","صحّح حالة الخدمة من جدول التنفيذ");
      ensure(!target.cancelled, "الخدمة ملغاة سابقًا");
      // إسطبلي (D-128، P-025): الموظف يلغي ما سجّله هو في اليوم نفسه، بلا دفعة عليه. رسوم الحجوزات بأمرها (booking.fee.waive) وحده.
      if (a.role === "employee") { const problem = staffServiceCancelProblem(s, a, h, target, now); ensure(!problem, problem); }
      // إسطبلي (P-031، P-085): بند حجز يُلغى من الحجز نفسه، فيبقى الحجز وبنده وحالته معًا، ولا يُتجاوز منع ما عليه دفعة.
      ensure(target.source !== "booking" && !target.bookingId, BOOKING_LINE_CANCEL);
      assertOpenFrom(s, target.date);
      Object.assign(target, {
        cancelled: true, cancelledAt: now, cancelledBy: a.uid, cancelledByName: a.displayName,
        cancelReason: required(d.reason, "سبب الإلغاء", 200),
      });
      // إسطبلي (مراجعة الجولة السادسة): موعد كان هذا التسجيل يغطيه يعود بانتظار تأكيد الفريق: لا يُحتسب وحده ولا يضيع. وما أكّده الفريق يُحتسب بكميته كلها
      // (D-142): كان مبلغه ما زاد عن اليدوي وحده، فيبقى العدد مرتين والمبلغ مرة.
      for (const c of charges) if (c.coveredBy === target.id) {
        delete c.coveredBy;
        if ((!c.cancelled || c.horseLeft) && !c.version) Object.assign(c, { pending: true, quantity: 1, amount: 0, updatedAt: now });
        else if (!c.cancelled) Object.assign(c, { amount: performedAmount(h, c, false, Number(c.quantity || 1)), updatedAt: now });
      }
      h.serviceCharges = charges;
      h.updatedAt = now;
      recallHeld(s, h, now, historyFull);
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    case "booking.create": {
      const svc = find(s, "services", d.serviceId);
      const day = ensureSlot(svc, d, today, now);
      ensure(d.acceptPolicy === true, "اطّلع على سياسة الحجز ووافق عليها");
      let who: "owner" | "visitor", booker: Record<string, any>;
      if (a.role === "visitor" || (staff(a) && d.who === "visitor")) {
        who = "visitor";
        let visitorId: string, name: string, phone = "";
        if (a.role === "visitor") {
          visitorId = a.uid;
          name = a.displayName || "زائر";
        } else if (d.visitorId) {
          const acc = find(s, "visitorAccounts", d.visitorId);
          visitorId = acc.id;
          name = acc.displayName;
          phone = acc.phone || "";
        } else {
          name = required(d.visitorName, "اسم الزائر");
          phone = normalizePhone(required(d.visitorPhone, "جوال الزائر", 30));
          ensure(/^\d{8,15}$/.test(phone), "رقم الجوال غير صحيح");
          visitorId = "guest_" + phone;
        }
        let acc = visitorAccount(s, visitorId);
        if (!acc) {
          acc = { id: visitorId, visitorId, displayName: name, phone, charges: [], payments: [], createdAt: now, updatedAt: now };
          s.visitorAccounts.push(acc);
        }
        const balance = visitorBalance(acc);
        ensure(!balance.blocked, blockedText(a.role === "visitor", balance.unpaidFees));
        // إسطبلي: الزائر حساب Google ينضم بنقرة؛ حدود تمنع حساباً واحداً من حجز كل المواعيد أو إغراق الإسطبل بالحجوزات.
        if (a.role === "visitor") {
          const own = s.bookings.filter((b) => b.who === "visitor" && b.visitorId === visitorId);
          ensure(own.filter((b) => OPEN_BOOKING.includes(b.status)).length < LAYER_LIMITS.openBookingsPerVisitor,
            `لديك ${LAYER_LIMITS.openBookingsPerVisitor} حجوزات قائمة في هذا الإسطبل؛ انتظر موعدها أو ألغِ أحدها قبل حجز جديد`);
          ensure(own.filter((b) => OPEN_BOOKING.includes(b.status) && b.date === day).length < LAYER_LIMITS.openBookingsPerVisitorPerDate,
            "لديك حجزان قائمان في هذا اليوم؛ اختر يومًا آخر");
          ensure(own.filter((b) => riyadhDay(Date.parse(String(b.createdAt || ""))) === today).length < LAYER_LIMITS.bookingsPerVisitorPerDay,
            "وصلت حد الحجوزات اليومي في هذا الإسطبل؛ حاول غدًا");
        }
        booker = { visitorId, visitorName: acc.displayName || name };
      } else {
        ensure(staff(a) || isBooker(a), "الحجز غير متاح لهذا الحساب");
        // إسطبلي (الجولة ٣٢، C-39): حجز خيل المالك من الإدارة وحدها؛ مالك الخيل ووكيله ينسّقان مواعيدهما عبر واتساب.
        // (كان: رسوم الزائر غير المسددة تتبع صاحبها بعد أن يصير مالكًا، فلا يحجز بخيله حتى يسددها؛ صار الإنشاء كله مرفوضًا له.)
        ensure(staff(a), OWNER_BOOKING_VIA_WHATSAPP);
        who = "owner";
        const h = find(s, "horses", d.horseId);
        ensure(staff(a) || h.ownerId === ownerKey(a), "اختر خيلًا من خيولك");
        // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، Cx٨-٤): شروط الخيل بدالة واحدة مع التأكيد (bookingHorseProblem).
        ensure(!bookingHorseProblem(h, 0), bookingHorseProblem(h, 0));
        booker = { ownerId: h.ownerId, ownerName: h.ownerName || "", horseId: h.id, horseName: h.name };
      }
      const price = bookingPrice(svc, who);
      ensure(cents(d.expectedPrice) === cents(price), "تغيّر سعر الخدمة؛ راجع الحجز قبل التأكيد");
      if (who === "owner") {
        const horseProblem = bookingHorseProblem(find(s, "horses", booker.horseId), price);
        ensure(!horseProblem, horseProblem);
      }
      // إسطبلي: الموافقة كانت على سياسة معينة؛ إن تغيّرت قبل التأكيد تُطلب الموافقة من جديد.
      const policy = bookingPolicy(svc, price, who);
      ensure(policyWording(String(d.expectedPolicy ?? "")) === policy.text, "تغيّرت سياسة الحجز؛ راجعها ووافق عليها من جديد");
      const mine = (b: Row) => who === "owner" ? b.horseId === booker.horseId : b.visitorId === booker.visitorId;
      ensure(!s.bookings.some((b) => b.serviceId === svc.id && b.date === day && b.time === d.time &&
        OPEN_BOOKING.includes(b.status) && mine(b)), "لديك حجز في هذا الموعد");
      // إسطبلي: لا يُحجز للشخص نفسه (أو للخيل نفسه) موعدان يتداخلان في الوقت، ولو بخدمتين مختلفتين.
      const wanted = { date: day, time: d.time, duration: svc.duration };
      ensure(!s.bookings.some((b) => OPEN_BOOKING.includes(b.status) && mine(b) && overlaps(b as any, wanted)),
        who === "owner" ? "للخيل حجز آخر يتداخل مع هذا الموعد" : "لديك حجز آخر يتداخل مع هذا الموعد");
      const slot = s.bookingSlots.find((x) => x.id === slotDocId(svc.id, day));
      ensure(Number(slot?.counts?.[d.time] || 0) < Number(svc.capacity), "اكتمل هذا الموعد؛ اختر موعدًا آخر");
      const b: Row = {
        id: c.requestId, serviceId: svc.id, serviceName: svc.name, date: day, time: d.time,
        duration: svc.duration, who, ...booker, price, policy,
        policyAcceptedAt: now, charged: 0, status: "", createdAt: now, createdBy: a.uid,
        createdByName: a.displayName, createdByStaff: staff(a), history: [],
      };
      setStatus(b, staff(a) ? "confirmed" : "pending", a, now);
      s.bookings.push(b);
      changeSlot(s, b, 1, now);
      return who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.review": {
      const b = find(s, "bookings", id);
      ensure(b.status === "pending", "تمت مراجعة الحجز سابقًا");
      ensure(["confirm", "reject"].includes(d.decision), "حدد القرار");
      if (d.decision === "confirm") {
        ensure(slotStart(b.date, b.time) > Date.parse(now), "انتهى وقت الموعد؛ لا يمكن تأكيده");
        // إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١ / Cx٧-٢): طلب مالك سابق لا يُؤكَّد بعد تغيّر مالك الخيل (كـ service.add.review)؛ كشف الخيل
        // يتبع مالكه الحالي، فلا تقع على المالك الحالي رسوم حجز لم يطلبه. يطلب المالك الحالي حجزًا جديدًا.
        // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، Cx٨-٤): ويعيد شروط الخيل عند الإنشاء (خارج الإسطبل، و«ملك الإسطبل» لحجز برسوم).
        const confirmProblem = bookingConfirmProblem(s, b);
        ensure(!confirmProblem, confirmProblem);
        setStatus(b, "confirmed", a, now);
      } else {
        setStatus(b, "rejected", a, now, { rejectReason: text(d.reason, 200) });
        changeSlot(s, b, -1, now);
      }
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.cancel": {
      const b = find(s, "bookings", id);
      ensure(staff(a) || ownsBooking(a, b), "يمكنك إلغاء حجوزاتك فقط");
      // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): مالك الخيل (أو وكيله) يعمل على خيوله الحالية وحدها؛ كان المالك السابق يلغي إلغاءً متأخرًا
      // فتقع الرسوم على كشف المالك الحالي. الإدارة كما هي.
      if (!staff(a)) ensure(!bookingOwnerChanged(s, b), BOOKING_HORSE_NOT_YOURS);
      ensure(OPEN_BOOKING.includes(b.status), "لا يمكن إلغاء هذا الحجز");
      ensure(slotStart(b.date, b.time) > Date.parse(now), "بدأ الموعد؛ يسجّل الإسطبل الحضور أو عدمه");
      // A cancellation by the stable never carries a fee; a pending request is not yet a commitment.
      const fee = !staff(a) && b.status === "confirmed" && isLateCancellation(b, now) ? bookingFee(b, "late_cancel") : 0;
      ensure(cents(d.expectedFee ?? 0) === cents(fee), "تغيّرت رسوم الإلغاء؛ راجع التفاصيل قبل التأكيد");
      if (fee > 0) {
        setStatus(b, "late_cancelled", a, now, { fee, cancelledByStaff: false });
        charge(s, b, "late_cancel", fee, a, today, now);
      } else
        setStatus(b, "cancelled", a, now, { cancelledByStaff: staff(a), cancelReason: text(d.reason, 200) });
      changeSlot(s, b, -1, now);
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.move": {
      // إسطبلي: تغيير موعد حجز قائم بنفس الخدمة والسعر والسياسة. الموظف دائماً، وصاحب الحجز قبل انتهاء مهلة
      // الإلغاء المجاني (فلا يصير التعديل طريقاً للتهرب من رسوم الإلغاء المتأخر). تعديل صاحب الحجز يعيده للمراجعة.
      const b = find(s, "bookings", id);
      ensure(staff(a) || ownsBooking(a, b), "يمكنك تعديل حجوزاتك فقط");
      // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): كذلك تغيير الموعد.
      if (!staff(a)) ensure(!bookingOwnerChanged(s, b), BOOKING_HORSE_NOT_YOURS);
      // الزائر الذي عليه رسوم غير مسددة لا يحجز ولا يغيّر موعده بنفسه حتى يسددها؛ الموظف يغيّره عادي.
      // إسطبلي (الجولة ٣٢، N-10): حساب زيارات العضو نفسه (a.uid) أيًّا كان نوع الحجز، كما كان الإنشاء؛ كان لحجز الزائر وحده، فزائر صار مالكًا
      // وعليه رسوم زيارة غير مسددة ينقل حجز خيله بنفسه.
      if (!staff(a))
        ensure(!visitorBalance(visitorAccount(s, a.uid)).blocked,
          "عليك رسوم عدم حضور أو إلغاء متأخر غير مسددة، ويمكن تغيير الموعد بعد سدادها في الإسطبل");
      ensure(OPEN_BOOKING.includes(b.status), "لا يمكن تعديل هذا الحجز");
      ensure(slotStart(b.date, b.time) > Date.parse(now), "بدأ الموعد؛ لا يمكن تغييره");
      // إسطبلي (الجولة ٣٢، N-08): ولا للإدارة بعد خروج الخيل.
      ensure(!horseLeftBefore(s, b), HORSE_LEFT_BOOKING);
      if (!staff(a) && b.status === "confirmed")
        ensure(!isLateCancellation(b, now), "انتهت مهلة التعديل المجاني؛ تواصل مع الإسطبل لتغيير الموعد");
      const svc = find(s, "services", b.serviceId);
      const day = ensureSlot(svc, d, today, now);
      ensure(day !== b.date || d.time !== b.time, "اختر موعدًا مختلفًا");
      const mine = (x: Row) => x.id !== b.id && OPEN_BOOKING.includes(x.status) &&
        (b.who === "owner" ? x.horseId === b.horseId : x.visitorId === b.visitorId);
      const wanted = { date: day, time: d.time, duration: b.duration };
      ensure(!s.bookings.some((x) => mine(x) && overlaps(x as any, wanted)),
        b.who === "owner" ? "للخيل حجز آخر يتداخل مع هذا الموعد" : "لصاحب الحجز حجز آخر يتداخل مع هذا الموعد");
      const slot = s.bookingSlots.find((x) => x.id === slotDocId(svc.id, day));
      ensure(Number(slot?.counts?.[d.time] || 0) < Number(svc.capacity), "اكتمل هذا الموعد؛ اختر موعدًا آخر");
      const from = { date: b.date, time: b.time };
      changeSlot(s, b, -1, now);
      Object.assign(b, { date: day, time: d.time });
      changeSlot(s, b, 1, now);
      const status = staff(a) ? b.status : "pending";
      setStatus(b, status, a, now, { movedAt: now, lastMoveByStaff: staff(a), moves: Number(b.moves || 0) + 1 });
      b.history[b.history.length - 1] = { ...b.history[b.history.length - 1], movedFrom: `${from.date} ${from.time}`, movedTo: `${day} ${d.time}` };
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.attendance": {
      const b = find(s, "bookings", id);
      ensure(b.status === "confirmed", "سجّل الحضور للحجوزات المؤكدة فقط");
      ensure(b.date <= today, "لم يحن موعد الحجز بعد");
      // إسطبلي: الحضور أو عدمه بعد بداية الموعد فقط (كان يُسمح من أول اليوم فتُفرض رسوم عدم حضور قبل الموعد).
      ensure(slotStart(b.date, b.time) <= Date.parse(now), "لم يبدأ الموعد بعد؛ سجّل الحضور عند بدايته");
      ensure(typeof d.attended === "boolean", "حدد هل حضر");
      // إسطبلي (الجولة ٣٢، N-08): لا «لم يحضر» ولا حضور لموعد بعد خروج الخيل.
      ensure(!horseLeftBefore(s, b), HORSE_LEFT_BOOKING);
      if (d.attended) {
        setStatus(b, "attended", a, now);
        charge(s, b, "session", Number(b.price || 0), a, today, now);
      } else {
        const fee = bookingFee(b);
        setStatus(b, "no_show", a, now, { fee });
        charge(s, b, "no_show", fee, a, today, now);
      }
      if (b.who === "owner") markMovedMoney(s, find(s, "horses", b.horseId), today);
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.fee.waive": {
      // إسطبلي (الجولة ٣٢، C-01، الصف 189 وأحكام المدير): «إلغاء رسوم عدم الحضور» بسبب إلزامي، ما دامت غير مسددة.
      // الزائر: يُلغى سطرها في حساب الزيارات فيُرفع منع الحجز (إيراد الزوار نقدي، فلا يتغير تقرير). مالك الخيل: يُلغى بندها من كشف الحساب؛
      // وإن كان شهرها مقفلًا يبقى تقريره كما حُفظ ويُعكس المبلغ في الشهر المفتوح الحالي (reversalDate، كإلغاء دفعة زائر).
      // إسطبلي (D-128، P-031): والموظف كذلك، ويصل مالك الإسطبل ونائبه إشعار واحد يكتبه الخادم مع الأمر (index.ts).
      ensure(staff(a), FEE_WAIVE_STAFF);
      const b = find(s, "bookings", id), attended = b.status === "attended";
      // إسطبلي (D-139، P-085): الأمر نفسه يلغي «حضر» المسجّل بالغلط، ويرجع الحجز «مؤكدًا» ليُسجَّل من جديد.
      // طلب من بطاقة قديمة لا ينفّذ العملية الأخرى: «إلغاء الحضور» لا يلغي رسوم «لم يحضر» سجّلها غيره بعده، ولا حضورًا سُجّل من جديد.
      ensure(attended === (d.undo === true) && (d.expected === undefined || d.expected === bookingChargeVersion(s, b, today)), ATTENDANCE_CHANGED);
      const problem = attended ? attendanceUndoProblem(s, b, today) : noShowFeeWaiveProblem(s, b, today);
      ensure(!problem, problem);
      const reason = required(d.reason, "سبب الإلغاء", 200);
      // إسطبلي (الجولة ٣٣، مراجعة ٧): وثيقة الحجز يقرؤها صاحبه، فلا يُحفظ فيها معرّف حساب من ألغى؛ الاسم يكفي.
      // إسطبلي (T-153، P-008): خيل انتقل: وثيقة الحجز يقرؤها صاحبه، وسجل الخيل يقرؤه مالكه الحالي. المبلغ على غير صاحب الحجز (كله أو بعضه): `moneyMoved` بلا اسم، فلا إشعار له
      // (push-events)، وسطر السجل لصاحب المبلغ (domain.ts). والسبب لا يُكتب إلا حيث لا يقرؤه مالك آخر، ويبقى كاملًا للإدارة في فترات الملاك.
      const horse = b.who === "owner" ? find(s, "horses", b.horseId) : undefined, moneyMoved = movedBookingShares(s, b, today).length > 0, shared = !!horse && (moneyMoved || String(horse.ownerId ?? "") !== String(b.ownerId ?? ""));
      const record = { reason: moneyMoved ? "" : reason, byName: a.displayName, at: now, amount: money(Number((attended ? b.price : b.fee) || 0)), ...(moneyMoved ? { moneyMoved } : {}) };
      voidBookingLine(s, b, attended ? "session" : "no_show", shared ? "" : reason, a, today, now);
      if (shared) { const row = periodsRow(s, horse!); row.waivers = [...(row.waivers || []), { bookingId: b.id, reason, by: a.uid, byName: a.displayName, at: now }]; }
      b.charged = money(Math.max(0, Number(b.charged || 0) - record.amount));
      if (horse) markMovedMoney(s, horse, today);
      if (attended) {
        // خيل خرج في يوم الموعد لا يُسجَّل عليه شيء بعدها (HORSE_LEFT_BOOKING)، فيُلغى حجزه بلا رسوم كبقية حجوزات يوم الخروج.
        const left = horseLeftBefore(s, b);
        if (left) changeSlot(s, b, -1, now);
        setStatus(b, left ? "cancelled" : "confirmed", a, now, { attendanceUndone: record, ...(left ? { cancelledByStaff: true, horseLeft: true } : {}) });
      } else {
        b.feeWaiver = record;
        b.updatedAt = now;
        b.history = [...(b.history || []), { status: b.status, at: now, by: a.uid, byName: a.displayName, feeWaived: true }];
      }
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "visitor.payment": {
      const acc = find(s, "visitorAccounts", id);
      const value = amount(d.amount, "المبلغ");
      ensure(value > 0, "أدخل مبلغ الدفعة");
      const balance = visitorBalance(acc);
      ensure(cents(value) <= cents(balance.balance), `المبلغ يتجاوز المستحق (${amountText(balance.balance)} ر.س)`);
      ensure(["cash", "transfer", "card", "other"].includes(d.method), "اختر طريقة الدفع");
      const paidAt = date(d.paidAt || today);
      ensure(paidAt <= today, "لا يمكن تسجيل دفعة بتاريخ مستقبلي");
      assertOpenPeriod(s,paidAt);
      ensure(paidAt >= accountingStart(s), "اختر تاريخًا بعد بدء الحسابات");
      ensure((acc.payments || []).length < 2000, "سجل دفعات الزائر يحتاج ترحيلًا");
      acc.payments = [...(acc.payments || []), {
        id: c.requestId, amount: value, method: d.method, paidAt, notes: text(d.notes, 200),
        createdAt: now, createdBy: a.uid, createdByName: a.displayName,
      }];
      acc.updatedAt = now;
      return acc.visitorId;
    }
    case "visitor.payment.void": {
      ensure(can(a, "paymentsCorrect"), "إلغاء دفعات الزوار لمالك الإسطبل فقط");
      const acc = find(s, "visitorAccounts", id);
      const payments = ((acc.payments || []) as Row[]).map((p) => ({ ...p }));
      const p = payments.find((x) => x.id === d.paymentId);
      ensure(p && !p.void, "الدفعة غير موجودة أو ملغاة");
      if(s.financialPeriods.some(period=>period.closed && period.id===p.paidAt.slice(0,7))) p.reversalDate=today;
      Object.assign(p, { void: true, voidReason: required(d.reason, "سبب الإلغاء", 200), voidedAt: now, voidedBy: a.uid });
      acc.payments = payments;
      acc.updatedAt = now;
      return acc.visitorId;
    }
  }
  throw new Error("عملية غير معروفة");
}

/* -------- Registration requests: the services an owner asks for -------- */

/** Services an owner may pick in a registration request (boarding is always included). */
export const registrationServices = (s: State) =>
  (s.services || []).filter((x) => x.kind === "horse" && x.active !== false && x.inRegistration && x.id !== BOARDING_SERVICE_ID);

export function askedServices(s: State, d: Row | Record<string, any>) {
  const ids = d.services;
  ensure(ids === undefined || (Array.isArray(ids) && ids.length <= 30), "قائمة الخدمات غير صحيحة");
  const list = registrationServices(s);
  const services = [...new Set((ids as string[]) || [])].map((serviceId) => {
    const svc = list.find((x) => x.id === serviceId);
    ensure(svc, "إحدى الخدمات المختارة غير متاحة");
    const times = askedTimes(svc, d.serviceTimes?.[serviceId]);
    return { serviceId: svc.id, name: svc.name, billing: svc.billing, unit: svc.unit || "", price: Number(svc.price), ...(times ? { times } : {}), ...(svc.schedule?{schedule:readSchedule(svc.schedule)}:{}) };
  });
  // إسطبلي (D-142): ما طلبه صاحب الطلب يبقى لحاله، فلا تُنسب إليه خدمة أضافها الإسطبل، ولا يضيع عدد خدمة أُزيلت من عرض ثم أُعيدت.
  return { services, requested: services };
}
/** خدمات الطلب كما طلبها صاحبه، لا كما في العرض. طلب أقدم بلا نسخة منها: خدماته قبل أول عرض. */
export const requestedServices = (r: Row) => (r.requested || r.services || []) as Row[];
/**
 * خدمات العرض: السعر والأيام لمن يراجع. عدد ما طلبه صاحب الطلب كما طلبه، وخدمة بسعر للمرة يقترحها الإسطبل يُكتب عددها، وموافقة صاحب الطلب على العرض موافقة عليه (D-142).
 * `saved`: خدمات عرض سابق؛ تعديله يبدأ منها، فما لم يُلمس من جدولها يبقى ولو تغيّر الدليل، إلا يومًا لم يعد من أيام الخدمة.
 */
export function reviewedServices(s: State, value: unknown, request: Row, saved: Row[] = []) {
  ensure(value === undefined || (Array.isArray(value) && value.length <= 30), "قائمة الخدمات غير صحيحة");
  const seen = new Set<string>();
  return ((value as Row[]) || []).map((x) => {
    const svc = (s.services || []).find((y) => y.id === x.serviceId);
    ensure(svc && svc.kind === "horse" && svc.id !== BOARDING_SERVICE_ID, "إحدى الخدمات غير موجودة");
    ensure(!seen.has(svc.id), "لا يمكن تكرار الخدمة");
    seen.add(svc.id);
    const perUse = svc.billing === "per_use", was = saved.find((y) => y.serviceId === svc.id), asked = requestedServices(request).find((y) => y.serviceId === svc.id);
    // خدمة لم يعد لها جدول في الدليل، وأكّد من يراجع ذلك (`days: []`): بلا مواعيد.
    const base = was && !(x.days && !svc.schedule) ? readSchedule(was.schedule) : readSchedule(svc.schedule), proposed = perUse && !asked;
    const times = !perUse ? undefined : asked ? asked.times as number | undefined : askedTimes(svc, x.times);
    ensure(!proposed || times, `اكتب عدد مرات الخدمة «${svc.name}» في الشهر`);
    const row = { serviceId: svc.id, name: svc.name, billing: svc.billing, unit: svc.unit || "", price: amount(x.price, "سعر " + svc.name) } as unknown as Row;
    const days = perUse && base && x.days !== undefined ? readSchedule({ ...base, days: x.days })!.days : base?.days;
    const changed = changedService(s, [{ ...row, ...(base ? { schedule: { ...base, days } } : {}) }]);
    // يوم خارج أيام الخدمة كتبه من يراجع، غير جدول تغيّر بعد العرض.
    ensure(!changed || changed.change !== "days" || x.days === undefined, "اختر أيام هذا الخيل من أيام الخدمة");
    ensure(!changed, changed ? changedServiceText(changed) : "");
    return { ...row, ...(times ? { times } : {}), ...(proposed ? { proposed: true } : {}), ...(base ? { schedule: horseSchedule(base, perUse ? days : undefined, times, svc.schedule.days) } : {}) } as Row;
  });
}
/** Subscriptions a newly registered horse starts with, from the prices the owner approved. */
export const subscriptionsFromRequest = (r: Row, month: string, instant?:string) =>
  ((r.services || []) as Row[]).map((x) => ({
    serviceId: x.serviceId, name: x.name, billing: x.billing, unit: x.unit || "", history: [{ month, price: Number(x.price) }], ...(x.times ? { timesHistory: [{ month, times: Number(x.times) }] } : {}), ...(instant?agreedSchedule(x.schedule,instant):{}),
  }));
