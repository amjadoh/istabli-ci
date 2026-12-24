import { isDeepStrictEqual } from "node:util";
import { applyCommand, bill, emptyState, nextMonth, visibleState, type Actor, type Command, type Row, type State } from "../../functions/src/domain";
import { accountRevision, horseAccount } from "../../functions/src/accounts";
import { businessDay } from "../../functions/src/dates";
import { expensePaid, expensePlan } from "../../functions/src/finance";
import { monthState } from "../../functions/src/month-state";
import { consumeScheduledFeeding } from "../../functions/src/feeding-stock";
import { addFeedingDays } from "../../functions/src/feeding";

const actors: Actor[] = [
  { uid: "founder", role: "admin", displayName: "المؤسس" },
  { uid: "admin", role: "admin", displayName: "المدير" },
  { uid: "employee", role: "employee", displayName: "الموظف" },
  { uid: "owner", role: "owner", ownerRecordId: "owner-a", displayName: "المالك" },
  { uid: "viewer", role: "viewer", ownerRecordId: "owner-b", displayName: "المشاهد" },
  { uid: "visitor", role: "visitor", displayName: "الزائر" },
  { uid: "disabled", role: "admin", disabled: true, displayName: "المعطّل" },
];
const [founder, admin, employee, owner, viewer] = actors;
// إسطبلي: النائب يشترك مع المدير الأساسي في هذه الأوامر المالية.
const onlyAdmin = new Set([
  "finance.setup", "finance.freeze-history", "expense.salary.settle-history",
  "finance.snapshot", "expense.start", "expense.delete", "expense.payment.void",
  "income.correct", "income.void", "stock.value",
]);
// D-128: بيانات الإسطبل والخدمات (P-064 وP-021 وP-022) صارت للموظف، وتصحيح الشراء وإلغاء الخدمة (P-053 وP-025) لما سجّله هو في يومه
// (شروطها في tests/d128-staff-permissions.test.ts)؛ كانت هنا لمالك الإسطبل ونائبه.

function allowed(actor: Actor, action: string) {
  if (actor.disabled) return false;
  if (action === "profile.save") return true;
  if (onlyAdmin.has(action)) return actor.role === "admin";
  return actor.role === "admin" || actor.role === "employee";
}

// نفس مولّد المحاكاة الأولى. لا تعتمد أي خطوة على ساعة الجهاز.
function random(seed: number) {
  let t = seed >>> 0;
  const next = () => {
    t += 0x6d2b79f5;
    let n = Math.imul(t ^ (t >>> 15), 1 | t);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: <T,>(rows: readonly T[]) => rows[Math.floor(next() * rows.length)] };
}
type Random = ReturnType<typeof random>;
const minute = 60_000;
const cents = (n: number) => Math.round(n * 100);
const activeReceipt = (r: Row) => !["pending", "void", "replaced"].includes(r.status);
const dayBefore = (day: string) => addFeedingDays(day, -1);
const scheduled = "consumeScheduledFeeding";

function advance(r: Random, ms: number) {
  const day = businessDay(new Date(ms).toISOString());
  const [year, month] = day.split("-").map(Number);
  const roll = r.next();
  const offset = r.pick([-1, 0, 1]) * minute;
  if (roll < 0.025) return Math.max(ms, Date.UTC(year, month, 1) - 180 * minute + offset);
  if (roll < 0.17) return Math.max(ms, Date.parse(day + "T21:00:00Z") + offset);
  return ms + r.pick([0, 1, 60, 180, 360, 720]) * minute;
}

