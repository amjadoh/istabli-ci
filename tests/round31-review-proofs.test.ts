// إسطبلي (الجولة ٣١، المراجعة المستقلة): اختبارات تثبت ملاحظات المراجعة (dl/r31-review.md) وملاحظات Codex (dl/r31-codex-review.md)
// عبر أوامر الخادم نفسها (applyCommand). كل اختبار يفرض السلوك الصحيح حسب dl/r31-items.md، فالفاشل = ملاحظة مؤكدة حتى تُصلح.
// والاختبارات التي تنجح هنا تثبت أن الملاحظة مدحوضة أو تسجّل السلوك الفعلي (سطور [r31-review]).
import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyServiceCommand } from "./legacy-service";
import { applyCommand, emptyState, ENTRY_DATE_PAID_MONTH, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { boardingTerms } from "../functions/src/boarding";
import { accountingStartProblem } from "../functions/src/accounting-start-shift";
import { closedMonthsCharge, closedMonthsLines, startDropWarning } from "../src/billing-start";
import { billingStartDrop } from "../functions/src/prior-boarding";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const at = (day: string) => day + "T09:00:00Z";
const H = "rv_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-review] ${label}: ${JSON.stringify(value)}`);
function stable(extra: Partial<State> = {}): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  return Object.assign(s, extra);
}
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", requestId: H, data: horseData(data) }, at(day));
const horse = (s: State) => s.horses.find((x) => x.id === H)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "rv_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const pay = (s: State, data: Record<string, unknown>, day: string) => applyCommand(s, admin, { action: "income.pay", id: H, requestId: "rv_pay_" + ++seq,
  data: { paymentType: "partial", periods: [], paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s)), ...data } }, at(day));
