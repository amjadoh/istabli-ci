// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة الثانية): هجوم على إصلاحات 0af03e1 وفحص المسارات اليومية (dl/r31-review.md، «الدورة الثانية»).
// الاختبار الفاشل = ملاحظة مؤكدة حتى تُصلح؛ والناجح يثبت أن المسار سليم. الأرقام تُطبع في سطور [r31-p2].
import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyServiceCommand } from "./legacy-service";
import { applyCommand, emptyState, ENTRY_DATE_PAID_MONTH, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { boardingTerms } from "../functions/src/boarding";
import { billingStartDrop, CLOSED_CLAIM_CHANGED } from "../functions/src/prior-boarding";
import { openingBalanceAllowed } from "../functions/src/stable-setup";
import { accountingStartProblem } from "../functions/src/accounting-start-shift";
import { closedMonthsCharge, startDropWarning, openingAmountData } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const ownerActor: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p2_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p2] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, id = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId: id, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p2_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const pay = (s: State, data: Record<string, unknown>, day: string) => applyCommand(s, admin, { action: "income.pay", id: H, requestId: "p2_pay_" + ++seq,
  data: { paymentType: "partial", periods: [], paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s)), ...data } }, at(day));
const owed = (s: State, day: string) => { const a = horseAccount(s, horse(s), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };

test("د٢-١: الموظف يُرجع بداية الاحتساب إلى شهر الدخول ويبقى «رصيد سابق حتى 31 أكتوبر» فوق إيواء سبتمبر وأكتوبر", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const r = tryRun(() => edit(s, { dueDate: "2026-09-05" }, "2026-11-10", employee)); // النموذج لا يرسل الحقل للموظف
  const items = r.state ? horseAccount(r.state, horse(r.state), "2026-11-10").items.map((x) => [x.kind, String(x.cycleKey || x.dueDate).slice(0, 10), x.amount]) : null;
  seen("د٢-١ [مقبول؟، الرصيد، بنود الكشف]", [!r.error, r.state && horse(r.state).openingBalance, items]);
  // الرصيد السابق «حتى آخر يوم قبل بداية الاحتساب» ويجوز فقط لخيل تبدأ رسومه بعد شهر دخوله (stable-setup.ts، والحكم الأصلي ٢٧).
  assert.ok(r.error || openingBalanceAllowed(horse(r.state!).entryDate, horse(r.state!).dueDate) ||
    !horse(r.state!).openingBalance, "لا «رصيد سابق» مع احتساب يبدأ من شهر الدخول");
});

