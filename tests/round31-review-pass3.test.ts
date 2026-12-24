// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة الثالثة): هجوم على الإصلاح الثالث (ea5cd1d..HEAD) وفحص المسارات التي تمسها القواعد الخمس
// (dl/r31-review.md، «الدورة الثالثة»). الفاشل = عيب مؤكد حتى يُصلح؛ والناجح يثبت سلامة المسار. الأرقام في سطور [r31-p3].
import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyServiceCommand } from "./legacy-service";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { accountingStartProblem } from "../functions/src/accounting-start-shift";
import { closedMonthsCharge, horseFormCheck, horseFormPayload } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p3_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p3] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }, extra) as State;
const pool = (price = 200) => ({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price, unit: "" }] } as Partial<State>);
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string) =>
  applyCommand(s, admin, { action: "horse.save", requestId: H, data: horseData(data) }, at(day));
const horse = (s: State) => s.horses.find((x) => x.id === H)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p3_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const withPool = (s: State, day: string, price = 200) => legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "p3_pool_" + ++seq,
  data: { services: [{ serviceId: "pool", price }] } }, at(day));
const pay = (s: State, amount: number, day: string) => applyCommand(s, admin, { action: "income.pay", id: H, requestId: "p3_pay_" + ++seq,
  data: { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at(day));
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "p3_roll_" + ++seq }, at(day));
const owed = (s: State, day: string) => { const a = horseAccount(s, horse(s), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
// قيم نموذج الخيل كما يملؤها App.tsx لخيل محفوظ، ثم الطلب كما يرسله (horseFormPayload).
const formValues = (s: State, changes: Record<string, unknown>) => {
  const h = horse(s);
  return { ...h, openingAmount: Number(h.openingBalance?.amount) > 0 ? String(h.openingBalance.amount) : "", ...changes };
};
const submit = (s: State, values: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p3_form_" + ++seq,
    data: horseFormPayload(s, horse(s), values, day, actor.role) }, at(day));
const ownerVsReport = (s: State, today: string) => {
  const month = today.slice(0, 7);
  const owner = horseAccount(s, horse(s), today, month + "-31").items.filter((x) => x.kind === "boarding" || x.kind === "service")
    .reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  const report = (s.financialPeriods.filter((p) => p.closed && p.id < month)
    .reduce((n, p) => n + Math.round(Number(((p.summary.horses || []) as Row[]).find((x) => x.id === H)?.revenue || 0) * 100), 0)
    + Math.round(horseFinance(s, horse(s), month).revenue * 100)) / 100;
  return [owner, report];
};
const withOpening = () => add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");

test("د٣-١ (القاعدة ١): «رصيد سابق» والاحتساب من شهر الدخول: كل الطرق إلى الجمع بينهما تُرفض، والمحو الصريح وحده يمر", () => {
  const s = withOpening();
  const out: Record<string, unknown> = {};
  // (أ) الحقل غائب، فارغ، بالمبلغ نفسه: البداية إلى شهر الدخول تُرفض في الثلاث (مالك الإسطبل والموظف).
  for (const [k, v] of [["absent", undefined], ["empty", ""], ["same", "450"]] as const)
    for (const actor of [admin, employee]) {
      const r = tryRun(() => edit(s, { dueDate: "2026-09-05", ...(v === undefined ? {} : { openingAmount: v }) }, "2026-11-10", actor));
      out[`${k}/${actor.role}`] = r.error ? "رُفض" : horse(r.state!).openingBalance;
      assert.ok(r.error, `${k}/${actor.role}: يُرفض`);
    }
  // (ب) تصحيح الدخول وحده إلى شهر البداية (من النموذج كما يرسله): يُرفض والرصيد باقٍ.
  const entryOnly = tryRun(() => submit(s, formValues(s, { entryDate: "2026-11-01" }), "2026-11-10"));
  assert.ok(entryOnly.error, "تصحيح الدخول إلى شهر البداية مع رصيد: يُرفض");
  // (ج) البداية قبل تاريخ الرصيد: الرصيد «حتى آخر الشهر السابق للبداية» (31 أكتوبر لبداية 15 نوفمبر). البداية إلى 15 أكتوبر (بعد شهر
  // الدخول، قبل تاريخ الرصيد) تُرفض، وإلى 10 نوفمبر وإلى 1 ديسمبر تُقبلان والرصيد بمبلغه وتاريخه.
  const mid = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-15", billingPolicy: "per_day", openingAmount: "300" }, "2026-11-02");
  const back = tryRun(() => edit(mid, { dueDate: "2026-10-15" }, "2026-11-03"));
  const inside = tryRun(() => edit(mid, { dueDate: "2026-11-10" }, "2026-11-03"));
  const fwd = tryRun(() => edit(mid, { dueDate: "2026-12-01" }, "2026-11-03"));
  out.mid = [horse(mid).openingBalance, back.error || "قُبل", inside.state && horse(inside.state).openingBalance, fwd.state && horse(fwd.state).openingBalance];
  assert.ok(back.error, "البداية قبل تاريخ الرصيد تُرفض");
  assert.deepEqual(inside.state && horse(inside.state).openingBalance, { amount: 300, dueDate: "2026-10-31" });
  assert.deepEqual(fwd.state && horse(fwd.state).openingBalance, { amount: 300, dueDate: "2026-10-31" }, "تقديم البداية يُبقي الرصيد بمبلغه وتاريخه");
  // (د) المحو الصريح (صفر) من مالك الإسطبل مع إرجاع البداية في الحفظ نفسه: يُقبل، والكشف = التقرير، والتحذير يذكر الـ450 المحذوفة.
  const check = horseFormCheck(s, formValues(s, { dueDate: "2026-09-05", openingAmount: "" }), "2026-11-10");
  const zero = edit(s, { dueDate: "2026-09-05", openingAmount: "0" }, "2026-11-10");
  out.zero = [horse(zero).openingBalance ?? null, owed(s, "2026-11-10"), owed(zero, "2026-11-10"), check, ownerVsReport(zero, "2026-11-10")];
  assert.equal(horse(zero).openingBalance, undefined);
  assert.equal(check.amount, 450, "التحذير يذكر الرصيد الذي حلّ موعده ويُمحى");
  // سبتمبر وأكتوبر قبل أول فترة مالية للإسطبل (نوفمبر)، فلا تقرير لهما بتصميم سابق للجولة (خيل جديد بالتواريخ نفسها كذلك)؛
  // يُقارن نوفمبر وحده: إيواؤه 600 في الجانبين، والكشف صار سبتمبر وأكتوبر ونوفمبر بلا رصيد.
  const [o, r] = ownerVsReport(zero, "2026-11-10");
  assert.deepEqual([o, r], [1800, 600]);
  assert.deepEqual(horseAccount(zero, horse(zero), "2026-11-10", "2026-11-30").items.map((x) => [x.kind, x.amount]),
    [["boarding", 600], ["boarding", 600], ["boarding", 600]]);
  // (هـ) المحو بصفر من الموظف يُرفض.
  assert.ok(tryRun(() => edit(s, { openingAmount: "0" }, "2026-11-10", employee)).error);
  seen("د٣-١", out);
});

test("د٣-٢ (القاعدة ١): المسارات اليومية على خيل عليه «رصيد سابق» لا تنكسر", () => {
  const s = withOpening();
  const results: Record<string, string> = {};
  for (const [label, actor, data] of [
    ["اسم/موظف", employee, { name: "نجمة الشمال" }], ["اسم بحقل فارغ/مالك", admin, { name: "نجمة الشمال", openingAmount: "" }],
    ["ملاحظات/موظف", employee, { notes: "تمت المعاينة" }], ["دخول أبكر/مالك", admin, { entryDate: "2026-08-20" }],
    ["تقديم البداية/مالك", admin, { dueDate: "2026-12-01" }], ["رسوم من يناير/موظف", employee, { boardingFee: 650, feeFromMonth: "2027-01" }],
  ] as [string, Actor, Record<string, unknown>][]) {
    const r = tryRun(() => edit(s, data, "2026-11-10", actor));
    results[label] = r.error || JSON.stringify(horse(r.state!).openingBalance);
    assert.ok(!r.error, `${label}: يُقبل (${r.error})`);
    assert.deepEqual(horse(r.state!).openingBalance, { amount: 450, dueDate: "2026-10-31" }, `${label}: الرصيد بمبلغه وتاريخه`);
    // بصمة الكشف (accountRevision) تشمل مستند الخيل كله، فتتغير مع أي حفظ (الاسم، updatedAt) بتصميمها؛ لا يُقارن هنا.
  }
  // بعد دفعة على الرصيد: الاسم من النموذج (الحقل لا يُرسل) يُقبل، والرصيد مقفل بتاريخه.
  const paid = pay(s, 100, "2026-11-11");
  const renamed = tryRun(() => submit(paid, formValues(paid, { name: "نجمة الشمال" }), "2026-11-12"));
  results["اسم بعد دفعة/نموذج"] = renamed.error || JSON.stringify(horse(renamed.state!).openingBalance);
  assert.ok(!renamed.error);
  seen("د٣-٢", results);
});

test("د٣-٣ (القاعدة ٢): المعاينة على الحالة المجهزة: تساوي الحفظ ولا تغيّر حالة النموذج", () => {
  let s = add(stable(pool()), { entryDate: "2026-11-10", dueDate: "2026-12-01" }, "2026-11-10");
  s = withPool(s, "2026-11-10");
  const snapshot = JSON.stringify(s);
  const values = { ...horse(s), dueDate: "2026-11-10" };
  const preview = closedMonthsCharge(s, values, "2026-12-02");
  const check = horseFormCheck(s, values, "2026-12-02");
  assert.equal(JSON.stringify(s), snapshot, "المعاينة والفحص لا يغيّران حالة النموذج");
  const saved = edit(s, { dueDate: "2026-11-10" }, "2026-12-02");
  const e = ((horse(saved).priorBoarding || []) as Row[]).filter((x) => x.recognizedIn === "2026-12");
  const sum = (k: string) => e.reduce((n, x) => n + Number(x[k] || 0), 0);
  seen("د٣-٣ [المعاينة، الفحص، المثبت]", [preview, check, [sum("boarding"), sum("services")]]);
  assert.deepEqual([preview?.amount, preview?.services], [sum("boarding"), sum("services")]);
  assert.deepEqual([preview?.amount, preview?.services], [600, 200]);
});

test("د٣-٤ (القاعدة ٣): التحذير = النقص الكلي في المستحق من الحفظ الكامل المرسل، في تركيبات مختلفة", () => {
  const cases: [string, () => State, Record<string, unknown>, string][] = [
    ["خدمة شهرية بالأيام 310 ← 160", () => withPool(add(stable(pool(310)), { entryDate: "2027-01-01", dueDate: "2027-01-01", boardingFee: 0,
      billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-01"), "2027-01-01", 310), { entryDate: "2027-01-16", dueDate: "2027-01-16" }, "2027-01-20"],
    ["إيواء ومسبح «أول كل شهر» إلى يناير", () => withPool(add(stable(pool()), { paymentTiming: "start" }, "2026-12-01"), "2026-12-01"),
      { dueDate: "2027-01-01" }, "2026-12-20"],
    ["تقديم البداية مع تغيير الرسوم من يناير", () => withPool(add(stable(pool()), { paymentTiming: "start" }, "2026-12-01"), "2026-12-01"),
      { dueDate: "2027-01-01", boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-20"],
    ["«آخر كل شهر» لم يحل موعده", () => add(stable(), {}, "2026-12-01"), { dueDate: "2027-01-01" }, "2026-12-20"],
    ["تقديم البداية بالأيام في منتصف الشهر", () => add(stable(), { billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-01"),
      { entryDate: "2026-12-11", dueDate: "2026-12-11" }, "2026-12-20"],
  ];
  const rows: unknown[] = [];
  for (const [label, build, changes, day] of cases) {
    const s = build();
    const values = formValues(s, changes);
    const check = horseFormCheck(s, values, day);
    const r = tryRun(() => submit(s, values, day));
    const drop = r.state ? Math.round((owed(s, day) - owed(r.state, day)) * 100) / 100 : null;
    rows.push([label, check.amount, drop, r.error]);
    assert.ok(r.state, `${label}: الحفظ مقبول لمالك الإسطبل (${r.error})`);
    assert.equal(check.amount, Math.max(0, drop!), `${label}: التحذير = النقص`);
  }
  seen("د٣-٤ [الحالة، التحذير، النقص الفعلي، الخطأ]", rows);
});

test("د٣-٥ (القاعدة ٤): الموظف لا يُزيل مستحقًا حلّ موعده، ويُكمل عمله اليومي، والنموذج يعرض السبب قبل الحفظ", () => {
  const s = withPool(add(stable(pool()), { paymentTiming: "start" }, "2026-12-01"), "2026-12-01"); // 800 مستحقة في 20 ديسمبر
  const results: Record<string, string> = {};
  for (const [label, data, ok] of [
    ["اسم", { name: "نجمة الشمال" }, true], ["ملاحظات", { notes: "جيد" }, true],
    ["رسوم من يناير", { boardingFee: 650, feeFromMonth: "2027-01" }, true],
    // إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير A): كان «يُقبل» (القاعدة ٤ منعت النقص وحده). الحكم A: الموظف لا يغيّر لأي مالك مجموع
    // ما حلّ موعده زيادةً أو نقصًا («الموظف يسجل، والتصحيح للمدير ونائبه»)؛ هنا المستحق 800 ← 1,400 فيُرفض.
    ["دخول أبكر (يزيد المستحق 800 ← 1,400)", { entryDate: "2026-11-20", dueDate: "2026-11-20" }, false],
    ["تقديم البداية إلى يناير", { dueDate: "2027-01-01" }, false],
    ["تصحيح الدخول إلى 11 ديسمبر («الشهر كاملًا»: ديسمبر 600 كما هو)", { entryDate: "2026-12-11", dueDate: "2026-12-11" }, true],
  ] as [string, Record<string, unknown>, boolean][]) {
    const r = tryRun(() => edit(s, data, "2026-12-20", employee));
    results[label] = r.error ? "رُفض: " + r.error : `قُبل، المستحق ${owed(r.state!, "2026-12-20")}`;
    assert.equal(!r.error, ok, `${label}: ${ok ? "يُقبل" : "يُرفض"} (${r.error})`);
    if (ok) assert.ok(owed(r.state!, "2026-12-20") >= owed(s, "2026-12-20"), `${label}: لا ينقص المستحق`);
  }
  const check = horseFormCheck(s, formValues(s, { dueDate: "2027-01-01" }), "2026-12-20", "employee");
  results["فحص النموذج للموظف"] = JSON.stringify(check);
  assert.ok(check.problem, "النموذج يعرض سبب الرفض للموظف قبل الحفظ");
  // ومالك الإسطبل يحفظ التقديم نفسه مع التحذير.
  assert.ok(!tryRun(() => edit(s, { dueDate: "2027-01-01" }, "2026-12-20")).error);
  seen("د٣-٥", results);
});

test("د٣-٦ (القاعدة ٥ ومسارات مجاورة): رسالة بداية الحسابات، وطلب تغيير الموعد، وقبول طلب الإيواء", () => {
  // (أ) نوفمبر مقفل وعليه 600 متبقية: الرسالة تذكر الخيل والمبلغ؛ وبلا متبقٍّ (بعد السداد): الرسالة العامة.
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  const withDue = accountingStartProblem(s, "2026-12", "2026-12-02").problem;
  // (ب) طلب تغيير موعد الدفع من مالك الخيل ثم موافقة مالك الإسطبل على خيل عليه «رصيد سابق»: يمر والرصيد كما هو.
  let t = Object.assign(withOpening(), { settings: [{ id: "main", boardingDueTiming: "owner_choice", boardingBasis: "full_month" }] }) as State;
  t = applyCommand(t, fahad, { action: "timing.change.request", id: H, requestId: "p3_timing_req", data: { timing: "start" } }, at("2026-11-05"));
  const req = t.registrationRequests.find((r) => r.horseId === H)!;
  t = applyCommand(t, admin, { action: "timing.change.review", id: req.id, requestId: "p3_timing_ok", data: { decision: "approve" } }, at("2026-11-06"));
  seen("د٣-٦ [رسالة بداية الحسابات، الموعد بعد الموافقة، الرصيد]", [withDue, horse(t).paymentTiming, horse(t).openingBalance]);
  assert.ok(withDue.includes("نجمة") && withDue.includes("600.00"));
  assert.equal(horse(t).paymentTiming, "start");
  assert.deepEqual(horse(t).openingBalance, { amount: 450, dueDate: "2026-10-31" });
});