const owed = (s: State, day: string) => { const a = horseAccount(s, horse(s), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };

test("مراجعة-١ (Codex ١، حرج): بعد إرجاع البداية إلى أشهر مقفلة، حفظ الاسم لا يُسقط ما اعتُرف به في «أشهر سابقة»", () => {
  let s = stable({ services: [
    { id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" },
    { id: "vet", kind: "horse", name: "بيطار", billing: "per_use", price: 50, unit: "session" }] } as Partial<State>);
  s = add(s, { entryDate: "2026-10-01", dueDate: "2026-12-01", boardingFee: 600 }, "2026-10-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "rv1_svc", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-10-02"));
  // نوفمبر: يُقفل أكتوبر بصفر للخيل، وخدمة حسب عدد المرات 50 تدخل تقرير نوفمبر.
  s = applyCommand(s, admin, { action: "service.record", requestId: "rv1_vet", data: { serviceId: "vet", horseId: H, date: "2026-11-15", quantity: 1, expectedUnitPrice: 50 } }, at("2026-11-15"));
  // ديسمبر: يُقفل نوفمبر، ثم تُرجع البداية إلى أكتوبر.
  s = edit(s, { dueDate: "2026-10-01" }, "2026-12-02");
  const novRow = s.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses.find((r: Row) => r.id === H);
  const first = horseFinance(s, horse(s), "2026-12");
  const renamed = edit(s, { name: "نجمة الشمال" }, "2026-12-03");
  const second = horseFinance(renamed, horse(renamed), "2026-12");
  seen("مراجعة-١ تقرير نوفمبر المقفل [expected، serviceExpected]", [novRow?.expected, novRow?.serviceExpected]);
  seen("مراجعة-١ [priorBoarding، priorServices] بعد الإرجاع ثم بعد حفظ الاسم", [[first.priorBoarding, first.priorServices], [second.priorBoarding, second.priorServices]]);
  seen("مراجعة-١ أشهر priorBoarding [بعد الإرجاع، بعد الاسم]", [(horse(s).priorBoarding as Row[]).map((e) => e.month), ((horse(renamed).priorBoarding || []) as Row[]).map((e) => e.month)]);
  assert.deepEqual([first.priorBoarding, first.priorServices], [1200, 400], "أكتوبر ونوفمبر: إيواء 600×2 وخدمة 200×2");
  assert.deepEqual([second.priorBoarding, second.priorServices], [first.priorBoarding, first.priorServices], "حفظ الاسم لا يغيّر الإيراد المعترف به");
});

// إسطبلي (الجولة ٣١، الإصلاح الثاني، حكم المدير على ح-2 / Cx٣): أُعيد كتابة هذا الاختبار عمدًا. كان يفرض رفض تقديم البداية الذي يُسقط
// بندًا قائمًا. الحكم: تقديم البداية في شهر مفتوح قبل أي دفعة مسموح (تصحيح متعمد، والكشف والتقرير يسقطان معًا)، لكن لا بصمت: ما حلّ
// موعده يظهر قبل الحفظ بمبلغه وأشهره (billingStartDrop، والنص billingStartDropsDue)، والمعاينة = الحفظ. ويبقى مرفوضًا بعد دفعة أو إن
// تغيّر شهر مقفل. والتحويل المباشر إلى «ملك الإسطبل» بقاعدته الأشد؛ والمسار بحفظتين مقبول لأن الخطوة الأولى صريحة.
test("مراجعة-٢ (Codex ٣، حكم المدير): تقديم البداية قبل أي دفعة مقبول مع تحذير بما حلّ موعده؛ والمصروف والخدمة المسجلة لا يسقطان", () => {
  // (أ) سيناريو Codex: 10 ديسمبر، بند ديسمبر 600 لم يحل موعده (31 ديسمبر): لا تحذير، والحفظتان مقبولتان (الأولى صريحة).
  const s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "end" }, "2026-12-01");
  assert.deepEqual(billingStartDrop(s, horse(s), { ...horse(s), dueDate: "2027-01-01" }, "2026-12-10"), { amount: 0, months: [] });
  assert.equal(startDropWarning(s, { ...horse(s), dueDate: "2027-01-01" }, "2026-12-10"), "");
  assert.throws(() => edit(s, { status: "private" }, "2026-12-10"), /«إخراج الخيل»/, "التحويل المباشر بقاعدته الأشد");
  const moved = edit(s, { dueDate: "2027-01-01" }, "2026-12-10");
  assert.equal(horse(edit(moved, { status: "private" }, "2026-12-10")).status, "private");
  // (ب) بند حلّ موعده: «أول كل شهر»، 20 ديسمبر، 600 مستحقة اليوم بلا دفعة: التحذير يذكر 600 عن ديسمبر قبل الحفظ، والحفظ يُزيل 600 نفسها.
  const due = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start" }, "2026-12-01");
  const warned = billingStartDrop(due, horse(due), { ...horse(due), dueDate: "2027-01-01" }, "2026-12-20");
  assert.deepEqual(warned, { amount: 600, months: ["2026-12"] });
  assert.equal(startDropWarning(due, { ...horse(due), dueDate: "2027-01-01" }, "2026-12-20"), "سيُزال من الكشف مبلغ حلّ موعده: 600.00 ر.س عن ديسمبر 2026.");
  const before = owed(due, "2026-12-20");
  const dueMoved = edit(due, { dueDate: "2027-01-01" }, "2026-12-20");
  seen("مراجعة-٢ب [المستحق قبل، التحذير، المستحق بعد]", [before, warned.amount, owed(dueMoved, "2026-12-20")]);
  assert.equal(Math.round((before - owed(dueMoved, "2026-12-20")) * 100) / 100, warned.amount, "المعاينة = الحفظ");
  // بعد دفعة: تغيير البداية مرفوض كما كان.
  const paid = pay(due, { amount: 100 }, "2026-12-20");
  assert.throws(() => edit(paid, { dueDate: "2027-01-01" }, "2026-12-21"), /موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات/);
  // (ج) مصروف على المالك وخدمة مسجلة في الشهر نفسه: لا يسقطان أبدًا (300 قبل وبعد)، ولا يدخلان التحذير.
  let e = add(stable({ services: [{ id: "vet", kind: "horse", name: "بيطار", billing: "per_use", price: 150, unit: "session" }] } as Partial<State>),
    { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, paymentTiming: "start" }, "2026-12-01");
  e = applyCommand(e, admin, { action: "expense.save", requestId: "rv2_exp", data: { name: "علاج", cost: 150, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" } }, at("2026-12-05"));
  e = applyCommand(e, admin, { action: "service.record", requestId: "rv2_vet", data: { serviceId: "vet", horseId: H, date: "2026-12-06", quantity: 1, expectedUnitPrice: 150 } }, at("2026-12-06"));
  const charged = (x: State) => Math.round(horseAccount(x, horse(x), "2026-12-31").items.reduce((n, i) => n + i.amount * 100, 0)) / 100;
  assert.equal(billingStartDrop(e, horse(e), { ...horse(e), dueDate: "2027-01-01" }, "2026-12-10").amount, 0);
  const eMoved = edit(e, { dueDate: "2027-01-01" }, "2026-12-10");
  seen("مراجعة-٢ج [المطالب به قبل، بعده]", [charged(e), charged(eMoved)]);
  assert.deepEqual([charged(e), charged(eMoved)], [300, 300]);
});

test("مراجعة-٣ (Codex ٤): الموظف لا يغيّر تاريخ «رصيد سابق» بتغيير بداية الاحتساب (450 تخرج من المتأخر)", () => {
  let s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  assert.deepEqual(horse(s).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  const late = (x: State) => horseAccount(x, horse(x), "2026-11-10").arrears;
  const r = tryRun(() => edit(s, { dueDate: "2026-12-01" }, "2026-11-10", employee)); // النموذج لا يرسل الحقل للموظف
  seen("مراجعة-٣ [مقبول؟، الرصيد بعد، المتأخر قبل/بعد]", [!r.error, r.state && horse(r.state).openingBalance, late(s), r.state && late(r.state)]);
  assert.ok(r.error || (horse(r.state!).openingBalance as Row).dueDate === "2026-10-31", "تاريخ الرصيد لا يتغير بحفظ الموظف");
});

test("مراجعة-٤ (Codex ٥، متوسط): تعديل الرسوم وحدها بعد جدولة أساس لاحق لا يقدّم الأساس المجدول", () => {
  let s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 620, paymentTiming: "start" }, "2026-12-01");
  s = edit(s, { billingPolicy: "per_day", feeFromMonth: "2027-02" }, "2026-12-10");
  const t = (x: State, m: string) => [boardingTerms(horse(x), m).fee, boardingTerms(horse(x), m).policy];
  assert.deepEqual([t(s, "2027-01"), t(s, "2027-02")], [[620, "full_month"], [620, "per_day"]]);
  const fee = edit(s, { boardingFee: 930, feeFromMonth: "2027-01" }, "2026-12-11");
  seen("مراجعة-٤ [يناير، فبراير] بعد 930 من يناير", [t(fee, "2027-01"), t(fee, "2027-02")]);
  assert.deepEqual([t(fee, "2027-01"), t(fee, "2027-02")], [[930, "full_month"], [930, "per_day"]]);
});

test("مراجعة-٥ (Codex ٦): بعد دفعة على «رصيد سابق» وحده، تصحيح الدخول يغيّر ديسمبر غير المدفوع: يُقبل؟", () => {
  let s = add(stable(), { entryDate: "2026-11-20", dueDate: "2026-12-01", boardingFee: 620, billingPolicy: "per_day", openingAmount: "100" }, "2026-12-01");
  s = pay(s, { paymentType: "arrears", periods: ["2026-11"], amount: 100 }, "2026-12-02");
  const alloc = s.income.at(-1)!.allocations.map((x: Row) => [x.id, x.amount]);
  const dec = (x: State) => horseAccount(x, horse(x), "2026-12-03").items.find((i) => i.kind === "boarding")!;
  const r = tryRun(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03"));
  seen("مراجعة-٥ [تخصيص الدفعة، ديسمبر قبل (مدفوع)، مقبول؟، الرسالة]", [alloc, [dec(s).amount, dec(s).paid], !r.error, r.error]);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١ / د-م١): كان «يُقبل وديسمبر 540». التصحيح هنا يجعل الاحتساب من شهر الدخول
  // وعلى الخيل «رصيد سابق»، والحكم الجديد: لا يجتمعان، فيُرفض برسالة الرصيد. ويبقى ما أثبته الاختبار عن م-3: الرفض ليس برسالة الشهر
  // المدفوع (ديسمبر لم يُسدَّد منه شيء). وحالة القبول بلا رصيد في round31-codex-findings («م-3 (حكم المدير)»، الفرع ب).
  // إسطبلي (الجولة ٣١، متابعة أحكام المدير): الرصيد مقفل بالدفعة، فالرسالة لا تطلب تصفيره (كانت «صفّر الرصيد السابق أولًا»).
  assert.equal(r.error, "على هذا الخيل «رصيد سابق» 100.00 ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو ألغِ الدفعات أولًا ثم صفّر الرصيد السابق.");
  assert.notEqual(r.error, ENTRY_DATE_PAID_MONTH);
  assert.deepEqual([dec(s).amount, dec(s).paid], [620, 0]);
});

test("مراجعة-٦ (متوسط، جديد): بعد دفعة، تاريخ الدخول لا يُنقل إلى ما بعد شهر بداية الاحتساب الفعلية (ولا إلى المستقبل)", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "start" }, "2026-11-01");
  s = pay(s, { amount: 1200 }, "2026-12-02"); // نوفمبر وديسمبر مدفوعان، فيصير dueDate يناير
  seen("مراجعة-٦ dueDate المخزن بعد الدفعة", horse(s).dueDate);
  const later = tryRun(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03"));
  const future = tryRun(() => edit(s, { entryDate: "2027-01-10" }, "2026-12-03"));
  seen("مراجعة-٦ [الدخول 5 ديسمبر والاحتساب من نوفمبر: مقبول؟، الدخول 10 يناير 2027 (مستقبل): مقبول؟]", [!later.error, !future.error]);
  assert.ok(later.error, "بداية الاحتساب (نوفمبر) لا تسبق شهر الدخول");
  assert.ok(future.error, "تاريخ دخول في المستقبل لخيل محسوب ومدفوع");
});