function start(day: string): State {
  const s = emptyState();
  s.users = actors.map(a => ({ id: a.uid, displayName: a.displayName, role: a.role,
    // إسطبلي: المدير الأساسي يُعرف بحقل primary في عضويته (كان يُعرف ببريده).
    disabled: Boolean(a.disabled), email: a.uid + "@demo.example", ...(a.uid === founder.uid ? { primary: true } : {}) }));
  s.owners = [
    { id: "owner-a", displayName: "مالك أ" },
    { id: "owner-b", displayName: "مالك ب" },
  ];
  s.horses = s.owners.map((o, i) => ({
    id: "horse-" + i, name: "خيل " + i, ownerId: o.id, ownerName: o.displayName,
    status: i ? "boarding_breeding" : "boarding", entryDate: day, dueDate: day,
    paymentTiming: "start", boardingFee: 750, billingPolicy: "full_month", feeding: [],
  }));
  // إسطبلي (الجولة ٣١): «income.collect» متوقف (يبقى في قائمة العمليات ليُثبت أنه يُرفض دائمًا). سند قديم محفوظ كما كان يكتبه على
  // «خيل 1» (مفتاح الدورة، والموعد إلى الدورة التالية)، فتبقى السندات القديمة في البيانات القائمة مغطاة بكل الأوامر الأخرى.
  s.income = [{ id: "horse-1_" + day, horseId: "horse-1", horseName: "خيل 1", ownerId: "owner-b", ownerName: "مالك ب", amount: 750, boardingFee: 750,
    expenseShares: [], status: "collected", dueDate: day, collectedAt: day + "T09:00:00.000Z", month: Number(day.slice(5, 7)),
    year: Number(day.slice(0, 4)), createdAt: day + "T09:00:00.000Z", performedBy: "founder" }];
  s.horses[1].dueDate = nextMonth(day);
  s.mealTypes = [
    { id: "feed-a", name: "شعير", unit: "كيس", feedingUnit: "كغم", feedingUnitsPerPurchaseUnit: 10, currentStock: 0, pricePerUnit: 0, minThreshold: 1 },
    { id: "feed-empty", name: "تبن", unit: "كيس", currentStock: 0, pricePerUnit: 0, minThreshold: 0 },
  ];
  s.services = [
    { id: "pool", name: "سباحة", kind: "horse", billing: "per_use", unit: "session", price: 25, active: true },
    { id: "walker", name: "تمرين", kind: "horse", billing: "monthly", price: 60, active: true },
  ];
  return s;
}

export const actions = [
  "owner.save", "horse.save", "horse.checkout", "horse.restore",
  "meal.save", "stock.purchase", "stock.purchase.correct", "stock.reconcile", "stock.move",
  "feeding.skip", "meal.delete", scheduled, "stock.value",
  "expense.save", "expense.pay", "expense.payment.void", "expense.delete", "expense.start",
  "income.pay", "income.correct", "income.void", "income.collect",
  "service.save", "horse.services.save", "service.record", "service.record.cancel",
  "finance.rollover", "finance.snapshot", "finance.setup", "finance.freeze-history",
  "expense.salary.settle-history", "settings.save", "profile.save",
] as const;

