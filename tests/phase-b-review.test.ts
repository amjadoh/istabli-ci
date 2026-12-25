// مراجعة المرحلة ب (أحكام ٢٥ ديسمبر، D-141): كل بند بمثاله وأرقامه.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { requestDeletion, stableOwes } from "../functions/src/account-deletion";
import { accountRevision, HIDDEN_CHARGE, hideSalaryNames } from "../functions/src/accounts";
import { applyCommand, emptyState, employeeLedger, employeeMonth, expenseHasSavedMonth, expenseStartLocked, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { expensePaid, expensePlan } from "../functions/src/finance";
import { monthState, withStaffMonths } from "../functions/src/month-state";
import { staffMonthsToLoad, unpaidExpenses, unpaidSavedMonths } from "../functions/src/unpaid-expenses";
import { afterClosing, inClosedMonth, openFromProblem } from "../functions/src/periods";
import { readFileSync } from "node:fs";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", TODAY = "2026-12-10", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "staff", role: "employee", displayName: "سالم" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string, a = admin) =>
  applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "prv_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const bill = (name: string, cost: number, extra: any = {}) => ({ name, cost, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], ...extra });
const idOf = (s: State, name: string) => s.expenses.find((e) => e.name === name)!.id;
const horseTerms = { name: "برق", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] };
const stable = () => applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] } as State, admin,
  { action: "horse.save", requestId: H, data: { ...horseTerms, ownerId: "fahd" } }, "2026-11-01T06:00:00Z");
const roll = (s: State) => run(s, "finance.rollover", {}, "2026-12-01");

// ---------- 2: اسم الراتب عند الموظف (P-047)
/** إيواء 3,000 و«راتب سايس برق» 150 على مالكه، ودفعة `amount`. */
function groom(amount: number) {
  let s = run(stable(), "expense.save", bill("راتب سايس برق", 150, { expenseCategory: "salary", frequency: "once", incurredAt: "2026-11-10", chargedTo: "owner", allocationScope: "selected", horseIds: [H] }), "2026-11-10");
  if (amount) s = run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: "2026-11-12", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "2026-11-12", H);
  return s;
}
/** كل ما يقرؤه الموظف: من الخادم (كشف التشغيل والشهر)، ومن القاعدة مباشرة (الخيل وفترات الملاك والنشاط). */
const readable = (s: State) => ({ ledger: employeeLedger(s), months: s.financialPeriods.map((p) => employeeMonth(p, s.expensePayments)), horses: s.horses, ownerPeriods: s.ownerPeriods, activities: s.activities });
test("2: دفعة 3,150 تغطي راتبًا محمّلًا على الخيل: لا يصل اسمه للموظف من أي مسار، ومبلغه 150 باقٍ", () => {
  const s = roll(groom(3150)), seen = readable(s);
  assert.doesNotMatch(JSON.stringify(seen), /راتب/);
  assert.deepEqual([seen.ledger.income[0].expenseShares, seen.months[0]!.basis.income[0].expenseShares].map((x) => x.map((y: Row) => [y.name, y.amount])), [[[HIDDEN_CHARGE, 150]], [[HIDDEN_CHARGE, 150]]]);
});
test("2: نقل الملكية والمبلغ على السابق: بلا اسم الراتب في فترات الملاك والنشاط", () => {
  const s = run(groom(0), "horse.save", { ...groom(0).horses[0], ownerId: "saad", ownerTransfer: "keep" }, "2026-11-20", H);
  assert.equal(s.ownerPeriods[0].periods[0].items.find((x: Row) => x.kind === "expense").name, HIDDEN_CHARGE);
  assert.ok(s.activities.some((x) => x.items?.some((y: Row) => y.amount === 150)), "كشف المالك السابق في سجل النشاط");
  assert.doesNotMatch(JSON.stringify(readable(s)), /راتب/);
});
test("2: سند حُفظ قبل التعمية: يُعرف الراتب من وثيقته، ومن اسمه إن لم تصل", () => {
  const receipt = (expenseId: string, name: string) => ({ id: "r", allocations: [{ id: "expense_" + expenseId, expenseId, name, amount: 150 }], expenseShares: [{ expenseId, name, amount: 150 }] });
  const salary = [{ id: "e1", name: "محمد السايس", expenseCategory: "salary" }, { id: "e2", name: "بيطري", expenseCategory: "other" }];
  const names = (rows: Row[]) => rows.map((r) => [r.allocations[0].name, r.expenseShares[0].name]);
  assert.deepEqual(names(hideSalaryNames([receipt("e1", "محمد السايس"), receipt("e2", "بيطري"), receipt("e9", "راتب سايس برق")], salary)), [[HIDDEN_CHARGE, HIDDEN_CHARGE], ["بيطري", "بيطري"], [HIDDEN_CHARGE, HIDDEN_CHARGE]]);
});