test("د٢-٢: تحذير تقديم البداية = ما يُزيله الحفظ: خيل بخدمة شهرية وحدها، وخيل عليه مصروف على المالك", () => {
  // خدمة شهرية وحدها (رسوم الإيواء 0)، «أول كل شهر»، 20 ديسمبر: خدمة ديسمبر 200 مستحقة.
  let s = stable({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
  s = add(s, { boardingFee: 0, paymentTiming: "start" }, "2026-12-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "p2_services", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p2_expense", data: { name: "علاج", cost: 150, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-01" } }, at("2026-12-01"));
  const before = owed(s, "2026-12-20");
  const warn = billingStartDrop(s, horse(s), { ...horse(s), dueDate: "2027-01-01" }, "2026-12-20");
  const moved = edit(s, { dueDate: "2027-01-01" }, "2026-12-20");
  const after = owed(moved, "2026-12-20");
  seen("د٢-٢ [المستحق قبل، التحذير، المستحق بعد]", [before, warn, after]);
  assert.equal(Math.round((before - after) * 100) / 100, warn.amount, "التحذير = ما يُزيله الحفظ");
  assert.equal(warn.amount, 200);
});

test("د٢-٣: سجل الرسوم والأساس: ثلاثة تغييرات مجدولة، والشهر نفسه مرتين، والتراجع", () => {
  let s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 600 }, "2026-12-01");
  const t = (x: State) => ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"].map((m) => `${boardingTerms(horse(x), m).fee}/${boardingTerms(horse(x), m).policy === "per_day" ? "d" : "f"}`);
  s = edit(s, { boardingFee: 700, feeFromMonth: "2027-02" }, "2026-12-05");
  s = edit(s, { billingPolicy: "per_day", feeFromMonth: "2027-03" }, "2026-12-05");
  s = edit(s, { boardingFee: 800, feeFromMonth: "2027-04" }, "2026-12-05");
  const three = t(s);
  const twice = t(edit(edit(s, { billingPolicy: "full_month", feeFromMonth: "2027-05" }, "2026-12-06"), { billingPolicy: "per_day", feeFromMonth: "2027-05" }, "2026-12-06"));
  const revert = t(edit(s, { billingPolicy: "full_month", feeFromMonth: "2027-03" }, "2026-12-06"));
  const feeEarly = t(edit(s, { boardingFee: 650, feeFromMonth: "2027-01" }, "2026-12-06"));
  seen("د٢-٣ [ثلاثة، الشهر نفسه مرتين، التراجع، رسوم من يناير]", [three, twice, revert, feeEarly]);
  assert.deepEqual(three, ["600/f", "600/f", "700/f", "700/d", "800/d", "800/d"]);
  assert.deepEqual(twice, three, "تغيير ثم تراجع في الشهر نفسه يعيد السجل");
  assert.deepEqual(revert, ["600/f", "600/f", "700/f", "700/f", "800/f", "800/f"]);
  assert.deepEqual(feeEarly, ["600/f", "650/f", "650/f", "650/d", "650/d", "650/d"], "الرسوم الأحدث تسري من شهرها، وتغيير الأساس المجدول يبقى في شهره");
});

test("د٢-٤: تصحيح الدخول بعد الدفع: دفعة موزعة على شهرين، ودفعة جزئية، ودفعة ملغاة", () => {
  // «بعدد أيام الإقامة»، الاحتساب من نوفمبر (دخول 1 نوفمبر)، «آخر كل شهر».
  const base = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", billingPolicy: "per_day" }, "2026-11-01");
  // (أ) دفعة 900 في 31 ديسمبر: نوفمبر 600 وديسمبر 300 → تصحيح الدخول إلى 10 نوفمبر يغيّر نوفمبر (مدفوع): يُرفض.
  const spread = pay(base, { amount: 900 }, "2026-12-31");
  const a = tryRun(() => edit(spread, { entryDate: "2026-11-10" }, "2026-12-31"));
  // (ب) دفعة جزئية 100 على نوفمبر، والتصحيح داخل نوفمبر: يُرفض.
  const partial = pay(base, { amount: 100 }, "2026-12-02");
  const b = tryRun(() => edit(partial, { entryDate: "2026-11-03" }, "2026-12-02"));
  // (ج) الدفعة نفسها ملغاة: لا تخصيص قائم، فالتصحيح يُقبل (نوفمبر أُقفل؟ إن أُقفل وحسبه التقرير فيُرفض بحارس الشهر المقفل).
  const voided = applyCommand(partial, admin, { action: "income.void", id: partial.income.at(-1)!.id, requestId: "p2_void",
    data: { reason: "خطأ", expectedRevision: accountRevision(partial, horse(partial)) } }, at("2026-12-02"));
  const c = tryRun(() => edit(voided, { entryDate: "2026-11-03" }, "2026-12-02"));
  seen("د٢-٤ [موزعة: الرسالة، جزئية: الرسالة، ملغاة: الرسالة]", [a.error, b.error, c.error]);
  assert.equal(a.error, ENTRY_DATE_PAID_MONTH, "موزعة: يُرفض لأنه يغيّر شهرًا مدفوعًا");
  assert.equal(b.error, ENTRY_DATE_PAID_MONTH, "جزئية: يُرفض لأنه يغيّر شهرًا مدفوعًا");
  assert.ok(String(c.error).startsWith(CLOSED_CLAIM_CHANGED.slice(0, 20)), "ملغاة: يُرفض بحارس الشهر المقفل لا بقيد الدفع");
});

test("د٢-٥: المسارات اليومية: إضافة خيل (٣ بدايات × أساسان × ٣ مواعيد)، الاسم بعد الدفع، الدفع والإلغاء، الإقفال، قبول طلب إيواء", () => {
  const settings = (timing: string) => [{ id: "main", accountingStartDate: "2026-09-01", boardingDueTiming: timing, boardingBasis: "full_month" }];
  let added = 0;
  for (const timing of ["start", "end", "owner_choice"])
    for (const basis of ["full_month", "per_day"])
      for (const start of ["2026-10-05", "2026-12-01", "2026-11-01"]) { // منذ الدخول، من هذا الشهر، شهر آخر
        const s = add(stable({ settings: settings(timing) } as Partial<State>), { entryDate: "2026-10-05", dueDate: start, billingPolicy: basis,
          paymentTiming: timing === "owner_choice" ? "start" : timing }, "2026-12-02");
        assert.equal(horse(s).dueDate, start);
        added++;
      }
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = pay(s, { amount: 600 }, "2026-12-02");
  s = edit(s, { name: "نجمة الشمال", notes: "بعد الدفع" }, "2026-12-03");
  const receipt = s.income.at(-1)!;
  s = applyCommand(s, admin, { action: "income.void", id: receipt.id, requestId: "p2_void_receipt", data: { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-04"));
  s = pay(s, { amount: 600 }, "2026-12-05");
  const jan = applyCommand(s, admin, { action: "finance.rollover", requestId: "p2_roll" }, at("2027-01-02"));
  const decClosed = jan.financialPeriods.find((p) => p.id === "2026-12")?.closed;
  // طلب إيواء: المالك يطلب، والإدارة تراجع، والمالك يقبل.
  let r = stable({ users: [{ id: "u_fahad", role: "owner", ownerRecordId: "fahad" }] } as Partial<State>);
  r = applyCommand(r, ownerActor, { action: "request.create", requestId: "p2_req", data: { horseName: "مهرة", age: "3", requestType: "boarding", paymentTiming: "end" } }, at("2026-12-02"));
  r = applyCommand(r, admin, { action: "request.review", id: "p2_req", requestId: "p2_rev", data: { status: "awaiting_owner_approval", boardingFee: 700 } }, at("2026-12-02"));
  r = applyCommand(r, ownerActor, { action: "request.accept", id: "p2_req", requestId: "p2_acc", data: { expectedOffer: 1, expectedDay: "2026-12-03" } }, at("2026-12-03"));
  const accepted = r.horses.find((h) => h.id === "request_p2_req")!;
  seen("د٢-٥ [خيل أُضيفت، الاسم بعد الدفع، ديسمبر مقفل، طلب مقبول]", [added, horse(s).name, decClosed, [accepted.boardingFee, accepted.dueDate]]);
  assert.equal(added, 18);
  assert.equal(horse(s).name, "نجمة الشمال");
  assert.equal(decClosed, true);
  assert.equal(horseFinance(jan, horse(jan), "2026-11").revenue + 0, 600);
  assert.equal(accepted.boardingFee, 700);
});

// ===== ملاحق الدورة الثانية: مراجعة Codex الثانية (dl/r31b-codex-review.md) =====
const pool = (price = 200) => ({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price, unit: "" }] } as Partial<State>);
const withPool = (s: State, day: string, price = 200) => legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "p2_pool_" + ++seq,
  data: { services: [{ serviceId: "pool", price }] } }, at(day));
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "p2_roll_" + ++seq }, at(day));
const ownerSide = (s: State, today: string, month: string) => horseAccount(s, horse(s), today, month + "-31").items
  .filter((x) => x.kind === "boarding" || x.kind === "service").reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