test("مراجعة-٧ (Codex ٧، متوسط): معاينة إرجاع البداية تذكر الخدمات التي يثبتها الحفظ", () => {
  for (const fee of [600, 0]) {
    let s = stable({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
    s = add(s, { entryDate: "2026-11-01", dueDate: "2026-12-01", boardingFee: fee }, "2026-11-02");
    s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "rv7_svc_" + fee, data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-11-02"));
    s = edit(s, { notes: "إقفال نوفمبر" }, "2026-12-02");
    const values = { ...horse(s), dueDate: "2026-11-01" };
    const preview = closedMonthsCharge(s, values, "2026-12-02")!;
    const saved = edit(s, { dueDate: "2026-11-01" }, "2026-12-02");
    const f = horseFinance(saved, horse(saved), "2026-12");
    seen(`مراجعة-٧ رسوم ${fee} [المعاينة amount، الحفظ priorBoarding+priorServices]`, [preview.amount, f.priorBoarding, f.priorServices]);
    // إسطبلي (الجولة ٣١، الإصلاح الثاني، م-5): المعاينة صارت تعيد `services` بنوعه، فيُقرأ مباشرة بدل التحويل إلى Row (خطأ نوع بعد الإصلاح)،
    // ويُشدَّد التحقق: كل مبلغ يساوي سطره في الحفظ، والنص يذكر كل مبلغ موجب باسمه المعتمد.
    assert.equal(preview.amount + preview.services, f.priorBoarding + f.priorServices, "المعاينة = الحفظ");
    assert.deepEqual([preview.amount, preview.services], [f.priorBoarding, f.priorServices]);
    const text = closedMonthsLines(preview, "2026-12").join(" ");
    assert.equal(text.includes("«رسوم إيواء عن أشهر سابقة»"), fee > 0);
    assert.match(text, /عنها 200\.00 ر\.س تظهر[^«]*«خدمات عن أشهر سابقة»/);
  }
});

test("مراجعة-٨ (Codex ٨ وسؤال المدير ب): تغيير الموعد من «آخر كل شهر» إلى «أول كل شهر» في منتصف الشهر", () => {
  const due = (x: State, kind: string) => horseAccount(x, horse(x), "2026-12-10").items.find((i) => i.kind === kind || i.id.startsWith(kind))!.dueDate;
  const build = (billing: string) => {
    let s = add(stable({ services: [{ id: "vet", kind: "horse", name: "بيطار", billing: "per_use", price: 150, unit: "session" }] } as Partial<State>),
      { entryDate: "2026-12-01", dueDate: billing, paymentTiming: "end" }, "2026-12-01");
    s = applyCommand(s, admin, { action: "service.record", requestId: "rv8_vet", data: { serviceId: "vet", horseId: H, date: "2026-12-05", quantity: 1, expectedUnitPrice: 150 } }, at("2026-12-05"));
    s = applyCommand(s, admin, { action: "expense.save", requestId: "rv8_exp", data: { name: "علاج", cost: 100, frequency: "once",
      allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-06" } }, at("2026-12-06"));
    return s;
  };
  // (أ) خيل يُحتسب من ديسمبر: إيواء ديسمبر وخدمة مسجلة ومصروف على المالك.
  const a = build("2026-12-01"), a2 = edit(a, { paymentTiming: "start" }, "2026-12-10");
  const rowsA = (x: State) => [due(x, "boarding"), due(x, "service_charge_"), due(x, "expense")];
  seen("مراجعة-٨أ مواعيد [إيواء، خدمة مسجلة، مصروف] قبل/بعد", [rowsA(a), rowsA(a2), owed(a, "2026-12-10"), owed(a2, "2026-12-10")]);
  assert.deepEqual(rowsA(a2), rowsA(a), "لا يصير بند ديسمبر متأخرًا ولا يتحرك");
  // (ب) سيناريو Codex: البداية يناير، والخدمة المسجلة والمصروف في ديسمبر.
  const b = build("2027-01-01"), b2 = edit(b, { paymentTiming: "start" }, "2026-12-10");
  const rowsB = (x: State) => [due(x, "service_charge_"), due(x, "expense")];
  seen("مراجعة-٨ب مواعيد [خدمة مسجلة، مصروف] قبل/بعد", [rowsB(b), rowsB(b2)]);
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، حكم المدير على Cx٨ والسؤال ب): السلوك الحالي مقبول كما هو. كان هذا الفرع يفرض بقاء الموعد؛
  // صار يثبّت السلوك المقبول: البند المسجل الذي لم يحل موعده (لخيل يبدأ احتسابه الشهر القادم) ينتقل إلى الموعد الجديد اللاحق
  // (31 ديسمبر ← 1 يناير، للأمام)، ولا يصير شيء متأخرًا ولا مستحقًا اليوم.
  assert.deepEqual(rowsB(b), ["2026-12-31", "2026-12-31"]);
  assert.deepEqual(rowsB(b2), ["2027-01-01", "2027-01-01"]);
  assert.deepEqual([owed(b, "2026-12-10"), owed(b2, "2026-12-10"), owed(b2, "2026-12-31")], [0, 0, 0]);
});

test("مراجعة-٩ (Codex ٩، منخفض): منع تقديم بداية الحسابات يذكر الخيل والمبلغ حين يُسقط إيواءً وخدمة", () => {
  const s = stable({ settings: [{ id: "main", accountingStartDate: "2026-11-01", boardingDueTiming: "end", boardingBasis: "full_month" }] } as Partial<State>);
  s.horses = [{ id: H, name: "نجمة", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01",
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "full_month" }],
    serviceCharges: [{ id: "c1", serviceId: "vet", name: "بيطار", billing: "per_use", date: "2026-11-20", quantity: 1, unitPrice: 250, amount: 250 }] }];
  const problem = accountingStartProblem(s, "2026-12", "2026-12-01").problem;
  seen("مراجعة-٩ الرسالة", problem);
  assert.match(problem, /نجمة/);
  assert.match(problem, /850\.00/);
});

test("مراجعة-١٠ (Codex ٢): بيانات الإصدار السابق: ديسمبر أُقفل بإيواء نوفمبر وحده، فخدمة نوفمبر 200 بلا إيراد بعد التحديث", () => {
  let s = stable({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
  s = add(s, { entryDate: "2026-11-01", dueDate: "2026-12-01" }, "2026-11-02");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "rv10_svc", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-11-02"));
  s = edit(s, { dueDate: "2026-11-01" }, "2026-12-02");
  // ما كتبه الإصدار السابق عند إقفال ديسمبر: إيراد 1,400 بلا priorServices (يُصنع بإقفال ديسمبر ثم حذف الحقل كما كان غائبًا).
  s = applyCommand(s, admin, { action: "horse.save", requestId: "rv10_jan", data: horseData({ name: "غيمة", entryDate: "2027-01-05", dueDate: "2027-01-05" }) }, at("2027-01-05"));
  const decP = s.financialPeriods.find((p) => p.id === "2026-12")!;
  const summary = decP.summary;
  summary.revenue -= summary.priorServices; delete summary.priorServices;
  for (const r of summary.horses as Row[]) if (r.id === H) { r.revenue -= r.priorServices || 0; delete r.priorServices; }
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، ح-1): الإصدار السابق كان يحفظ سجل «أشهر سابقة» بلا مبلغين ({month, recognizedIn})، فيُزالان هنا
  // كما كانت البيانات الحية. (حكم المدير على Cx٢: لا كود خاص؛ قراءة السجل القديم في priorBoardingPlan تعترف بالـ200 مرة واحدة.)
  for (const e of (horse(s).priorBoarding || []) as Row[]) { delete e.boarding; delete e.services; }
  const after = edit(s, { notes: "حفظ بعد التحديث" }, "2027-01-06");
  const claimed = Math.round(horseAccount(after, horse(after), "2027-01-06", "2026-12-31").items.reduce((n, x) => n + x.amount * 100, 0)) / 100;
  const nov = Number(after.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses?.find((r: Row) => r.id === H)?.revenue || 0);
  const dec = Number((after.financialPeriods.find((p) => p.id === "2026-12")!.summary.horses as Row[]).find((r) => r.id === H)?.revenue || 0);
  const jan = horseFinance(after, horse(after), "2027-01");
  seen("مراجعة-١٠ [مطالبة نوفمبر+ديسمبر، تقرير نوفمبر، تقرير ديسمبر، يناير priorServices]", [claimed, nov, dec, jan.priorServices]);
  assert.equal(nov + dec + jan.priorServices, claimed, "كل ما يطالب به الكشف معترف به مرة واحدة");
  // وإعادة الحفظ مرتين لا تكرر التسوية.
  const again = edit(edit(after, { notes: "مرة ثانية" }, "2027-01-07"), { name: "نجمة" }, "2027-01-08");
  assert.equal(horseFinance(again, horse(again), "2027-01").priorServices, 200);
});
