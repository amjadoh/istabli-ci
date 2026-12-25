// إسطبلي (T-126): جدول docs/PERMISSIONS.md على الخادم نفسه. لكل رقم له أمر: كل فئة من الست، المسموح ينقبل والممنوع ينرفض بلا أي كتابة.
// من يغيّر صلاحية يغيّر سطرها هنا وفي PERMISSIONS مع بعض. (صلاحيات القراءة: scripts/*rules-check.cjs على المحاكي، وحالة كل فئة في visibleState هنا.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, employeeLedger, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { stableSetup } from "../functions/src/stable-setup";
import { permissionServer, PEOPLE, ROLES6, SID, png } from "./permission-server";

type Who = (typeof ROLES6)[number];
const MANAGERS: Who[] = ["primary", "deputy"], TEAM: Who[] = [...MANAGERS, "employee"], OWNER_SIDE: Who[] = ["owner", "viewer"], ALL = [...ROLES6];
const NOW = "2026-12-10T09:00:00.000Z", TODAY = "2026-12-10";
const actor = (who: string): Actor => ({ uid: who, role: PEOPLE[who].role, displayName: PEOPLE[who].name, ownerRecordId: PEOPLE[who].ownerRecordId });
let n = 0;
const run = (s: State, who: string, action: string, data: Row | Record<string, any> = {}, id?: string, at = NOW, requestId = `seed_${++n}_req`) => applyCommand(s, actor(who), { action, data, id, requestId }, at);
const horse = (data: Record<string, unknown> = {}) => ({ name: "صقر", ownerId: "o1", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1000,
  billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "08:00", to: "22:00", capacity: 5, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function base(): State {
  let s: State = Object.assign(emptyState(), { owners: [{ id: "o1", displayName: "فهد", linkedUserId: "owner" }, { id: "o2", displayName: "سعد" }],
    settings: [{ id: "main", stableName: "إسطبل ألفا", boardingDueTiming: "owner_choice" }] }) as State;
  s = run(s, "primary", "horse.save", horse(), undefined, "2026-12-01T09:00:00.000Z", "horse_main");
  s = run(s, "primary", "horse.save", horse({ name: "برق", boardingFee: 0, dueDate: "2027-01-01" }), undefined, "2026-12-01T09:00:00.000Z", "horse_free");
  s = run(s, "primary", "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 300 }, undefined, NOW, "svc_walk");
  s = run(s, "primary", "service.save", { kind: "horse", name: "حذوة", billing: "per_use", unit: "time", price: 100 }, undefined, NOW, "svc_shoe");
  s = run(s, "primary", "service.save", RIDE, undefined, NOW, "svc_ride");
  return run(s, "primary", "meal.save", { name: "برسيم", unit: "كيس", minThreshold: 1 }, undefined, NOW, "meal_feed");
}
export const BASE = base();
const policy = (s: State, who: "owner" | "visitor") => bookingPolicy(s.services.find((x) => x.id === "svc_ride")!, 150, who).text;
const slot = (s: State, who: "owner" | "visitor", date = "2026-12-20", time = "17:00") => ({ serviceId: "svc_ride", date, time, acceptPolicy: true, expectedPrice: 150, expectedPolicy: policy(s, who) });
const horseBooking = (s = BASE, date?: string) => run(s, "primary", "booking.create", { ...slot(s, "owner", date), horseId: "horse_main" }, undefined, NOW, "book_horse");
const visit = (s = BASE, date?: string, confirm = true) => {
  const next = run(s, "visitor", "booking.create", slot(s, "visitor", date), undefined, NOW, "book_visit");
  return confirm ? run(next, "primary", "booking.review", { decision: "confirm" }, "book_visit") : next;
};
const NIGHT = "2026-12-12T18:00:00.000Z";
const noShow = () => run(visit(BASE, "2026-12-12"), "primary", "booking.attendance", { attended: false }, "book_visit", NIGHT);
const pay = (s: State, who: string, amount = 100, extra = {}) => ({ paymentType: "partial", amount, paidAt: TODAY, method: "cash", periods: [],
  expectedRevision: accountRevision(PEOPLE[who].role === "employee" ? { ...s, ...employeeLedger(s) } : s, s.horses.find((h) => h.id === "horse_main")!), ...extra });
const paid = () => run(BASE, "primary", "income.pay", pay(BASE, "primary"), "horse_main", NOW, "receipt_1");
const monthPaid = () => run(BASE, "primary", "income.pay", pay(BASE, "primary", Number(BASE.horses.find((h) => h.id === "horse_main")!.boardingFee)), "horse_main", NOW, "receipt_1");
const expense = (extra = {}) => ({ name: "صيانة", cost: 200, frequency: "once", allocationScope: "all_active", horseIds: [], expenseKind: "operating", chargedTo: "stable", incurredAt: TODAY, ...extra });
const vet = (extra = {}) => expense({ name: "بيطري", cost: 300, allocationScope: "selected", horseIds: ["horse_main"], chargedTo: "owner", ...extra });
const buy = { amount: 10, total: 100, paidAt: TODAY, method: "cash" };
const closed = (s = BASE): State => ({ ...s, financialPeriods: [...s.financialPeriods, { id: "2026-11", closed: true, basis: {}, summary: { horses: [] } }] });
const serviceRequest = (who = "owner") => run(BASE, who, "service.add.request", { serviceId: "svc_walk", expectedPrice: 300 }, "horse_main", NOW, "ask_walk");
const boardingRequest = (who: string, status = "") => {
  let s = run(BASE, who, "request.create", { requestType: "boarding", horseName: "ريم", age: "5", paymentTiming: "end" }, undefined, NOW, "ask_board");
  if (status) s = run(s, "primary", "request.review", { status, boardingFee: 900 }, "ask_board");
  return s;
};
const recorded = (by: string) => run(BASE, by, "service.record", { horseId: "horse_main", serviceId: "svc_shoe", quantity: 1, date: TODAY, expectedUnitPrice: 100 }, undefined, NOW, "charge_1");
const occurrence = (billing: string) => ({ ...BASE, horses: BASE.horses.map((h) => h.id !== "horse_main" ? h : { ...h, serviceCharges: [{ id: "occ_1", source: "scheduled", serviceId: "x", name: "خدمة", billing, unitPrice: 50,
  amount: billing === "per_use" ? 50 : 0, quantity: 1, date: TODAY, scheduledFor: TODAY, version: 1, pending: false }] }) }) as State;

export type Line = { p: string; what: string; allow: Who[]; state?: State | ((who: Who) => State); op?: [string, (who: Who, s: State) => Record<string, any>, string?, string?];
  call?: (server: Awaited<ReturnType<typeof permissionServer>>, who: Who) => Promise<unknown>; prepare?: (server: Awaited<ReturnType<typeof permissionServer>>) => Promise<unknown> | void };
const op = (action: string, data: ((who: Who, s: State) => Record<string, any>) | Record<string, any> = {}, id?: string, at?: string): Line["op"] => [action, typeof data === "function" ? data as any : () => data, id, at];
const POWER = { id: "exp_rec", name: "كهرباء", cost: 800, frequency: "monthly", startMonth: "2026-11", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], allocations: {} };
/** نوفمبر مفتوح للتعديل وفيه كهرباء 800. */
const reopenedPower = (): State => ({ ...BASE, expenses: [...BASE.expenses, POWER], financialPeriods: [...BASE.financialPeriods.filter((p) => p.id !== "2026-11"),
  { id: "2026-11", closed: false, reopened: true, reopenedAt: NOW, basis: { horses: BASE.horses, mealTypes: BASE.mealTypes, income: [], expensePayments: [], expenses: [POWER] } }] });
export const LINES: Line[] = [
  { p: "P-002", what: "يضيف خيل", allow: TEAM, op: op("horse.save", horse({ name: "جديد" })) },
  { p: "P-003", what: "يعدّل بيانات الخيل", allow: TEAM, op: op("horse.save", horse({ notes: "ملاحظة" }), "horse_main") },
  { p: "P-086", what: "يضع صورة خيله", allow: OWNER_SIDE, op: op("horse.photo", { photoURL: "data:image/jpeg;base64,AAAA" }, "horse_main") },
  { p: "P-004", what: "يغيّر رسوم الشهر الجاي", allow: TEAM, op: op("horse.save", horse({ boardingFee: 1200, feeFromMonth: "2027-01" }), "horse_main") },
  { p: "P-005", what: "«رصيد سابق»", allow: MANAGERS, op: op("horse.save", horse({ name: "برق", boardingFee: 0, dueDate: "2027-01-01", openingAmount: 100 }), "horse_free") },
  { p: "P-006", what: "ينقل خيلًا عليه مبلغ", allow: MANAGERS, op: op("horse.save", horse({ ownerId: "o2", ownerTransfer: "move" }), "horse_main") },
  { p: "P-007", what: "يغيّر مالك خيل بلا مبلغ", allow: TEAM, op: op("horse.save", horse({ name: "برق", boardingFee: 0, dueDate: "2027-01-01", ownerId: "o2" }), "horse_free") },
  { p: "P-009", what: "يخرّج الخيل", allow: TEAM, op: op("horse.checkout", { exitDate: TODAY, exitReason: "customer_request" }, "horse_free") },
  { p: "P-010", what: "يخرّج خيلًا دافعًا الشهر", allow: MANAGERS, state: monthPaid(), op: op("horse.checkout", { exitDate: TODAY, exitReason: "customer_request", prepaidExit: "keep" }, "horse_main") },
  { p: "P-011", what: "يرجّع خيلًا خارجًا", allow: TEAM, state: run(BASE, "primary", "horse.checkout", { exitDate: "2026-12-09", exitReason: "customer_request" }, "horse_free"), op: op("horse.restore", { entryDate: TODAY }, "horse_free") },
  { p: "P-012", what: "يضيف مالك خيل", allow: TEAM, op: op("owner.save", { displayName: "ناصر" }) },
  { p: "P-013", what: "يطلب إيواء", allow: [...OWNER_SIDE, "visitor"], op: op("request.create", { requestType: "boarding", horseName: "ريم", age: "5", paymentTiming: "end" }) },
  { p: "P-014", what: "يراجع طلب الإيواء", allow: TEAM, state: boardingRequest("owner"), op: op("request.review", { status: "awaiting_owner_approval", boardingFee: 900 }, "ask_board") },
  { p: "P-087", what: "يعدّل عرض إيواء أُرسل ولم يُردّ عليه", allow: MANAGERS, state: boardingRequest("owner", "awaiting_owner_approval"), op: op("request.review", { status: "awaiting_owner_approval", boardingFee: 850, expectedOffer: 1 }, "ask_board") },
  { p: "P-015", what: "يقبل عرض الإيواء", allow: [...OWNER_SIDE, "visitor"], state: (who) => boardingRequest(who === "visitor" ? "visitor" : "owner", "awaiting_owner_approval"), op: op("request.accept", { decision: "accept", expectedOffer: 1, expectedDay: TODAY }, "ask_board") },
  { p: "P-016", what: "يطلب خدمة", allow: OWNER_SIDE, op: op("service.add.request", { serviceId: "svc_walk", expectedPrice: 300 }, "horse_main") },
  { p: "P-017", what: "يوافق على طلب خدمة", allow: TEAM, state: serviceRequest(), op: op("service.add.review", { decision: "approve", price: 300 }, "ask_walk") },
  { p: "P-017", what: "يغيّر سعر طلب خدمة", allow: TEAM, state: serviceRequest(), op: op("service.add.review", { decision: "offer", price: 250 }, "ask_walk") },
  { p: "P-017", what: "يرفض طلب خدمة", allow: TEAM, state: serviceRequest(), op: op("service.add.review", { decision: "reject" }, "ask_walk") },
  { p: "P-018", what: "يسحب طلبه", allow: OWNER_SIDE, state: serviceRequest(), op: op("request.withdraw", {}, "ask_walk") },
  { p: "P-018", what: "الزائر يسحب طلب إيوائه هو (D-147)", allow: ["visitor"], state: boardingRequest("visitor"), op: op("request.withdraw", {}, "ask_board") },
  { p: "P-019", what: "يطلب تغيير موعد الدفع", allow: OWNER_SIDE, op: op("timing.change.request", { timing: "start" }, "horse_main") },
  ...(["approve", "reject"].map((decision): Line => ({ p: "P-020", what: "موعد الدفع: " + decision, allow: TEAM, state: run(BASE, "owner", "timing.change.request", { timing: "start" }, "horse_main", NOW, "ask_timing"),
    op: op("timing.change.review", { decision }, "ask_timing") }))),
  { p: "P-021", what: "يضيف خدمة", allow: TEAM, op: op("service.save", { kind: "horse", name: "مسبح", billing: "monthly", price: 200 }) },
  { p: "P-021", what: "يغيّر سعر خدمة ويوقفها", allow: TEAM, op: op("service.save", { name: "تمشية", price: 350, active: false }, "svc_walk") },
  { p: "P-022", what: "يحدد خدمات الخيل", allow: TEAM, op: op("horse.services.save", { services: [{ serviceId: "svc_walk", price: 280 }] }, "horse_main") },
  { p: "P-022", what: "يوقف خدمة مؤقتًا", allow: TEAM, state: run(BASE, "primary", "horse.services.save", { services: [{ serviceId: "svc_walk", price: 280 }] }, "horse_main"),
    op: op("horse.service.pause", { serviceId: "svc_walk", from: "2026-12-15", to: "2026-12-16", reason: "علاج", feeRule: "full" }, "horse_main") },
  { p: "P-022", what: "يرجّع خدمة موقوفة", allow: TEAM, state: run(run(BASE, "primary", "horse.services.save", { services: [{ serviceId: "svc_walk", price: 280 }] }, "horse_main"), "primary", "horse.service.pause",
    { serviceId: "svc_walk", from: "2026-12-15", to: "2026-12-16", reason: "علاج", feeRule: "full" }, "horse_main", NOW, "pause_1"), op: op("horse.service.resume", { serviceId: "svc_walk", pauseId: "pause_1" }, "horse_main") },
  { p: "P-023", what: "يسجّل خدمة", allow: TEAM, op: op("service.record", { horseId: "horse_main", serviceId: "svc_shoe", quantity: 1, date: TODAY, expectedUnitPrice: 100 }) },
  { p: "P-024", what: "يصحّح خدمة بلا تغيير مبلغ", allow: TEAM, state: occurrence("monthly"), op: op("service.performance", { chargeId: "occ_1", version: 1, decision: "skip", reason: "لم تتم" }, "horse_main") },
  { p: "P-024", what: "يصحّح خدمة فيتغيّر مبلغها", allow: MANAGERS, state: occurrence("per_use"), op: op("service.performance", { chargeId: "occ_1", version: 1, decision: "skip", reason: "لم تتم" }, "horse_main") },
  { p: "P-025", what: "يلغي خدمة سجّلها الموظف اليوم", allow: TEAM, state: recorded("employee"), op: op("service.record.cancel", { chargeId: "charge_1", reason: "خطأ" }, "horse_main") },
  { p: "P-025", what: "يلغي خدمة سجّلها غيره", allow: MANAGERS, state: recorded("employee2"), op: op("service.record.cancel", { chargeId: "charge_1", reason: "خطأ" }, "horse_main") },
  { p: "P-026", what: "يحجز", allow: [...TEAM, "visitor"], op: op("booking.create", (who, s) => who === "visitor" ? slot(s, "visitor") : { ...slot(s, "owner"), horseId: "horse_main" }) },
  { p: "P-027", what: "يؤكد الحجز", allow: TEAM, state: visit(BASE, undefined, false), op: op("booking.review", { decision: "confirm" }, "book_visit") },
  { p: "P-028", what: "يلغي حجز خيل فهد", allow: [...TEAM, ...OWNER_SIDE], state: horseBooking(), op: op("booking.cancel", { reason: "" }, "book_horse") },
  { p: "P-028", what: "يلغي حجز الزائر", allow: [...TEAM, "visitor"], state: visit(), op: op("booking.cancel", { reason: "" }, "book_visit") },
  { p: "P-029", what: "يغيّر موعد حجز الزائر", allow: [...TEAM, "visitor"], state: visit(), op: op("booking.move", { date: "2026-12-21", time: "17:00" }, "book_visit") },
  { p: "P-030", what: "يسجّل الحضور", allow: TEAM, state: visit(BASE, "2026-12-12"), op: op("booking.attendance", { attended: true }, "book_visit", NIGHT) },
  { p: "P-085", what: "يلغي «حضر» المسجّل بالغلط", allow: TEAM, state: () => run(visit(BASE, "2026-12-12"), "primary", "booking.attendance", { attended: true }, "book_visit", NIGHT), op: op("booking.fee.waive", { reason: "غلط", undo: true }, "book_visit", NIGHT) },
  { p: "P-031", what: "يلغي رسوم عدم الحضور", allow: TEAM, state: noShow(), op: op("booking.fee.waive", { reason: "ظرف" }, "book_visit", NIGHT) },
  { p: "P-034", what: "يسجّل دفعة", allow: TEAM, op: op("income.pay", (who, s) => pay(s, who), "horse_main") },
  { p: "P-035", what: "يلغي دفعة", allow: MANAGERS, state: paid(), op: op("income.void", (who, s) => ({ reason: "خطأ", expectedRevision: pay(s, who).expectedRevision }), "receipt_1") },
  { p: "P-035", what: "يصحّح دفعة", allow: MANAGERS, state: paid(), op: op("income.correct", (who, s) => pay(s, who, 90, { reason: "خطأ" }), "receipt_1") },
  { p: "P-036", what: "يسجّل دفعة زائر", allow: TEAM, state: noShow(), op: op("visitor.payment", { amount: 10, method: "cash" }, "visitor", NIGHT) },
  { p: "P-037", what: "يلغي دفعة زائر", allow: MANAGERS, state: run(noShow(), "primary", "visitor.payment", { amount: 10, method: "cash" }, "visitor", NIGHT, "visit_pay"), op: op("visitor.payment.void", { paymentId: "visit_pay", reason: "خطأ" }, "visitor", NIGHT) },
  { p: "P-041", what: "يسجّل مصروفًا", allow: TEAM, op: op("expense.save", expense()) },
  { p: "P-042", what: "يسجّل فاتورة «على المالك»", allow: TEAM, op: op("expense.save", vet()) },
  // T-109 (D-112): تاريخ في شهر مقفل يُحتسب اليوم، لمن يسجّل المصروف والخدمة أصلًا.
  { p: "P-042", what: "يسجّل فاتورة منسية تاريخها في شهر مقفل", allow: TEAM, state: closed(), op: op("expense.save", vet({ incurredAt: "2026-11-20", countedMonth: "2026-12" })) },
  { p: "P-023", what: "يسجّل خدمة منسية تاريخها في شهر مقفل", allow: TEAM, state: { ...closed(), horses: BASE.horses.map((h) => ({ ...h, entryDate: "2026-11-01" })) } as State, op: op("service.record", { horseId: "horse_main", serviceId: "svc_shoe", quantity: 1, date: "2026-11-20", expectedUnitPrice: 100, countedMonth: "2026-12" }) },
  { p: "P-043", what: "يعدّل مبلغ مصروف سجّله هو اليوم", allow: MANAGERS, state: run(BASE, "employee", "expense.save", expense(), undefined, NOW, "exp_001"), op: op("expense.save", expense({ cost: 250 }), "exp_001") },
  { p: "P-044", what: "يعدّل فاتورة سجّلها الموظف اليوم", allow: TEAM, state: run(BASE, "employee", "expense.save", vet(), undefined, NOW, "vet_001"), op: op("expense.save", vet({ cost: 280 }), "vet_001") },
  { p: "P-044", what: "يعدّل فاتورة سجّلها غيره", allow: MANAGERS, state: run(BASE, "deputy", "expense.save", vet(), undefined, NOW, "vet_001"), op: op("expense.save", vet({ cost: 280 }), "vet_001") },
  { p: "P-045", what: "يحذف مصروفًا", allow: MANAGERS, state: run(BASE, "employee", "expense.save", expense(), undefined, NOW, "exp_001"), op: op("expense.delete", {}, "exp_001") },
  { p: "P-045", what: "يلغي مصروفًا أُلغي سداده كله (D-132)", allow: MANAGERS, state: run(run(run(BASE, "employee", "expense.save", expense(), undefined, NOW, "exp_001"), "employee", "expense.pay", { period: "2026-12", amount: 200, expectedRemaining: 200, paidAt: TODAY }, "exp_001", NOW, "exp_pay"), "primary", "expense.payment.void", { reason: "خطأ" }, "exp_pay"), op: op("expense.delete", {}, "exp_001") },
  { p: "P-045", what: "يلغي سداد مصروف", allow: MANAGERS, state: run(run(BASE, "employee", "expense.save", expense(), undefined, NOW, "exp_001"), "employee", "expense.pay", { period: "2026-12", amount: 200, expectedRemaining: 200, paidAt: TODAY }, "exp_001", NOW, "exp_pay"),
    op: op("expense.payment.void", { reason: "خطأ" }, "exp_pay") },
  { p: "P-046", what: "يسدد مصروفًا", allow: TEAM, state: run(BASE, "employee", "expense.save", expense(), undefined, NOW, "exp_001"), op: op("expense.pay", { period: "2026-12", amount: 200, expectedRemaining: 200, paidAt: TODAY }, "exp_001") },
  { p: "P-047", what: "يسجّل راتبًا", allow: MANAGERS, op: op("expense.save", expense({ name: "راتب", expenseCategory: "salary", frequency: "monthly", startMonth: "2026-12" })) },
  { p: "P-047", what: "يسدد راتبًا", allow: MANAGERS, state: run(BASE, "primary", "expense.save", expense({ name: "راتب", expenseCategory: "salary", frequency: "monthly", startMonth: "2026-12" }), undefined, NOW, "salary_1"),
    op: op("expense.pay", { period: "2026-12", amount: 200, expectedRemaining: 200, paidAt: TODAY }, "salary_1") },
  { p: "P-048", what: "يحفظ تقرير الشهر", allow: MANAGERS, op: op("finance.snapshot", { month: "2026-12" }) },
  { p: "P-043", what: "يغيّر مبلغ مصروف متكرر في شهر مفتوح للتعديل وحده", allow: MANAGERS, state: reopenedPower(), op: op("expense.save", { monthScope: "month", month: "2026-11", cost: 850 }, "exp_rec") },
  { p: "P-046", what: "يسدد مصروف شهر فتحه مالك الإسطبل للتعديل", allow: TEAM, state: reopenedPower(), op: op("expense.pay", { period: "2026-11", amount: 800, expectedRemaining: 800, paidAt: NOW.slice(0, 10) }, "exp_rec") },
  { p: "P-049", what: "يفتح شهرًا مقفلًا", allow: MANAGERS, state: closed(), op: op("finance.reopen", { month: "2026-11", reason: "تصحيح" }) },
  { p: "P-049", what: "يقفله من جديد", allow: MANAGERS, state: run(closed(), "primary", "finance.reopen", { month: "2026-11", reason: "تصحيح" }), op: op("finance.reclose", { month: "2026-11" }) },
  { p: "P-051", what: "يضيف صنفًا", allow: TEAM, op: op("meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }) },
  { p: "P-051", what: "يحذف صنفًا كميته صفر", allow: TEAM, op: op("meal.delete", {}, "meal_feed") },
  { p: "P-052", what: "يسجّل شراء", allow: TEAM, op: op("stock.purchase", buy, "meal_feed") },
  { p: "P-053", what: "يصحّح شراء سجّله الموظف اليوم", allow: TEAM, state: run(BASE, "employee", "stock.purchase", buy, "meal_feed", NOW, "buy_001"), op: op("stock.purchase.correct", { amount: 10, total: 120, reason: "خطأ", expectedCorrectionId: "buy_001" }, "buy_001") },
  { p: "P-053", what: "يصحّح شراء سجّله غيره", allow: MANAGERS, state: run(BASE, "primary", "stock.purchase", buy, "meal_feed", NOW, "buy_001"), op: op("stock.purchase.correct", { amount: 10, total: 120, reason: "خطأ", expectedCorrectionId: "buy_001" }, "buy_001") },
  { p: "P-054", what: "صرف من المخزون", allow: TEAM, state: run(BASE, "primary", "stock.purchase", buy, "meal_feed", NOW, "buy_001"), op: op("stock.move", { type: "remove", amount: 1, reason: "علاج" }, "meal_feed") },
  { p: "P-055", what: "يعتمد قيمة مخزون قديم", allow: MANAGERS, state: { ...BASE, mealTypes: BASE.mealTypes.map((m) => ({ ...m, currentStock: 5, pricePerUnit: 0, feedBatches: [{ id: "old", receivedAt: NOW, quantity: 5, remaining: 5, valueCents: 0, remainingCents: 0, unvalued: true }] })) } as State,
    op: op("stock.value", { batchId: "old", expectedQuantity: 5, total: 50, reason: "فاتورة قديمة" }, "meal_feed") },
  { p: "P-058", what: "يدعو مالك خيل", allow: TEAM, call: (s, who) => s.call(who, "stableInvites", { action: "create", role: "owner", label: "ناصر" }) },
  { p: "P-058", what: "يدعو وكيلًا", allow: TEAM, call: (s, who) => s.call(who, "stableInvites", { action: "create", role: "viewer", ownerRecordId: "o1" }) },
  { p: "P-058", what: "يدعو موظفًا", allow: MANAGERS, call: (s, who) => s.call(who, "stableInvites", { action: "create", role: "employee", label: "موظف" }) },
  { p: "P-059", what: "يوقف عضوية مالك خيل", allow: MANAGERS, call: (s, who) => s.call(who, "manageMember", { action: "disable", id: "employee2" }) },
  { p: "P-059", what: "يغيّر عضوية موظف", allow: MANAGERS, call: (s, who) => s.call(who, "manageMember", { action: "update", id: "employee2", data: { role: "visitor", displayName: "سابق" } }) },
  { p: "P-060", what: "يدعو نائبًا", allow: ["primary"], call: (s, who) => s.call(who, "stableInvites", { action: "create", role: "admin", recipientEmail: "x@example.test" }) },
  { p: "P-060", what: "يرقّي موظفًا لنائب", allow: ["primary"], call: (s, who) => s.call(who, "manageMember", { action: "update", id: "employee2", data: { role: "admin", displayName: "نائب" } }) },
  { p: "P-061", what: "يوقف مالك الإسطبل", allow: [], call: (s, who) => s.call(who, "manageMember", { action: "disable", id: "primary" }) },
  { p: "P-063", what: "يغادر", allow: ["deputy", "employee", "owner", "viewer", "visitor"], call: (s, who) => s.call(who, "manageMember", { action: "leave" }) },
  { p: "P-064", what: "يعدّل بيانات الإسطبل", allow: TEAM, op: op("settings.save", { stableName: "إسطبل النخبة", city: "جدة", phone: "0500000000" }) },
  { p: "P-064", what: "يغيّر الشعار", allow: TEAM, call: (s, who) => s.call(who, "stableImage", { kind: "logo", image: png() }) },
  { p: "P-065", what: "يجهّز الحسابات", allow: MANAGERS, op: op("stable.setup", { boardingDueTiming: "end", boardingBasis: "per_day" }) },
  { p: "P-066", what: "يكتب الشروط", allow: MANAGERS, call: (s, who) => s.call(who, "stableTerms", { action: "save", kind: "boarding", text: "شروط الإيواء كاملة في الإسطبل" }) },
  { p: "P-067", what: "يغيّر صورة الغلاف", allow: MANAGERS, call: (s, who) => s.call(who, "stableImage", { kind: "cover", image: png() }) },
  ...(["get", "save", "withdraw", "withdrawContact"].map((action): Line => ({ p: "P-067", what: "الصفحة العامة: " + action, allow: MANAGERS, call: (s, who) => s.call(who, "stablePage", { action, description: "وصف" }) }))),
  { p: "P-067", what: "ينشر الصفحة العامة", allow: MANAGERS, prepare: (s) => s.call("primary", "stablePage", { action: "save", description: "وصف الإسطبل" }), call: (s, who) => s.call(who, "stablePage", { action: "submit" }) },
  { p: "P-069", what: "يرسل إشعارًا للأعضاء", allow: MANAGERS, call: (s, who) => s.call(who, "sendManagementMessage", { body: "تنبيه", requestId: "message_1", recipientIds: ["employee2"] }) },
  { p: "P-070", what: "يفتح صندوق البلاغات ويغيّر حالتها", allow: MANAGERS, prepare: (s) => void s.rows.set(`stables/${SID}/appFeedback/report_1`, { status: "new", text: "بلاغ", createdBy: "owner", files: [] }),
    call: (s, who) => s.call(who, "appFeedback", { action: "status", id: "report_1", status: "discussion" }) },
  { p: "P-073", what: "يعدّل اسمه وجواله", allow: ALL, op: op("profile.save", { displayName: "اسم جديد", phoneNumber: "0500000000" }) },
  { p: "P-075", what: "ينشئ إسطبلًا", allow: ALL, call: (s, who) => s.call(who, "createStable", { requestId: "create_1", name: "إسطبل جديد", city: "جدة" }) },
  // مدير المنصة (P-076 إلى P-082): لا فئة من الست، ولو كانت مالك إسطبل.
  ...([["P-076", "stables", {}], ["P-077", "decide", { version: 1, approve: true }], ["P-077", "inbox", {}], ["P-078", "hide", { reason: "مخالفة" }], ["P-079", "suspend", { reason: "مخالفة" }], ["P-079", "restore", {}],
    ["P-080", "badges", { badges: ["شريك"] }], ["P-081", "reports", {}], ["P-082", "about", { transparency: "نص" }]] as const)
    .map(([p, action, data]): Line => ({ p, what: "إدارة المنصة: " + action, allow: [], call: (s, who) => s.call(who, "platformAdmin", { action, ...data }) })),
];
for (const line of LINES) test(`${line.p} ${line.what}: ${line.allow.join("، ") || "لا أحد من الست"}`, async (t) => {
  const server = await permissionServer(t as any);
  for (const who of ROLES6) {
    const state = typeof line.state === "function" ? line.state(who) : line.state || BASE;
    server.load(state);
    await line.prepare?.(server);
    const before = server.dump();
    const attempt = () => line.call ? line.call(server, who) : server.operate(who, line.op![0], line.op![1](who, server.read()), line.op![2], line.op![3]);
    if (line.allow.includes(who)) {
      const result = await attempt().catch((e: Error) => assert.fail(`${line.p} ${who}: المفروض مسموح: ${e.message}`)) as { ok?: boolean };
      assert.ok(result, who);
    } else {
      await assert.rejects(attempt(), (e: Error) => { assert.doesNotMatch(e.message, /Cannot read|undefined|القراءة قبل/); return true; }, `${line.p} ${who}: المفروض ممنوع`);
      assert.equal(server.dump(), before, `${line.p} ${who}: الرفض لا يكتب شيئًا`);
    }
  }
});

test("P-076 إلى P-082: مدير المنصة ببريد الإعداد يقدر، ولا يدخل بيانات إسطبل ليس عضوًا فيه (P-084)", async (t) => {
  const server = await permissionServer(t as any);
  server.load(BASE);
  for (const [action, data] of [["stables", {}], ["inbox", {}], ["overview", {}], ["reviews", {}], ["hide", { reason: "مخالفة" }], ["badges", { badges: ["شريك"] }], ["suspend", { reason: "مخالفة" }], ["restore", {}], ["reports", {}], ["about", { transparency: "نص" }]] as const)
    assert.equal((await server.call("chief", "platformAdmin", { action, ...data })).ok, true, action);
  const before = server.dump();
  await assert.rejects(server.operate("chief", "expense.save", expense()));
  await assert.rejects(server.call("chief", "stableInvites", { action: "list" }));
  await assert.rejects(server.call("chief", "stablePage", { action: "get" }));
  assert.equal(server.dump(), before);
});

test("العزل: مالك إسطبل آخر لا ينفّذ أي أمر من الجدول هنا", async (t) => {
  const server = await permissionServer(t as any);
  for (const line of LINES.filter((x) => x.op && !["profile.save"].includes(x.op[0]))) {
    const state = typeof line.state === "function" ? line.state("owner") : line.state || BASE;
    server.load(state);
    const before = server.dump();
    await assert.rejects(server.operate("stranger", line.op![0], line.op![1]("primary", state), line.op![2], line.op![3]), /غير مسجل/, line.p);
    assert.equal(server.dump(), before);
  }
});

test("P-040 وP-047 وP-048: حالة الموظف بلا رواتب ولا فترات ولا تقارير، ومالك الخيل والزائر بلا أي مصروف", () => {
  let s = run(BASE, "primary", "expense.save", expense({ name: "راتب", expenseCategory: "salary", frequency: "monthly", startMonth: "2026-12", cost: 7777 }), undefined, NOW, "salary_1");
  s = run(s, "primary", "expense.pay", { period: "2026-12", amount: 7777, expectedRemaining: 7777, paidAt: TODAY }, "salary_1");
  s = run(run(s, "employee", "expense.save", expense()), "primary", "finance.snapshot", { month: "2026-12" });
  const view = visibleState(s, actor("employee"));
  assert.deepEqual(view.expenses.map((e) => e.name), ["صيانة"]);
  assert.deepEqual([view.financialPeriods, view.financialReports, view.expensePayments], [[], [], []]);
  assert.ok(!JSON.stringify(view).includes("7777"));
  for (const who of ["owner", "viewer", "visitor"]) assert.deepEqual([visibleState(s, actor(who)).expenses, visibleState(s, actor(who)).financialReports], [[], []], who);
  assert.equal(stableSetup(s).dueTiming, "owner_choice");
});