const reportSide = (s: State, month: string) => (s.financialPeriods.filter((p) => p.closed && p.id < month)
  .reduce((n, p) => n + Math.round(Number(((p.summary.horses || []) as Row[]).find((x) => x.id === H)?.revenue || 0) * 100), 0)
  + Math.round(horseFinance(s, horse(s), month).revenue * 100)) / 100;
// بيانات النموذج كما يبنيها App.tsx (horseForm: values ثم submit → openingAmountData).
const formPayload = (s: State, changes: Record<string, unknown>, locked: boolean) => {
  const h = horse(s);
  const values = { ...h, openingAmount: Number(h.openingBalance?.amount) > 0 ? String(h.openingBalance.amount) : "", ...changes };
  return openingAmountData(values, locked);
};
const submitForm = (s: State, payload: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p2_form_" + ++seq, data: payload }, at(day));

test("د٢-٦ (Codex٢-١، حكم المدير: مقبول): إرجاع البداية إلى نوفمبر المقفل ثم إعادتها قبل إقفال ديسمبر: الجانبان يسقطان معًا، والتحذير يذكر المستحق", () => {
  let s = add(stable(pool()), { entryDate: "2026-11-05", dueDate: "2026-12-01" }, "2026-11-05");
  s = withPool(s, "2026-11-05");
  s = rollover(s, "2026-12-02"); // نوفمبر يُقفل بصفر
  const back = edit(s, { dueDate: "2026-11-05" }, "2026-12-03");
  const entries = (horse(back).priorBoarding || []) as Row[];
  const warn = billingStartDrop(back, horse(back), { ...horse(back), dueDate: "2026-12-01" }, "2026-12-04");
  const owedBack = owed(back, "2026-12-04");
  const undo = edit(back, { dueDate: "2026-12-01" }, "2026-12-04");
  seen("د٢-٦ [مدخلات الاعتراف بعد الإرجاع، التحذير، المستحق قبل/بعد التراجع، المالك/التقرير بعد التراجع، مدخلات بعد التراجع]",
    [entries, warn, owedBack, owed(undo, "2026-12-04"), ownerSide(undo, "2026-12-04", "2026-12"), reportSide(undo, "2026-12"), horse(undo).priorBoarding || []]);
  assert.equal(ownerSide(back, "2026-12-04", "2026-12"), reportSide(back, "2026-12"), "بعد الإرجاع: المالك = التقرير");
  assert.equal(ownerSide(undo, "2026-12-04", "2026-12"), reportSide(undo, "2026-12"), "بعد التراجع: المالك = التقرير");
  assert.equal(warn.amount, Math.round((owedBack - owed(undo, "2026-12-04")) * 100) / 100, "التحذير = ما يُزيله التراجع");
  assert.equal(warn.amount, 800, "600 إيواء + 200 خدمة عن نوفمبر، وكلاهما حلّ موعده");
});

test("د٢-٧ (Codex٢-٣): المالك يصحح الدخول فيختفي حقل «رصيد سابق»: النموذج يرسل \"\" والخادم يمحو 450 بصمت", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const payload = formPayload(s, { entryDate: "2026-11-01" }, false);
  const r = tryRun(() => submitForm(s, payload, "2026-11-10"));
  seen("د٢-٧ [openingAmount المرسل، مقبول؟، الرصيد بعد الحفظ، المتأخر قبل/بعد]",
    [payload.openingAmount, !r.error || r.error, r.state && horse(r.state).openingBalance, owed(s, "2026-11-10"), r.state && owed(r.state, "2026-11-10")]);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): كان هذا السطر يثبت الخلل (الحقل المخفي يُرسل ""). الحكم: الحقل المخفي لا
  // يُرسل أبدًا، والرصيد المحفوظ يُبقي حقله ظاهرًا لمالك الإسطبل فيُرسل كما هو (450)، والخادم يرفض الجمع بين الرصيد والاحتساب من شهر
  // الدخول برسالة تطلب تصفيره أولًا. والرصيد يبقى 450 بتاريخ 31 أكتوبر.
  assert.equal(payload.openingAmount, "450", "الحقل الظاهر يُرسل الرصيد المحفوظ كما هو");
  assert.equal(r.error, "على هذا الخيل «رصيد سابق» 450.00 ر.س. صفّر الرصيد السابق أولًا، ثم غيّر بداية الاحتساب.");
  assert.deepEqual(horse(s).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  // الحد الأدنى: لا يختفي دين 450 دون أن يطلب المستخدم محوه صراحةً (يُرفض الحفظ برسالة، أو يبقى الرصيد).
  assert.ok(r.error || horse(r.state!).openingBalance?.amount === 450, "تصحيح تاريخ الدخول وحده لا يمحو «رصيد سابق» بصمت");
});

