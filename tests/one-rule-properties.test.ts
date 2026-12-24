// إسطبلي (D-134، الحكمان 1 و2): تسلسل أوامر عشوائي ببذرة ثابتة على إسطبل من أكتوبر إلى يناير (الأشهر تُقفل لحالها)، وبعد كل أمر:
//  1. فتح كل شهر مقفل ثم إقفاله بلا تعديل لا يغيّر أي رقم في أي شهر. والمتراكم فيه (المتبقي، وقيمة المخزون، وعدد غير المسدد) لا يتغير إلا إن صُحّح شهر قبله بعد إقفاله.
//  2. مجموع الشهور = الحقيقة: الدفعات = السندات القائمة، والمشتريات = الفواتير الصحيحة، وتكلفة الصرف = تقييمها الحالي، وإيراد كل خيل = بنود كشفه.
// ومعهما ما يُبنى عليهما: معادلة المخزون، وعنوان الدفعات = مجموع قائمته، ومتبقي التقرير = البطاقة، ولا متراكم بالسالب.
// وكل أمر يعطي النتيجة نفسها بالمجموعات التي يقرؤها الخادم وحدها (operate-needs.ts).
// هنا عدد صغير. لتشغيل أكبر: ONE_RULE_SEEDS=400 ONE_RULE_FROM=1000 (وONE_RULE_FEED=1 لصرف تلقائي يومي).
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { consumeScheduledFeeding } from "../functions/src/feeding-stock";
import { expensePaid, expensePlan, financialSummary, monthMovement } from "../functions/src/finance";
import { monthState } from "../functions/src/month-state";
import { operationalFollowUp } from "../functions/src/follow-up";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { monthPurchases } from "../functions/src/purchase-correction";
import { monthReceipts } from "../functions/src/receipt-cash";
import { needs } from "../functions/src/operate-needs";
import { bookingPolicy } from "../functions/src/services";
import { horseMonthBalance } from "../src/owner-statement";