function generate(action: string, s: State, r: Random, day: string, requestId: string, actor: Actor): Command {
  const month = day.slice(0, 7);
  const h = r.pick(s.horses.filter(h => h.status !== "archived")) ?? s.horses[0];
  const board = s.horses.filter(h => h.status !== "private" && h.previousStatus !== "private");
  const ride = r.pick(board.filter(h => h.status !== "archived")) ?? h;
  const meal = r.pick(s.mealTypes.filter(m => m.pricePerUnit > 0)) ?? s.mealTypes[0];
  const receipt = r.pick(s.income.filter(activeReceipt));
  const paying = (horse: Row) => {
    const account = horseAccount(s, horse, day);
    const current = account.items.filter(item => item.dueDate.slice(0, 7) === month);
    const balance = current.reduce((n, item) => n + cents(item.remaining), 0) / 100;
    return {
      paidAt: day, method: r.pick(["bank", "cash", "card", "other"]),
      paymentType: r.pick(["partial", "partial", "arrears", "monthly"]),
      periods: [month], amount: r.pick([0.01, 51.23, balance || 750, 2500]),
      expectedRevision: accountRevision(s, horse),
    };
  };
  const cost = { costMode: r.pick(["none", "price"]), unitPrice: 12.34 };
  const purchases = s.inventoryTransactions.filter(t => t.movementKind === "purchase");
  const send = (data: Command["data"] = {}, id?: string) => ({ action, requestId, id, data });
  switch (action) {
    case "owner.save":
      return send({ displayName: "مالك " + requestId, email: "owner@demo.example" }, r.pick([undefined, ...s.owners.map(o => o.id)]));
    case "horse.save": {
      const old = r.next() < 0.55 ? h : undefined;
      const status = old?.accountVersion ? old.status : r.pick(["boarding", "boarding_breeding", "private"]);
      const feeding = meal?.pricePerUnit > 0 ? [{
        mealTypeId: meal.id, quantity: r.pick([0.333, 1.5, 30]),
        ...r.pick([{ frequency: "daily" }, { frequency: "monthly", timesPerMonth: 1 },
          { frequency: "monthly", timesPerMonth: 1, schedule: [{ weekday: 1, ordinal: 1 }] }]),
      }] : [];
      return send({ ...old, name: old?.name ?? "خيل " + requestId,
        ownerId: old?.ownerId ?? r.pick(s.owners).id, status,
        entryDate: old?.entryDate ?? day, dueDate: old?.dueDate || day,
        boardingFee: r.pick([0, 333.33, 750, 901.234]), feeding,
        paymentTiming: r.pick(["start", "end"]), billingPolicy: r.pick(["per_day", "full_month"]),
      }, old?.id);
    }
    case "horse.checkout":
      return send({ exitDate: day, exitReason: r.pick(["death", "customer_request"]) }, h.id);
    case "horse.restore":
      return send({ entryDate: day }, r.pick(s.horses.filter(x => x.status === "archived"))?.id ?? h.id);
    case "meal.save":
      return send({ name: "علف " + requestId, unit: "كيس", feedingUnit: "كغم",
        feedingUnitsPerPurchaseUnit: 10, minThreshold: 1, currentStock: r.pick([0, 0, 3]), confirmSimilar: true });
    case "stock.purchase":
      return send({ amount: r.pick([0.5, 5, 20]), total: r.pick([19.99, 47, 101.34]), paidAt: day,
        method: "cash", supplier: "مورد تجريبي", invoiceNumber: requestId }, meal?.id);
    case "stock.purchase.correct": {
      const p = r.pick(purchases);
      return send({ expectedCorrectionId: p?.latestCorrectionId ?? p?.id, amount: r.pick([0.5, 5, 20]),
        total: r.pick([17, 100.23]), reason: "تعديل الفاتورة" }, p?.id);
    }
    case "stock.reconcile":
      return send({ actualQuantity: r.pick([0, 0.5, 6, 30]), activate: true, reason: "جرد", ...cost }, meal?.id);
    case "stock.move":
      return send({ amount: r.pick([0.25, 1, 9]), type: r.pick(["add", "remove"]), reason: "جرد", ...cost }, meal?.id);
    case "stock.value": {
      const batch = meal?.feedBatches?.find((b: Row) => b.unvalued && b.remaining > 0);
      return send({ batchId: batch?.id, expectedQuantity: batch?.remaining, total: 17.41, reason: "قيمة افتتاحية" }, meal?.id);
    }
    case "feeding.skip": {
      const horse = r.pick(s.horses.filter(x => x.status !== "archived" && x.feeding?.length)) ?? h;
      return send({ date: r.pick([day, dayBefore(day)]), mealTypeId: horse.feeding?.[0]?.mealTypeId, reason: "تخطي الوجبة" }, horse.id);
    }
    case "meal.delete":
      return send({}, r.pick(s.mealTypes.filter(x => x.currentStock === 0))?.id ?? meal?.id);
    case "expense.save": {
      const frequency = r.pick(["once", "daily", "weekly", "monthly"]);
      const horseIds = r.pick([[], [ride.id], [...new Set(board.map(x => x.id))]]);
      return send({ name: "مصروف " + requestId, frequency, cost: r.pick([20, 8.44, 100.127]),
        incurredAt: day, startMonth: month, horseIds, expenseCategory: frequency === "monthly" ? "salary" : "other",
        chargedTo: frequency === "once" && horseIds.length && ride.status !== "private" ? r.pick(["owner", "stable"]) : "stable" });
    }
    case "expense.pay": {
      const period = r.pick([month, month, dayBefore(month + "-01").slice(0, 7)]);
      const e = r.pick(monthState(s, period).expenses.filter(x => !x.stockTransactionId));
      const remaining = e ? cents(expensePlan(s, e, period) - expensePaid(s, e.id, period)) / 100 : 0;
      return send({ period, expectedRemaining: remaining, amount: r.pick([remaining, 0.01]), paidAt: day }, e?.id);
    }
    case "expense.payment.void":
      return send({ reason: "إلغاء السداد" }, r.pick(s.expensePayments.filter(p => !p.stockTransactionId && p.status !== "void"))?.id);
    case "expense.delete":
      return send({}, r.pick(s.expenses.filter(e => !e.stockTransactionId))?.id);
    case "expense.start":
      return send({ startDate: day, reason: "تصحيح البداية" }, r.pick(s.expenses.filter(e => e.frequency !== "once"))?.id);
    case "expense.salary.settle-history":
      return send({ through: month, reason: "سداد تاريخي" }, r.pick(s.expenses.filter(e => e.expenseCategory === "salary"))?.id);
    case "income.pay":
      return send(paying(ride), ride.id);
    case "income.correct":
    case "income.void": {
      const horse = s.horses.find(x => x.id === receipt?.horseId) ?? ride;
      return send({ ...paying(horse), paymentType: "partial", amount: (receipt?.amount ?? 1) / 2, reason: "تصحيح السند" }, receipt?.id);
    }
    case "income.collect":
      return send({ expectedDueDate: ride.dueDate, expectedAmount: bill(s, ride).amount }, ride.id);
    case "service.save":
      return send({ name: "خدمة " + requestId, kind: "horse", billing: r.pick(["monthly", "per_use"]), price: 25, unit: "session" });
    case "horse.services.save":
      return send({ services: r.pick([[], [{ serviceId: "walker", price: 60 }], [{ serviceId: "pool", price: 25 }, { serviceId: "walker", price: 55.55 }]]) }, ride.id);
    case "service.record":
      return send({ serviceId: "pool", horseId: ride.id, date: day, quantity: r.pick([1, 2, 3]), expectedUnitPrice: 25 });
    case "service.record.cancel": {
      const horse = r.pick(s.horses.filter(x => x.serviceCharges?.some((c: Row) => !c.cancelled))) ?? ride;
      return send({ chargeId: r.pick<Row>(horse.serviceCharges?.filter((c: Row) => !c.cancelled) ?? [])?.id, reason: "إلغاء الخدمة" }, horse.id);
    }
    case "finance.snapshot":
      return send({ month: r.pick([month, dayBefore(month + "-01").slice(0, 7)]) });
    case "finance.setup":
      return send({ expectedStartDate: board.map(h => h.entryDate).sort()[0] });
    case "settings.save":
      return send({ stableName: "إسطبل تجريبي " + requestId });
    case "profile.save":
      return send({ displayName: actor.displayName + " تجريبي" });
    default:
      return send();
  }
}