test("د٢-٨ (Codex٢-٤): أول حفظ في ديسمبر ونوفمبر ما زال مفتوحًا في حالة النموذج: المعاينة = ما يثبته الحفظ", () => {
  let s = add(stable(pool()), { entryDate: "2026-11-10", dueDate: "2026-12-01" }, "2026-11-10");
  s = withPool(s, "2026-11-10"); // آخر أمر في نوفمبر؛ النموذج في 2 ديسمبر يرى هذه الحالة
  const values = { ...horse(s), dueDate: "2026-11-10" };
  const preview = closedMonthsCharge(s, values, "2026-12-02");
  const saved = edit(s, { dueDate: "2026-11-10" }, "2026-12-02");
  const entries = ((horse(saved).priorBoarding || []) as Row[]).filter((e) => e.recognizedIn === "2026-12");
  const sum = (k: string) => entries.reduce((n, e) => n + Number(e[k] || 0), 0);
  seen("د٢-٨ [المعاينة، نوفمبر مقفل بعد الحفظ؟، المثبت إيواء/خدمات]",
    [preview, saved.financialPeriods.find((p) => p.id === "2026-11")?.closed, sum("boarding"), sum("services")]);
  assert.deepEqual([preview?.amount || 0, preview?.services || 0], [sum("boarding"), sum("services")], "المعاينة تعرض ما يثبته الحفظ");
});