const SEEDS = Number(process.env.ONE_RULE_SEEDS || 24), FROM = Number(process.env.ONE_RULE_FROM || 1), FEED = !!process.env.ONE_RULE_FEED;
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
const sum = <T>(list: T[], of: (x: T) => number) => list.reduce((n, x) => n + of(x), 0);
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const nextMonth = (month: string) => addDays(month + "-28", 5).slice(0, 7);
const monthsTo = (last: string) => { const out: string[] = []; for (let m = "2026-08"; m <= last; m = nextMonth(m)) out.push(m); return out; };
/** mulberry32: التسلسل نفسه في كل تشغيل. */
function random(seed: number) {
  let t = seed >>> 0;
  const next = () => { t += 0x6d2b79f5; let n = Math.imul(t ^ (t >>> 15), 1 | t); n ^= n + Math.imul(n ^ (n >>> 7), 61 | n); return ((n ^ (n >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)] };
}
type Dice = ReturnType<typeof random>;

/** كل رقم في الشهر بمساره. الأصفار خارجها، وأثر الدفعات داخل بند التغذية (batchPortions) قيمتها الجارية لا رقم في التقرير. */
function numbers(x: any, path = "", out: Record<string, number> = {}) {
  if (typeof x === "number") { if (cents(x)) out[path] = x; }
  else if (Array.isArray(x)) x.forEach((v, i) => numbers(v, path + "/" + (v?.id || v?.key || v?.ownerId || v?.name || i), out));
  else if (x && typeof x === "object") for (const k of Object.keys(x)) if (k !== "batchPortions") numbers(x[k], path + "/" + k, out);
  return out;
}
/** أرقام متراكمة من كل ما قبل نهاية الشهر، لا من الشهر وحده. */
const CARRIED = /\/(outstanding|debtCount|unpaidExpenseCount|stockValue|openingStockValue|stockQuantities|boardingOutstanding|extrasOutstanding|openingOutstanding|advanceCredit|overdueCycles|previousOwners)\b/;
const without = (all: Record<string, Record<string, number>>, month: string) => ({ ...all, [month]: Object.fromEntries(Object.entries(all[month]).filter(([path]) => !CARRIED.test(path))) });
/** هل فُتح شهر قبل `p` للتعديل بعد إقفال `p`؟ */
const earlierEdited = (s: State, p: Row) => s.financialPeriods.some((x) => x.id < p.id && (!x.closed || (x.edits || []).some((e: Row) => e.at > String(p.reclosedAt || p.createdAt))));
/** الخادم يقرأ مجموعات الأمر وحدها ويكتب ما تغيّر منها. */
function served(state: State, c: any, instant: string) {
  const names = needs[c.action], pick = (from: State) => Object.fromEntries(names.map((name) => [name, (from as any)[name]]));
  return { ...state, ...pick(applyCommand({ ...emptyState(), ...pick(state) } as State, admin, c, instant)) } as State;
}
const reports = (s: State, months: string[], day: string) => Object.fromEntries(months.map((m) => { const f = financialSummary(s, m, day); return [m, numbers({ ...f, movement: monthMovement(s, m, f) })]; }));
/** ومعها توقع النقد ونظرة الشهر الجاري، وفيهما «أشهر سابقة». */
const everything = (s: State, months: string[], day: string) => ({ ...reports(s, months, day), "توقع النقد": numbers(operationalFollowUp(s, day).forecast), "نظرة الشهر": numbers(monthlyOverview(s, months.at(-1)!, day)) });

function checkSums(s: State, months: string[], day: string) {
  const f = Object.fromEntries(months.map((m) => [m, financialSummary(s, m, day)])), over = (of: (x: (typeof f)[string], m: string) => number) => sum(months, (m) => cents(of(f[m], m)));
  const same = (name: string, a: number, b: number) => assert.equal(a / 100, b / 100, name);
  same("الدفعات المستلمة = السندات القائمة", over((x) => x.collected), sum(s.income.filter((r) => r.status === "collected"), (r) => cents(r.amount)));
  same("مقبوض الزوار = دفعاتهم القائمة", over((x, m) => monthMovement(s, m, x).visitorCash), sum(s.visitorAccounts[0].payments.filter((p: Row) => !p.void), (p: Row) => cents(p.amount)));
  const bills = s.inventoryTransactions.filter((t) => t.movementKind === "purchase");
  for (const m of months) same(`مشتريات ${m} في التكلفة = فواتيرها`, cents(f[m].purchases), cents(f[m].invoicePurchases));
  same("المشتريات = الفواتير الصحيحة", over((x) => x.invoicePurchases), sum(bills, (t) => cents(s.inventoryTransactions.find((c) => c.id === t.latestCorrectionId)?.correctedTotal ?? t.total)));
  const returned = new Set(s.inventoryTransactions.flatMap((t) => t.reversalSources || []));
  same("تكلفة الصرف = تقييمها الحالي", over((x) => x.consumption.feed) + over((x) => x.consumption.manual), sum(s.inventoryTransactions, (t) => t.movementKind === "manual_issue" ? Number(t.batchCostCents || 0)
    : t.movementKind === "feeding" ? sum((t.breakdown as Row[]).filter((p) => !returned.has(`${t.id}:${p.horseId}`)), (p) => Number(p.batchCostCents || 0)) : 0));
  assert.deepEqual(operationalFollowUp(s, day).observations.filter((x) => /^(receipt_cash|payment_cash|payment_period|expense_cost)/.test(x.code)).map((x) => x.code), [], "كل سجل مالي مكتمل في التوقع");
  const last = months.at(-1)!, horizon = addDays(nextMonth(nextMonth(last)) + "-01", -1);
  for (const h of s.horses) {
    const claimed = horseAccount(s, h, horizon, horizon, ALL_OWNERS).items.filter((x) => x.month && x.month <= last);
    same(`إيراد «${h.name}» = بنود كشفه`, over((x) => { const row = x.horses.find((y) => y.id === h.id); return Number(row?.revenue || 0) + Number(row?.recoveredExpected || 0); }), sum(claimed, (x) => cents(x.amount)));
  }
  for (const m of months) {
    const x = f[m], receipts = monthReceipts(s, m);
    same(`عنوان دفعات ${m} = التقرير`, cents(receipts.total), cents(x.collected) + cents(monthMovement(s, m, x).visitorCash));
    same(`وقائمتها`, sum(receipts.owners, (r) => cents(r.amount)) + sum(receipts.visitors, (r) => r.cents), cents(receipts.total));
    const purchases = monthPurchases(s, m);
    same(`قائمة مشتريات ${m} = عنوانها`, sum(purchases.bills, (b) => cents(b.amount)) + sum(purchases.settlements, (t) => cents(t.cashDelta)), cents(x.invoicePurchases));
    for (const h of x.horses as Row[]) for (const key of ["outstanding", "boardingOutstanding", "extrasOutstanding", "openingOutstanding", "advanceCredit", "overdueCycles"]) assert.ok(h[key] >= 0, `${key} بالسالب: «${h.name}» ${m} = ${h[key]}`);
    assert.ok(x.unpaidExpenseCount >= 0, "عدد غير المسدد " + m);
    for (const h of s.horses) same(`متبقي «${h.name}» ${m}: التقرير = البطاقة`, cents(x.horses.find((y) => y.id === h.id)?.outstanding), cents(horseMonthBalance(s, h, m, day).total));
    // رصيد سالب يُسعَّر بآخر سعر يومًا بيوم، فيفرق هللات (موجود قبل D-134).
    if (x.openingStockValue !== null && x.stockValue !== null && !s.inventoryTransactions.some((t) => Number(t.balance) < 0))
      same(`معادلة مخزون ${m}`, cents(x.openingStockValue) + cents(x.invoicePurchases) + sum(x.stockAdjustments, (y) => cents(y.value)) - cents(x.consumption.feed) - cents(x.consumption.manual) - cents(x.consumption.countDifference), cents(x.stockValue));
  }
}
/** Firestore ترفض undefined في أي وثيقة. */
const holes = (x: any, path: string): string => x === undefined ? path : x && typeof x === "object" ? Object.keys(x).map((k) => holes(x[k], path + "/" + k)).find(Boolean) || "" : "";

/** أمر عشوائي مناسب للحالة، أو undefined لو لا محل له. الأوزان تُكثر ما يغيّر أشهرًا مقفلة. */
function command(s: State, r: Dice, day: string, n: number): { action: string; data: Row; id?: string } | undefined {
  // لا قبل أول شهر في الإسطبل: شهر لم يُحفظ له تقرير يبقى مفتوحًا، فتصحيحه تصحيح لشهر سابق ينتقل إلى المتراكم.
  const month = day.slice(0, 7), past = [addDays(day, -r.pick([0, 0, 1, 5, 20, 35])), "2026-10-01"].sort()[1], roll = r.next(), meal = s.mealTypes[0].id, [perUse, monthly, ride] = s.services;
  const horse = r.pick(s.horses), resident = r.pick(s.horses.filter((h) => h.status === "boarding")), revision = (id: string) => accountRevision(s, s.horses.find((h) => h.id === id)!);
  const receipt = r.pick(s.income.filter((x) => x.status === "collected")), bill = r.pick(s.inventoryTransactions.filter((t) => t.movementKind === "purchase"));
  const booking = (status: string) => r.pick(s.bookings.filter((b) => b.status === status && b.date < day && !b.feeWaiver)), recurring = r.pick(s.expenses.filter((e) => !e.stockTransactionId && e.frequency !== "once"));
  const month_ = (open: boolean) => r.pick(s.financialPeriods.filter((p) => open ? p.reopened && !p.closed : p.closed)), payment = r.pick(s.visitorAccounts[0].payments.filter((p: Row) => !p.void) as Row[]);
  const terms = (h: Row, more: Row | object = {}) => ({ name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: h.feeding || [], ...more });
  const list: [number, () => { action: string; data: any; id?: string } | false | undefined][] = [
    [13, () => ({ action: "income.pay", id: horse.id, data: { paymentType: "partial", periods: [], amount: r.pick([500, 1234.56, 3100]), paidAt: past, method: "cash", expectedRevision: revision(horse.id) } })],
    [7, () => receipt && { action: "income.void", id: receipt.id, data: { reason: "خطأ", expectedRevision: revision(receipt.horseId) } }],
    [6, () => receipt && { action: "income.correct", id: receipt.id, data: { paymentType: "partial", periods: [], amount: r.pick([700, receipt.amount]), paidAt: r.pick([String(receipt.collectedAt).slice(0, 10), past]), method: "bank", reason: "مبلغ", expectedRevision: revision(receipt.horseId) } }],
    [7, () => ({ action: "stock.purchase", id: meal, data: { amount: r.pick([5, 20]), total: r.pick([100, 247.35]), paidAt: past, method: "cash" } })],
    [10, () => bill && { action: "stock.purchase.correct", id: bill.id, data: { amount: r.pick([5, 18, 25]), total: r.pick([90, 210.1, 333]), reason: "فاتورة", expectedCorrectionId: bill.latestCorrectionId || bill.id } }],
    [6, () => ({ action: "stock.move", id: meal, data: { type: "remove", amount: r.pick([1, 2.5]), reason: "صرف" } })],
    [2, () => ({ action: "stock.move", id: r.pick(s.mealTypes).id, data: { type: "add", amount: 3, reason: "وُجد في المخزن", costMode: "price", unitPrice: r.pick([9, 12]) } })],
    [6, () => resident && { action: "service.record", data: { serviceId: perUse.id, horseId: resident.id, date: past, quantity: r.pick([1, 2]), expectedUnitPrice: 85.75 } }],
    [3, () => resident && { action: "horse.services.save", id: resident.id, data: { services: r.pick([[], [{ serviceId: monthly.id, price: r.pick([620, 310]), startDate: day }]]) } }],
    [5, () => resident && { action: "booking.create", data: { who: "owner", horseId: resident.id, serviceId: ride.id, date: addDays(day, r.pick([0, 1, 2])), time: r.pick(["13:00", "15:00", "17:00"]), acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(ride, 150, "owner").text } }],
    [6, () => { const b = booking("confirmed"); return b && { action: "booking.attendance", id: b.id, data: { attended: r.pick([true, false, false]) } }; }],
    [3, () => { const b = booking("no_show"); return b && { action: "booking.fee.waive", id: b.id, data: { reason: "عذر" } }; }],
    [4, () => resident && { action: "horse.checkout", id: resident.id, data: { exitDate: r.pick([day, month + "-01", past]), exitReason: "customer_request", ...r.pick([{}, { prepaidExit: "keep" }, { prepaidExit: "credit" }]) } }],
    [1, () => { const h = r.pick(s.horses.filter((x) => x.status === "archived")); return h && { action: "horse.restore", id: h.id, data: { entryDate: r.pick([day, past]) } }; }],
    [4, () => resident && { action: "horse.save", id: resident.id, data: terms(resident, { ownerId: r.pick(["o1", "o2", "o3"]), ownerTransfer: r.pick(["keep", "move"]) }) }],
    [2, () => resident && { action: "horse.save", id: resident.id, data: terms(resident, { name: resident.name + "٢", entryDate: r.pick([resident.entryDate, addDays(resident.entryDate, 3), addDays(resident.entryDate, -3)]), boardingFee: r.pick([resident.boardingFee, 1200]) }) }],
    [2, () => { const entry = r.pick([day, month + "-01", addDays(month + "-01", -20), "2026-10-05"]); return { action: "horse.save", data: terms({ name: "خيل " + n, ownerId: "o2", status: "boarding", entryDate: entry, dueDate: r.pick([entry, month + "-01"]), boardingFee: 1550.5, billingPolicy: r.pick(["per_day", "full_month"]), paymentTiming: "start" } as unknown as Row) }; }],
    [2, () => ({ action: "visitor.payment", id: "v", data: { amount: 100, method: "cash", paidAt: past } })],
    [2, () => payment && { action: "visitor.payment.void", id: "v", data: { paymentId: payment.id, reason: "خطأ" } }],
    [2, () => ({ action: "expense.save", data: { name: "كهرباء " + n, cost: r.pick([100, 333.33, 1000]), frequency: r.pick(["once", "monthly", "weekly"]), startMonth: r.pick([month, past.slice(0, 7)]), expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], incurredAt: past } })],
    [1, () => resident && { action: "expense.save", data: { name: "علاج " + n, cost: r.pick([120, 400.4]), frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [resident.id], incurredAt: r.pick([past, addDays(day, 3)]) } }],
    [1, () => recurring && { action: "expense.save", id: recurring.id, data: { ...recurring, cost: 450 } }],
    [1, () => recurring && { action: "expense.delete", id: recurring.id, data: {} }],
    [4, () => { const period = r.pick([month, past.slice(0, 7), addDays(month + "-01", -20).slice(0, 7)]), e = r.pick(monthState(s, period).expenses.filter((x) => !x.stockTransactionId && expensePlan(s, x, period) > expensePaid(s, x.id, period)));
      const left = e && Math.round((expensePlan(s, e, period) - expensePaid(s, e.id, period)) * 100) / 100; return e && { action: "expense.pay", id: e.id, data: { period, expectedRemaining: left, amount: r.pick([left, 50]), paidAt: past } }; }],
    [1, () => { const p = r.pick(s.expensePayments.filter((x) => !x.stockTransactionId && x.status !== "void")); return p && { action: "expense.payment.void", id: p.id, data: { reason: "خطأ" } }; }],
    [1, () => resident && { action: "horse.service.pause", id: resident.id, data: { serviceId: monthly.id, reason: "إصابة", from: day, to: addDays(day, 5), feeRule: r.pick(["full", "deduct"]) } }],
    [1, () => ({ action: "horse.save", data: { name: "ملك " + n, status: "private", entryDate: r.pick([day, addDays(month + "-01", -20)]), feeding: [] } })],
    [1, () => ({ action: "stock.reconcile", id: meal, data: { actualQuantity: r.pick([3, 10]), reason: "جرد", activate: true, costMode: "price", unitPrice: 11 } })],
    [7, () => { const p = month_(false); return p && { action: "finance.reopen", data: { month: p.id, reason: "تصحيح" } }; }],
    [4, () => { const p = month_(true); return p && { action: "finance.reclose", data: { month: p.id } }; }],
  ];
  let left = roll * sum(list, ([w]) => w);
  for (const [weight, make] of list) if ((left -= weight) < 0) return (make() || undefined) as any;
}
/** رفض الخادم نص عربي للمستخدم؛ وما عداه خطأ في الكود. */
const refusal = (e: unknown) => e instanceof Error && /[\u0600-\u06ff]/.test(e.message) && !(e instanceof TypeError);