type Finding = { seed: number; step: number; action: string; now: string; actor: string; command: Command; detail: string };
type Counts = Record<string, number>;
export function operationStats() {
  return {
    scenarios: 0, steps: 0, attempts: {} as Counts, successes: {} as Counts, rejected: {} as Counts,
    actors: {} as Counts, variants: {} as Counts, replays: 0, feedingMovements: 0, closedMonths: 0,
    findings: {} as Record<string, { count: number; first: Finding }>,
  };
}
export type OperationStats = ReturnType<typeof operationStats>;
const bump = (counts: Counts, key: string) => { counts[key] = (counts[key] ?? 0) + 1; };

// أسعار الكيلو والكميات لها دقة مختلفة. المبالغ الإجمالية والدفعات بالهللة.
const moneyFields = /^(cost|total|amount|price|fee|boardingFee|advanceAmount|credit|paid|remaining|charged|outstanding|arrears|dueNow|upcoming|cashDelta)$/;
function inspectNumbers(value: unknown, path: string, field: string, report: (rule: string, detail: string) => void) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) report("رقم غير محدود", path + " = " + value);
    else if (moneyFields.test(field) &&
      !/^inventoryTransactions|\.inventoryTransactions\./.test(path) &&
      !path.includes(".feedBatches.") && value !== cents(value) / 100) {
      report("مبلغ غير مقرب للهللة", path + " = " + value);
    }
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) inspectNumbers(child, path ? path + "." + key : key, key, report);
  }
}