test("د٢-٩ (Codex٢-٥): تقديم البداية يُنقص بندًا باقيًا (خدمة شهرية بالأيام، المعرّف نفسه): التحذير = النقص", () => {
  let s = add(stable(pool(310)), { entryDate: "2027-01-01", dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-01");
  s = withPool(s, "2027-01-01", 310);
  const before = owed(s, "2027-01-20");
  const values = { ...horse(s), entryDate: "2027-01-16", dueDate: "2027-01-16" };
  const warn = billingStartDrop(s, horse(s), values as Row, "2027-01-20");
  const text = startDropWarning(s, values, "2027-01-20");
  const r = tryRun(() => edit(s, { entryDate: "2027-01-16", dueDate: "2027-01-16" }, "2027-01-20"));
  const after = r.state ? owed(r.state, "2027-01-20") : null;
  seen("د٢-٩ [المستحق قبل، التحذير، نص التحذير، مقبول؟، المستحق بعد]", [before, warn, text, !r.error || r.error, after]);
  assert.ok(r.state, "الحفظ مقبول (لا دفعة، شهر مفتوح)");
  assert.equal(warn.amount, Math.round((before - after!) * 100) / 100, "التحذير = النقص في المستحق");
});

test("د٢-١٠ (Codex٢-٨): بداية الحسابات بعد شهر مقفل والخيل عليه متبقٍّ: الرسالة تذكر الخيل والمبلغ", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  const msg = accountingStartProblem(s, "2026-12", "2026-12-02").problem;
  seen("د٢-١٠ [الرسالة]", msg);
  assert.ok(msg, "التقديم يُمنع");
  assert.ok(msg.includes("نجمة") && msg.includes("600"), "الرسالة تذكر الخيل والمبلغ الذي سيسقط");
});

test("د٢-١١ (سؤال المدير): الموظف يقدّم بداية الاحتساب فيُزيل مستحقًا حلّ موعده ولم يُسدَّد", () => {
  let s = add(stable(pool()), { boardingFee: 0, paymentTiming: "start" }, "2026-12-01");
  s = withPool(s, "2026-12-01");
  const before = owed(s, "2026-12-20");
  const r = tryRun(() => edit(s, { dueDate: "2027-01-01" }, "2026-12-20", employee));
  seen("د٢-١١ [المستحق قبل، مقبول من الموظف؟، المستحق بعد]", [before, !r.error || r.error, r.state && owed(r.state, "2026-12-20")]);
  // السلوك الحالي يُطبع أعلاه. حكم المدير القادم: التصحيح الذي يُزيل مستحقًا لمالك الإسطبل ونائبه وحدهما.
  assert.ok(r.error, "الموظف لا يُزيل مستحقًا بتقديم البداية («الموظف يسجل، والتصحيح والإلغاء للمدير ونائبه»)");
});