// ---------- 1: حذف الحساب وفاتورة آجلة صُحّحت بعد إقفال شهرها
/** قاعدة وهمية لإسطبل واحد مالكه `boss`، بمجموعاته كما في `s`. */
function database(s: State) {
  const doc = (path: string, data: any) => ({ id: path.split("/").at(-1)!, exists: data !== undefined, ref: { path }, data: () => data, get: (k: string) => data?.[k] });
  const rows = (path: string): Row[] => { const name = path.split("/").at(-1)!; return path.startsWith("stables/stable-a/") && path.split("/").length === 3 ? name === "users" ? [{ id: "boss", uid: "boss", role: "admin", primary: true }] : ((s as any)[name === "incomes" ? "income" : name] || []) : path === "users/boss/memberships" ? [{ id: "stable-a" }] : []; };
  const query = (path: string): any => ({ path, query: true, where: () => ({ path: "none", query: true, select: () => ({ path: "none", query: true }) }), select: () => query(path), limit: () => query(path), orderBy: () => query(path), startAfter: () => query(path), doc: (id: string) => ref(path + "/" + id) });
  const ref = (path: string): any => ({ path, collection: (name: string) => query(path + "/" + name) });
  const tx = { get: async (x: any) => { if (x.query) { const docs = rows(x.path).map(({ id, ...data }) => doc(x.path + "/" + id, data)); return { docs, size: docs.length, empty: !docs.length }; }
    const parent = x.path.split("/").slice(0, -1).join("/"), row = rows(parent).find((r) => r.id === x.path.split("/").at(-1)); return doc(x.path, x.path === "stables/stable-a" ? { name: "الواحة" } : row); }, set() {}, update() {}, delete() {} };
  return { doc: ref, collection: query, collectionGroup: () => ({ where: () => ({ path: "none", query: true, select: () => ({ path: "none", query: true }) }) }), runTransaction: (fn: any) => fn(tx) } as any;
}
test("1: حذف الحساب يحسب الفاتورة الآجلة بإجماليها الصحيح: 150 سُدّد منها 100 يُرفض، و80 سُدّدت و100 سُدّدت يُقبلان", async () => {
  const outcome = async (total: number, paid: number) => {
    let s = run(emptyState(), "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-11-02"); const meal = s.mealTypes[0].id;
    s = roll(run(s, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-11-05", payment: "later", supplier: "المزرعة" }, "2026-11-05", meal));
    const buy = s.inventoryTransactions.find((t) => t.movementKind === "purchase")!;
    if (total !== 100) s = run(s, "stock.purchase.correct", { amount: 10, total, reason: "فاتورة", expectedCorrectionId: buy.id }, "2026-12-02", buy.id);
    s = run(s, "expense.pay", { period: NOV, amount: paid, expectedRemaining: total, paidAt: "2026-12-03" }, "2026-12-03", buy.expenseId);
    try { await requestDeletion(database(s), "boss", "boss@example.test", "حذف", { "stable-a": "الواحة" }); return "قُبل"; } catch (e) { return (e as Error).message; }
  };
  assert.match(await outcome(150, 100), /يوجد مبلغ مستحق/);
  assert.equal(await outcome(80, 80), "قُبل"); assert.equal(await outcome(100, 100), "قُبل");
});

// ---------- 5 إلى 8: تعديل المصروف المتكرر وشهر مفتوح للتعديل
/** كهرباء 800 من نوفمبر، أُقفل نوفمبر ثم فُتح للتعديل. */
const opened = (first: any = bill("كهرباء", 800), before = (s: State) => s) => run(roll(before(run(emptyState(), "expense.save", first, "2026-11-02"))), "finance.reopen", { month: NOV, reason: "فاتورة" }, "2026-12-05");
const plans = (s: State) => [NOV, DEC].map((m) => expensePlan(s, s.expenses[0], m));
const save = (s: State, data: any, a = admin) => run(s, "expense.save", data, "2026-12-08", s.expenses[0].id, a);
const only = (s: State, cost: number) => save(s, { monthScope: "month", month: NOV, cost });
const pay = (s: State, amount: number, left: number, period = NOV) => run(s, "expense.pay", { amount, paidAt: "2026-12-08", period, expectedRemaining: left }, "2026-12-08", s.expenses[0].id);
test("5: سُدّدت 800 كاملة ثم «نوفمبر وحده» 1,200: مرفوض، والشهران كما هما", () => {
  const paid = pay(opened(), 800, 800);
  for (const cost of [400, 1200]) assert.throws(() => only(paid, cost), /مرتبط بسداد/);
  assert.deepEqual(plans(paid), [800, 800]);
});
test("6: «نوفمبر وحده» 850 يبقى بعد تعديل ديسمبر إلى 1,100، وبعد إعادة الإقفال والفتح، ويتغير باختيار الشهر نفسه", () => {
  const s = only(opened(), 850), later = save(s, bill("كهرباء", 1100));
  assert.deepEqual([plans(s), plans(later)], [[850, 800], [850, 1100]]);
  const again = run(run(later, "finance.reclose", { month: NOV }, "2026-12-09"), "finance.reopen", { month: NOV, reason: "ثانية" }, "2026-12-09");
  assert.deepEqual([plans(save(again, bill("كهرباء", 1300))), plans(only(again, 900))], [[850, 1300], [900, 1100]]);
});
test("7: بداية من نصف الشهر تبقى: تغيير الاسم لا يغيّر مبلغًا، و«من الآن» 930 من 5 ديسمبر = 810", () => {
  const start = (s: State, day: string, at: string) => run(s, "expense.start", { startDate: day, reason: "تركيب" }, at, s.expenses[0].id);
  // 800 شهريًا من 16 نوفمبر: 15 يومًا من 30 = 400.
  const half = start(run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02"), "2026-11-16", "2026-11-20");
  const renamed = run(half, "expense.save", { ...half.expenses[0], name: "كهرباء الحظيرة" }, "2026-11-21", half.expenses[0].id, staff);
  assert.deepEqual([plans(half), plans(renamed), renamed.expenses[0].name, renamed.expenses[0].accrualHistory.length], [[400, 800], [400, 800], "كهرباء الحظيرة", 1]);
  // 930 تبدأ 5 ديسمبر: 27 يومًا من 31 = 810.
  const dec = start(run(emptyState(), "expense.save", bill("إنترنت", 800, { startMonth: DEC }), "2026-12-02"), "2026-12-05", "2026-12-06");
  assert.equal(expensePlan(save(dec, { ...dec.expenses[0], cost: 930, monthScope: "now" }), dec.expenses[0], DEC), 810);
});
test("7: بداية تغيّر شهرًا عليه سداد مرفوضة ويختفي زرها، وشهر مقفل أو اختير وحده لا يمنع", () => {
  const start = (s: State) => run(s, "expense.start", { startDate: "2026-12-01", reason: "من ديسمبر" }, "2026-12-09", s.expenses[0].id), locked = (s: State) => expenseStartLocked(s, s.expenses[0]);
  const paid = pay(opened(), 800, 800);
  assert.throws(() => start(paid), /ألغِ السداد أولًا/); assert.equal(locked(paid), true);
  const alone = pay(only(opened(), 850), 850, 850), moved = start(alone);
  assert.deepEqual([locked(alone), plans(moved), expensePaid(moved, moved.expenses[0].id, NOV)], [false, [850, 800], 850]);
  const shut = pay(roll(run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02")), 800, 800);
  assert.deepEqual([locked(shut), plans(start(shut))], [false, [800, 800]]);
});
test("8: متكرر له شهر محفوظ: لا يصير راتبًا ولا لمرة واحدة ولا بتكرار آخر، والشهر يبقى باسمه", () => {
  const s = opened(), salary = opened(bill("راتب العامل", 800, { expenseCategory: "salary" }));
  for (const [x, data] of [[s, bill("راتب العامل", 2400, { expenseCategory: "salary" })], [s, bill("كهرباء", 200, { frequency: "weekly" })], [salary, bill("صيانة", 600, { frequency: "once", startMonth: "", incurredAt: "2026-11-06" })], [salary, bill("تشغيل", 800)]] as const)
    for (const scope of [{}, { monthScope: "now" }]) assert.throws(() => save(x, { ...data, ...scope }), /احذف هذا المصروف وسجّل مصروفًا جديدًا/);
  assert.deepEqual([expenseHasSavedMonth(s, s.expenses[0].id), expenseHasSavedMonth(run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02"), "x")], [true, false]);
  const named = save(s, { ...bill("كهرباء ومولد", 1000), monthScope: "now" }), name = (x: State, a: Actor) => visibleState(x, a).staffMonths?.find((p) => p.id === NOV)?.basis.expenses[0].name;
  assert.deepEqual([named.expenses[0].name, name(named, staff), plans(named)], ["كهرباء ومولد", "كهرباء", [800, 1000]]);
  assert.deepEqual([monthState(named, NOV).expenses[0].name, unpaidExpenses(named, DEC).map((r) => [r.name, r.period, r.remaining])], ["كهرباء", [["كهرباء", NOV, 800], ["كهرباء ومولد", DEC, 1000]]]);
  // وتغيير الاسم وحده من ديسمبر لا يُدخل مبلغ اليوم في نوفمبر المفتوح.
  const shut = roll(run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02")), raised = run(save(shut, bill("كهرباء", 1000)), "finance.reopen", { month: NOV, reason: "فاتورة" }, "2026-12-08");
  assert.deepEqual([plans(raised), plans(save(raised, bill("كهرباء ومولد", 1000)))], [[800, 1000], [800, 1000]]);
});
test("5 إلى 8 في الشاشة: زر البداية والخانتان بشرط الخادم", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /locked = start && expenseStartLocked\(s, e\);[\s\S]*\{start && !locked && <ExpenseStartButton[\s\S]*\{locked && <p className="muted small">\{message\("accrualStartPaid"\)\}<\/p>\}/);
  assert.match(app, /hintFor: stockPurchaseHint,\s*\.\.\.fixedKind\(e\)/); assert.match(app, /name: "frequency"[^\n]*\.\.\.fixedKind\(e\)/);
});

// ---------- 3 و4 و11 و15: أشهر الموظف
/** ما يصل للموظف من الخادم فعلًا: كشف المصروفات، ثم كل شهر يطلبه التطبيق. */
async function phone(t: any, s: State) {
  process.env.GCLOUD_PROJECT = "demo-stables"; process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  const { ensureProfile } = await import("../functions/src/index"), db = getFirestore(), fake = database(s), email = "staff@example.test";
  const member = { email, role: "employee", disabled: false, membershipApproved: true };
  t.mock.method(getAuth(), "getUser", async () => ({ uid: "staff", email, emailVerified: true, providerData: [{ providerId: "google.com" }] }));
  t.mock.method(db, "doc", fake.doc); t.mock.method(db, "collection", (path: string) => { const all = fake.collection(path); return { ...all, where: (field: string, _op: string, value: unknown) => ({ ...all, only: (r: Row) => r[field] === value, select: () => ({ ...all, only: (r: Row) => r[field] === value }) }) }; });
  t.mock.method(db, "runTransaction", (fn: any) => fake.runTransaction((tx: any) => fn({ ...tx, get: async (x: any) => { if (x.path === "stables/stable-a/users/staff") return { exists: true, data: () => member }; const got = await tx.get(x); if (!x.only) return got; const docs = got.docs.filter((d: any) => x.only(d.data())); return { ...got, docs, size: docs.length }; } })));
  const call = (data: object) => ensureProfile.run({ auth: { uid: "staff", token: { auth_time: Math.floor(Date.now() / 1000), email_verified: true, firebase: { sign_in_provider: "google.com" } } }, data: { stableId: "stable-a", ...data } } as any) as any;
  const ledger = await call({ view: "employeeLedger" }), asked: string[] = [];
  let mine: State = visibleState({ ...s, financialPeriods: [], staffMonths: [], ...ledger }, staff);
  const show = async (month: string) => { asked.push(month); const { saved } = await call({ view: "employeeMonth", month }); mine = { ...mine, staffMonths: [...mine.staffMonths!, saved || { id: month }] }; };
  for (const month of staffMonthsToLoad(mine, DEC)) await show(month);
  return { ledger, asked, show, state: () => withStaffMonths(mine), rows: () => unpaidExpenses(mine, DEC).map((r) => [r.name, r.period, r.remaining]) };
}
const rowsOf = (s: State) => unpaidExpenses(s, DEC).map((r) => [r.name, r.period, r.remaining]);
const november = () => roll(run(run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02"), "expense.save", bill("راتب سالم", 2500, { expenseCategory: "salary" }), "2026-11-02"));
test("3: كهرباء 800 حُذفت بعد إقفال نوفمبر، أو صارت 500 وسُدّد من نوفمبر 500: الموظف يرى 800 و300 كمالك الإسطبل", async (t) => {
  const s = november(), id = idOf(s, "كهرباء"), gone = run(s, "expense.delete", {}, "2026-12-03", id);
  const cut = run(run(s, "expense.save", bill("كهرباء", 500), "2026-12-03", id), "expense.pay", { amount: 500, paidAt: "2026-12-04", period: NOV, expectedRemaining: 800 }, "2026-12-04", id);
  for (const [x, want] of [[gone, [["كهرباء", NOV, 800]]], [cut, [["كهرباء", NOV, 300], ["كهرباء", DEC, 500]]]] as const) {
    const p = await phone(t, x);
    assert.deepEqual([p.ledger.unpaidMonths, p.asked, p.rows()], [[NOV], [NOV], want]);
    assert.deepEqual(rowsOf(x).filter(([name]) => name !== "راتب سالم"), want);
    assert.doesNotMatch(JSON.stringify([p.ledger, p.state().financialPeriods]), /راتب|2500/);
  }
  // نوفمبر عليه راتب وحده: لا يُذكر للموظف.
  const done = run(gone, "expense.pay", { amount: 800, paidAt: "2026-12-04", period: NOV, expectedRemaining: 800 }, "2026-12-04", id);
  assert.deepEqual([unpaidSavedMonths(done, DEC), rowsOf(done).map((r) => r[0])], [[], ["راتب سالم", "راتب سالم"]]);
});
test("4: سداد 300 من مصروف حُذف بعد الإقفال: المدفوع 300 والباقي 500 عند الموظف، ويسدد الباقي", async (t) => {
  const s = november(), id = idOf(s, "كهرباء"), pay = (x: State, amount: number, left: number) => run(x, "expense.pay", { amount, paidAt: TODAY, period: NOV, expectedRemaining: left }, TODAY, id, staff);
  const part = pay(run(s, "expense.delete", {}, "2026-12-03", id), 300, 800), p = await phone(t, part);
  assert.deepEqual([expensePaid(p.state(), id, NOV), p.rows()], [300, [["كهرباء", NOV, 500]]]);
  assert.deepEqual(unpaidSavedMonths(pay(part, 500, 500), DEC), []);
  // وسداد الراتب لا يصل معه.
  const wages = run(part, "expense.pay", { amount: 2500, paidAt: TODAY, period: NOV, expectedRemaining: 2500 }, TODAY, idOf(part, "راتب سالم"));
  assert.deepEqual(employeeMonth(wages.financialPeriods.find((x) => x.id === NOV), wages.expensePayments)!.payments.map((x: Row) => x.amount), [300]);
});
test("11: رد فارغ لشهر انقضى يُعاد طلبه عند فتح شهر أو صفحة", () => {
  const service = readFileSync("src/service.ts", "utf8"), app = readFileSync("src/App.tsx", "utf8");
  assert.match(service, /data\.saved \|\| \{ id: month, unsettled: true \}/); assert.match(service, /if \(p\.unsettled\) void loadStaffMonth\(String\(p\.id\)\)/);
  assert.match(app, /recheckStaffMonths\(\); \}, \[month, tab\]\);/);
});
test("15: تعذّر شهر: ما وصل يظهر بلا مجموع ولا عدد، ومعه «إعادة المحاولة»", async () => {
  const { UnpaidExpenses, UnpaidLink } = await import("../src/follow-up-ui");
  const rows = [{ expenseId: "e", name: "كهرباء", period: DEC, planned: 1000, paid: 0, remaining: 1000, historical: false }];
  let retried = 0;
  const page = screen(UnpaidExpenses, { rows, admin: false, onPay: () => {}, onAll: () => {}, incomplete: "تعذّر الاتصال", onRetry: () => { retried++; } });
  assert.match(page.text(), /لم يكتمل التحميل تعذّر الاتصال/); assert.match(page.text(), /كهرباء 1,000\.00/); assert.doesNotMatch(page.text(), /غير مسدد/);
  await page.press("إعادة المحاولة"); assert.equal(retried, 1);
  assert.deepEqual(screen(UnpaidLink, { rows, admin: false, onOpen: () => {}, incomplete: true }).buttons(), ["مصروفات لم تُسدَّد لم يكتمل التحميل"]);
  assert.deepEqual(screen(UnpaidLink, { rows, admin: false, onOpen: () => {} }).buttons(), ["مصروفات لم تُسدَّد 1"]);
});

// ---------- 9 و10 و12 و16: الأصناف المؤرشفة، والمصروف لمرة واحدة، والأزرار
/** شعير: 10 أكياس بـ100 (آجلًا إن طُلب)، صُرفت كلها وحُذف. */
function archived(later = false) {
  let s = run(emptyState(), "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, "2026-12-01"); const id = s.mealTypes[0].id;
  s = run(s, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-12-02", ...(later ? { payment: "later", supplier: "المزرعة" } : { method: "cash" }) }, "2026-12-02", id);
  return { id, buy: s.inventoryTransactions.at(-1)!.id, s: run(run(s, "stock.move", { type: "remove", amount: 10, reason: "صرف" }, "2026-12-03", id), "meal.delete", {}, "2026-12-04", id) };
}
test("9: «شراء شعير» كمصروف تشغيل بعد حذف الصنف مرفوض: الفاتورة 100 مرة واحدة", () => {
  const { s } = archived(true);
  for (const name of ["شراء شعير", "شعير"]) assert.throws(() => run(s, "expense.save", bill(name, 100, { frequency: "once", startMonth: "", incurredAt: "2026-12-02" }), "2026-12-05"), /يسجل من مشتريات المخزون/);
  assert.deepEqual(rowsOf(s).map((r) => r[2]), [100]);
});
test("10: إعادة التسجيل بالاسم والوحدة تعيد المعرّف نفسه، فتصحيح الشراء القديم لا يصنع صنفين", () => {
  const { s, id, buy } = archived();
  let x = run(s, "meal.save", { name: " شعير", unit: "كيس", minThreshold: 2 }, "2026-12-05");
  assert.deepEqual([x.mealTypes.length, x.mealTypes[0].id, x.activities.at(-1)!.itemName], [1, id, "شعير"]);
  x = run(x, "stock.purchase", { amount: 5, total: 125, paidAt: "2026-12-06", method: "cash" }, "2026-12-06", id);
  x = run(x, "stock.purchase.correct", { amount: 12, total: 120, reason: "فاتورة", expectedCorrectionId: buy }, "2026-12-07", buy);
  assert.deepEqual(x.mealTypes.map((m) => [m.name, m.currentStock]), [["شعير", 7]]);
  // وتسمية صنف آخر باسمه مرفوضة: كان التصحيح بعدها يُظهر صنفين باسم واحد.
  const two = run(s, "meal.save", { name: "برسيم", unit: "كيس", minThreshold: 1 }, "2026-12-05"), other = two.mealTypes.find((m) => m.name === "برسيم")!;
  assert.throws(() => run(two, "meal.save", { ...other, name: "شعير" }, "2026-12-06", other.id), /اسم صنف محذوف/);
});
test("12: فاتورة 400 بتاريخ 15 نوفمبر سُجّلت من ديسمبر، وفاتورة من 2016: تُعدّان وتمنعان حذف الحساب", () => {
  const books = (day: string) => ({ ...emptyState(), settings: [{ id: "main", accountingStartDate: day }] }) as State, once = (day: string) => bill("صيانة", 400, { frequency: "once", startMonth: DEC, incurredAt: day });
  const late = run(books("2026-09-01"), "expense.save", once("2026-11-15"), TODAY), ancient = run(books("2016-01-01"), "expense.save", once("2016-12-01"), TODAY);
  assert.deepEqual([late.expenses[0].startMonth, rowsOf(late), stableOwes(late, TODAY)], ["", [["صيانة", NOV, 400]], true]);
  assert.deepEqual([rowsOf(ancient), stableOwes(ancient, TODAY)], [[["صيانة", "2016-12", 400]], true]);
  // وسجل حُفظ قبل الإصلاح بشهر بداية لاحق.
  const old = { ...late, expenses: [{ ...late.expenses[0], startMonth: DEC }] };
  assert.deepEqual([expensePlan(old, old.expenses[0], NOV), expensePlan(old, old.expenses[0], DEC)], [400, 0]);
  // 130 شهرًا من متكرر 10: لا يسقط منها شهر.
  assert.equal(unpaidExpenses(run(books("2016-03-01"), "expense.save", bill("اشتراك", 10, { startMonth: "2016-03" }), TODAY), DEC).length, 130);
});
test("16: أول ديسمبر قبل الإقفال: سداد 29 نوفمبر لا يُلغى، والزر يعرف ذلك كالخادم", () => {
  let s = run(emptyState(), "expense.save", bill("كهرباء", 800), "2026-11-02");
  s = run(s, "expense.pay", { amount: 800, paidAt: "2026-11-29", period: NOV, expectedRemaining: 800 }, "2026-11-29", s.expenses[0].id);
  const undo = (at: string) => run(s, "expense.payment.void", { reason: "خطأ" }, at, s.expensePayments[0].id), locked = (at: string) => inClosedMonth(afterClosing(s, at), "2026-11-29");
  assert.deepEqual([locked("2026-11-30"), locked("2026-12-01"), inClosedMonth(s, "2026-11-29")], [false, true, false]);
  assert.equal(undo("2026-11-30").expensePayments[0].status, "void"); assert.throws(() => undo("2026-12-01"), /محفوظ ومقفل/);
  assert.equal(openFromProblem(afterClosing(s, "2026-12-01"), "2026-11-15") !== "", true);
  // شهر فُتح للتعديل يبقى مفتوحًا، وشهران انقضيا يُقفلان.
  const ids = (x: State) => x.financialPeriods.filter((p) => p.closed).map((p) => p.id).sort();
  assert.deepEqual(ids(afterClosing(s, "2027-02-01")), [NOV, DEC, "2027-01"]); assert.deepEqual(ids(run(s, "finance.rollover", {}, "2027-02-01")), [NOV, DEC, "2027-01"]);
  const open = opened(); assert.equal(inClosedMonth(afterClosing(open, TODAY), NOV), false);
});
test("16: إضافة أو جرد لصنف مؤرشف مرفوض، ويبقى الشراء وتصحيحه", () => {
  const { s, id, buy } = archived();
  for (const a of [admin, staff]) {
    assert.throws(() => run(s, "stock.move", { type: "add", amount: 2, reason: "وُجد" }, "2026-12-05", id, a), /حُذف هذا الصنف/);
    assert.throws(() => run(s, "stock.reconcile", { actualQuantity: 2, reason: "جرد", activate: true }, "2026-12-05", id, a), /حُذف هذا الصنف/);
  }
  assert.equal(run(s, "stock.purchase", { amount: 1, total: 10, paidAt: "2026-12-05", method: "cash" }, "2026-12-05", id).mealTypes[0].currentStock, 1);
  assert.equal(run(s, "stock.purchase.correct", { amount: 12, total: 120, reason: "فاتورة", expectedCorrectionId: buy }, "2026-12-05", buy).mealTypes[0].currentStock, 2);
});
test("16: وجبة بلا موعد متبقٍ: لا زر، ومكانه السبب", () => {
  assert.match(readFileSync("src/App.tsx", "utf8"), /skipDates\(h,meal\)\.length \? <button[^\n]*skipFeeding\(h,meal\)[^\n]*: <p className="muted small">\{message\("noMealToSkip"\)\}/);
});

// ---------- 13: الدفتر المستقل من نص القاعدة، لا من رقم التطبيق
test("13: غير المسدد في الدفتر: بلا بداية يُحسب من بداية الحسابات وإلا شهر تسجيله، وفاتورة المورد في شهرها", async () => {
  mock.timers.reset(); // الدفتر يضبط ساعته بنفسه.
  const { Book } = await import("./independent-ledger/book");
  const book = (start: string, e: { start?: string }) => { const b = new Book(start); b.setExp({ id: "e", c: 80000, freq: "monthly", start: "", day: "", owner: false, horses: [], shares: {}, salary: false, saved: new Map(), gone: false, made: DEC, alone: new Set(), ...e }); return b; };
  const owed = (b: InstanceType<typeof Book>, day = TODAY) => b.payables(day) / 100;
  assert.deepEqual([owed(book("", { start: "2026-09" })), owed(book("2026-11-01", { start: "2026-09" })), owed(book("2026-09-01", {})), owed(book("", {}))], [3200, 1600, 3200, 800]);
  const b = new Book(""); b.buy("f", 10, 10000, "2026-12-05", true);
  assert.deepEqual([owed(b, "2026-11-30"), owed(b)], [0, 100]);
});