function check(previous: State, next: State, day: string, command: Command, report: (rule: string, detail: string) => void) {
  inspectNumbers(next, "", "", report);
  for (const a of [owner, viewer]) {
    const visible = visibleState(next, a);
    for (const key of ["horses", "income", "activities"] as const)
      if (visible[key].some(row => row.ownerId !== a.ownerRecordId)) report("بيانات مالك آخر ظاهرة", a.uid + " / " + key);
    for (const key of ["expenses", "expensePayments", "financialReports", "financialPeriods", "inventoryTransactions", "owners"] as const)
      if (visible[key].length) report("بيانات مالية أو داخلية ظاهرة", a.uid + " / " + key);
    if (!isDeepStrictEqual(visible.horses.map(h => h.id), next.horses.filter(h => h.ownerId === a.ownerRecordId).map(h => h.id)))
      report("خيول المالك المعروضة غير مطابقة", a.uid);
  }

  const periods = new Map(next.financialPeriods.map(p => [p.id, p]));
  for (const p of previous.financialPeriods.filter(p => p.closed))
    if (!isDeepStrictEqual(periods.get(p.id), p)) report("تغير شهر مغلق", p.id);
  const reports = new Map(next.financialReports.map(p => [p.id, p]));
  for (const old of previous.financialReports)
    if (!isDeepStrictEqual(reports.get(old.id), old)) report("تغير تقرير محفوظ", old.id);

  // بعد أي تغيّر في مصادر الحساب، تحقق من كشف كل خيل حتى لو كان مؤرشفاً.
  for (const horse of next.horses) {
    const account = horseAccount(next, horse, day);
    for (const item of account.items)
      if (item.paid < 0 || item.paid > item.amount || cents(item.paid) + cents(item.remaining) !== cents(item.amount))
        report("بند حساب غير متوازن", JSON.stringify(item));
    const paid = account.receipts.reduce((total, r) => total + cents(r.amount), 0);
    if (account.receipts.some(r => !activeReceipt(r)) || paid !== cents(account.paid))
      report("دفعة ملغاة أو مبلغ غير مطابق في كشف الحساب", horse.id);
    // الخيل الخاص (أو المؤرشف وكان خاصاً) لا بنود إيواء له، فتحصيلاته القديمة تبقى خارج الكشف عمداً.
    const privateHorse = horse.status === "private" || (horse.status === "archived" && horse.previousStatus === "private");
    if (!privateHorse && cents(account.paid) !== cents(account.charged) - cents(account.outstanding) + cents(account.credit))
      report("نقد محصل لا يطابق المسدد والرصيد الدائن", JSON.stringify({
        horse: horse.id, paid: account.paid, charged: account.charged, outstanding: account.outstanding, credit: account.credit,
      }));
    if (command.action === "income.void" && account.receipts.some(r => r.id === command.id))
      report("دفعة ملغاة بقيت في الكشف", horse.id);
  }

  const movements = new Map(next.inventoryTransactions.map(t => [t.id, t]));
  if (movements.size !== next.inventoryTransactions.length) report("حركة مخزون مكررة", command.requestId);
  // تصحيح فاتورة الشراء وحده يعيد تقييم حصص الاستهلاك الخام (حتى في شهر مقفل) حسب التصميم
  // (docs/مرجع-التشغيل/feed-batch-costs.md)؛ ملخصات الأشهر المقفلة والتقارير المحفوظة تُفحص أعلاه وتبقى مجمدة.
  for (const t of previous.inventoryTransactions.filter(t => t.movementKind === "feeding")) {
    const current = movements.get(t.id);
    if (command.action !== "stock.purchase.correct" && !isDeepStrictEqual(current, t))
      report("تغيرت تكلفة أو حركة استهلاك محفوظة", t.id);
  }
  for (const t of next.inventoryTransactions.slice(previous.inventoryTransactions.length))
    if (t.balance < 0 && !["feeding", "feeding_correction", "purchase"].includes(t.movementKind))
      report("رصيد سالب في حركة غير مسموحة", t.movementKind + " / " + t.balance);
  for (const meal of next.mealTypes) {
    if (!meal.feedBatches) continue;
    const sum = meal.feedBatches.reduce((n: number, b: Row) => n + b.remaining, 0);
    if (Math.abs(sum - Math.max(0, meal.currentStock)) > 1e-7)
      report("كمية الدفعات لا تطابق المخزون", meal.id + " / " + sum + " / " + meal.currentStock);
    const oldBatches = new Map<string, Row>((previous.mealTypes.find(m => m.id === meal.id)?.feedBatches ?? []).map((b: Row) => [b.id, b]));
    for (const b of meal.feedBatches) {
      if (!Number.isSafeInteger(b.valueCents) || !Number.isSafeInteger(b.remainingCents) ||
        b.remaining < 0 || b.remaining > b.quantity || b.remainingCents < 0 || b.remainingCents > b.valueCents)
        report("دفعة علف غير متوازنة", JSON.stringify(b));
      const old = oldBatches.get(b.id);
      if (old && b.valueCents !== old.valueCents && command.action !== "stock.purchase.correct")
        report("تغيرت القيمة الأصلية لدفعة علف", b.id);
    }
  }
}