type Counts = { steps: number; reopened: number; carried: number; done: Record<string, number> };
function play(seed: number, counts: Counts) {
  const r = random(seed), log: string[] = [], policy = r.pick(["per_day", "full_month"]);
  let day = "2026-10-01", n = 0;
  let s: State = { ...emptyState(), owners: [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }, { id: "o3", displayName: "ناصر" }] as any, settings: r.next() < 0.5 ? [{ id: "main", accountingStartDate: "2026-10-01", inventoryPurchasesFromExpenses: true }] as any : [],
    visitorAccounts: [{ id: "v", visitorId: "v", displayName: "ليان", charges: [{ id: "c1", kind: "session", name: "ركوب", amount: 900, date: "2026-10-05", createdAt: "2026-10-05T10:00:00Z" }], payments: [] }] as any };
  const apply = (state: State, action: string, data: Row | object, id?: string, hour = "09") => {
    const c = { action, ...(id ? { id } : {}), requestId: `p_${seed}_${String(++n).padStart(5, "0")}`, data: data as any }, instant = `${day}T${hour}:${String(n % 60).padStart(2, "0")}:00Z`;
    const next = applyCommand(state, admin, c, instant);
    const partial = served(state, c, instant) as any;
    for (const name of Object.keys(next)) if (name !== "activities" && JSON.stringify(partial[name]) !== JSON.stringify((next as any)[name])) assert.deepEqual(partial[name], (next as any)[name], `الخادم ببيانات «${action}» وحدها: ${name}`);
    return next;
  };
  const setup = (action: string, data: object, id?: string) => { s = apply(s, action, data, id); };
  setup("meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 });
  setup("meal.save", { name: "ملح", unit: "كيس", minThreshold: 1 });
  const meal = s.mealTypes[0].id, feeding = FEED ? [{ mealTypeId: meal, quantity: 0.25, frequency: "daily" }] : [];
  setup("stock.purchase", { amount: FEED ? 90 : 20, total: FEED ? 900 : 200, paidAt: day, method: "cash" }, meal);
  for (const name of ["برق", "ريح"]) setup("horse.save", { name, ownerId: r.pick(["o1", "o2"]), status: "boarding", entryDate: day, dueDate: day, boardingFee: r.pick([1000, 1550.5, 3100]), billingPolicy: policy, paymentTiming: r.pick(["start", "end"]), feeding });
  setup("service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 85.75 });
  setup("service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 });
  setup("service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 9, visitorPrice: 150, ownerFree: false, ownerPrice: 150, policy: { freeHours: 0, noShow: "full" } });
  if (FEED) setup("stock.reconcile", { actualQuantity: 90, reason: "تفعيل", activate: true, costMode: "price", unitPrice: 10 }, meal);
  while (day < "2027-01-20") {
    // وغياب نادر أكثر من شهر: شهران يُقفلان معًا.
    day = addDays(day, r.next() < 0.03 ? 40 : r.pick([1, 1, 2, 4, 6]));
    mock.timers.setTime(Date.parse(day + "T12:00:00Z"));
    for (let i = 0; i < 6; i++) s = consumeScheduledFeeding(s, addDays(day, -1), day + "T01:00:00Z");
    const next = command(s, r, day, n);
    if (!next) continue;
    try { s = apply(s, next.action, next.data, next.id, next.action === "booking.create" ? "05" : "09"); } catch (e) { if (!refusal(e)) throw e; continue; }
    log.push(`${day} ${next.action} ${JSON.stringify(next.data).slice(0, 160)}`);
    counts.steps++; counts.done[next.action] = (counts.done[next.action] || 0) + 1;
    const months = monthsTo(day.slice(0, 7));
    try {
      assert.equal(["financialPeriods", "inventoryTransactions", "expenses", "expensePayments", "horses", "income"].map((name) => holes((s as any)[name], name)).find(Boolean) || "", "", "قيمة غير معرّفة");
      checkSums(s, months, day);
      // الشهر المنقضي يُقفل مع أول أمر مالي بعده، والإقفال نفسه لا يغيّر رقمًا في تقرير.
      const saved = apply(s, "finance.rollover", {}, undefined, "14"), before = everything(saved, months, day);
      assert.deepEqual(reports(saved, months, day), reports(s, months, day), "الإقفال التلقائي");
      for (const p of saved.financialPeriods.filter((x) => x.closed)) {
        const open = apply(saved, "finance.reopen", { month: p.id, reason: "فحص" }, undefined, "15"), again = apply(open, "finance.reclose", { month: p.id }, undefined, "16");
        const now = everything(open, months, day), carried = earlierEdited(saved, p);
        assert.deepEqual(carried ? without(now, p.id) : now, carried ? without(before, p.id) : before, "فتح " + p.id);
        assert.deepEqual(everything(again, months, day), now, "إعادة إقفال " + p.id);
        if (carried) counts.carried++;
        counts.reopened++;
      }
    } catch (e) { throw new Error(`بذرة ${seed}، ${day}: ${(e as Error).message}\n${log.slice(-6).join("\n")}`, { cause: e }); }
  }
}
test(`الحكمان 1 و2 على ${SEEDS} تسلسلًا عشوائيًا بعد كل أمر`, (t) => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-01T12:00:00Z") });
  t.after(() => mock.timers.reset());
  const counts: Counts = { steps: 0, reopened: 0, carried: 0, done: {} };
  for (let seed = FROM; seed < FROM + SEEDS; seed++) play(seed, counts);
  t.diagnostic(`خطوات ${counts.steps}، وفتح شهر ثم إقفاله ${counts.reopened} مرة (${counts.carried} بعد تصحيح شهر قبله): ${JSON.stringify(counts.done)}`);
  assert.ok(counts.steps > SEEDS * 15 && counts.reopened > SEEDS * 10, "التسلسل يصل إلى أشهر مقفلة");
  for (const action of ["income.pay", "income.void", "income.correct", "stock.purchase", "stock.purchase.correct", "stock.move", "service.record", "booking.create", "booking.attendance", "horse.save", "horse.checkout", "expense.pay", "finance.reopen", "finance.reclose"])
    assert.ok(counts.done[action] > 0, action);
});