// أخطاء التحقق الصريحة في المساعدات تستعمل Error أيضاً. أي استثناء آخر يُسجل مع موضعه.
function rejected(error: unknown) {
  if (!(error instanceof Error) || error.constructor !== Error) return false;
  const frame = error.stack?.split("\n", 2)[1] ?? "";
  return /\bat ensure\b/.test(frame) ||
    /\b(validateFeedingSchedule|addedStockValueCents)\b/.test(frame) ||
    (/\bcorrectFeedBatch\b/.test(frame) && /^(الكمية المصححة أقل|تصحيح الكمية يتعارض)/.test(error.message));
}

function errorDetail(error: unknown) {
  if (!(error instanceof Error)) return String(error);
  const frame = error.stack?.split("\n", 2)[1]?.replace(/data:[^ ]+/, "وحدة محمّلة بواسطة tsx");
  return [error.name + ": " + error.message, frame].filter(Boolean).join("\n");
}

export function runOperations(seed: number, steps: number, stats: OperationStats) {
  const r = random(seed);
  let ms = Date.UTC(2026, r.pick([0, 1, 3, 10]), r.pick([1, 14, 25, 28]), 20, 59);
  let state = start(businessDay(new Date(ms).toISOString()));
  const seen = new Set<string>();
  const done: { command: Command; actor: Actor }[] = [];
  stats.scenarios++;
  for (let step = 0; step < steps; step++) {
    if (step >= 5) ms = advance(r, ms);
    const now = new Date(ms).toISOString();
    const day = businessDay(now);
    const replay = step >= 5 && r.next() < 0.04 ? r.pick(done) : undefined;
    const action = replay?.command.action ?? (step < 5
      ? ["stock.purchase", "stock.reconcile", "horse.save", "finance.setup", "expense.save"][step]
      : r.pick(actions));
    const actor = replay?.actor ?? (step < 5 ? founder : r.next() < 0.28
      ? r.pick(actors)
      : onlyAdmin.has(action) ? r.pick([founder, admin]) : r.pick([founder, admin, employee]));
    const command = replay?.command ?? generate(action, state, r, day, "ops_" + seed + "_" + step, actor);
    if (step < 2) command.id = "feed-a";
    if (step === 0) Object.assign(command.data!, { amount: 5, total: 47 });
    if (step === 1) command.data!.actualQuantity = 5;
    if (step === 2) Object.assign(command.data!, {
      status: "boarding", boardingFee: 750, paymentTiming: "start",
      feeding: [{ mealTypeId: "feed-a", quantity: 1.5, frequency: "daily" }],
    });
    if (step === 4) Object.assign(command.data!, { frequency: "monthly", chargedTo: "stable", expenseCategory: "salary", cost: 100 });
    if (step >= 5 && !replay && action !== scheduled && r.next() < 0.12) {
      if (r.next() < 0.5) command.requestId = "!";
      else if (["horse.checkout", "feeding.skip", "service.record"].includes(action)) {
        const field = action === "horse.checkout" ? "exitDate" : "date";
        command.data![field] = r.pick(["2026-13-01", "تاريخ غير صالح", "2026-02-30"]);
      } else if (action === "income.pay") command.data!.expectedRevision = "نسخة قديمة";
      else if (command.id) command.id = "معرف-مفقود";
      else command.requestId = "!";
    }
    const report = (rule: string, detail: string) => {
      // سجل بداية المشكلة، حتى لا تُنسب القيمة الموروثة لكل أمر لاحق.
      const fingerprint = rule + " / " + detail.replace(/\.\d+\./g, ".*.");
      if (seen.has(fingerprint)) return;
      seen.add(fingerprint);
      const key = rule + " / " + action;
      stats.findings[key] ??= { count: 0, first: { seed, step, action, now, actor: actor.uid, command, detail } };
      stats.findings[key].count++;
    };
    stats.steps++;
    bump(stats.attempts, action);
    bump(stats.actors, actor.uid);
    let next: State;
    try {
      next = action === scheduled
        ? consumeScheduledFeeding(state, dayBefore(day), now)
        : applyCommand(state, actor, command, now);
    } catch (error) {
      if (replay || !rejected(error)) report(replay ? "إعادة طلب ناجح رُفضت" : "استثناء خارج التحقق", errorDetail(error));
      else bump(stats.rejected, action);
      continue;
    }
    bump(stats.successes, action);
    if (replay) {
      stats.replays++;
      if (!isDeepStrictEqual(state, next)) report("إعادة الطلب غيّرت الحالة", command.requestId);
    } else if (action !== scheduled) {
      if (!allowed(actor, action)) report("عملية بصلاحية غير مسموحة", actor.uid);
      done.push({ command, actor });
      const data = command.data ?? {};
      for (const key of ["frequency", "expenseCategory", "chargedTo", "status", "billingPolicy", "paymentType", "method", "exitReason"] as const)
        if (data[key]) bump(stats.variants, action + " / " + key + " / " + data[key]);
      if (data.feeding?.length) bump(stats.variants, "horse.save / تغذية / " + (data.feeding[0].schedule ? "جدول شهري" : data.feeding[0].frequency));
    }
    stats.feedingMovements += next.inventoryTransactions.slice(state.inventoryTransactions.length).filter(t => t.movementKind === "feeding").length;
    stats.closedMonths += next.financialPeriods.filter(p => p.closed).length - state.financialPeriods.filter(p => p.closed).length;
    try {
      check(state, next, day, command, report);
    } catch (error) {
      report("استثناء أثناء حساب القواعد", errorDetail(error));
    }
    state = next;
  }
}
