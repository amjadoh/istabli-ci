// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة الخامسة): هجوم على أحكام المدير ١–٩ (الإصلاح الخامس، f667c2a..39cb191).
// الفاشل = عيب مؤكد حتى يُصلح؛ والناجح يثبت سلامة المسار. الأرقام في سطور [r31-p5]. القسم: dl/r31-review.md «الدورة الخامسة».
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, HORSE_CHANGED_SINCE_OPENED, EXPENSE_AMOUNT_STAFF, EXPENSE_OWNER_BILLED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { boardingTerms } from "../functions/src/boarding";
import { horseFormRevision } from "../functions/src/horse-revision";
import { billingPreview, defaultBillingMonth, horseFormCheck, horseFormPayload } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p5_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p5] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State) => s.horses.find((x) => x.id === H)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p5_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
/** حفظ من نموذج فُتح على `opened` (بصمته formRevision كما يضعها App.tsx)، على الحالة `s`. */
const submitFrom = (s: State, opened: Row, changes: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: "p5_form_" + ++seq,
    data: horseFormPayload(s, opened, { ...opened, formRevision: horseFormRevision(opened), ...changes }, day, actor.role) }, at(day));
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "p5_roll_" + ++seq }, at(day));
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const due = (s: State, day: string) => { const a = horseAccount(s, horse(s), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
const fmt = (n: number) => n.toLocaleString("en-US");
const require_rev = (s: State, id: string) => accountRevision(s, s.horses.find((h) => h.id === id)!);

test("د٥-١ (الحكم ١): النائب يجدول رسومًا جديدة من فبراير، ثم يحفظ مالك الإسطبل ملاحظة من نموذج فُتح قبلها", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = horse(s);
  const scheduled = edit(s, { boardingFee: 700, feeFromMonth: "2027-02" }, "2026-12-05", deputy);
  const feb = (x: State) => boardingTerms(horse(x), "2027-02").fee;
  const r = tryRun(() => submitFrom(scheduled, opened, { notes: "ملاحظة" }, "2026-12-06"));
  seen("د٥-١ [البصمة تغيّرت؟، رسوم فبراير بعد الجدولة، الحفظ القديم، رسوم فبراير بعده]",
    [horseFormRevision(horse(scheduled)) !== horseFormRevision(opened), feb(scheduled), r.error || "قُبل", r.state && feb(r.state)]);
  assert.ok(r.error === HORSE_CHANGED_SINCE_OPENED || feb(r.state!) === 700, "النموذج القديم لا يمحو رسومًا جدولها غيره");
});

test("د٥-٢ (الحكم ١): القيود الآلية لا تمنع الحفظ: الخدمة المجدولة، والدفعة على خيل آخر، والإقفال", () => {
  let s = add(stable(), { paymentTiming: "start" }, "2026-11-01");
  s = add(s, { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01", admin, "p5_other");
  const opened = horse(s);
  s = applyCommand(s, admin, { action: "income.pay", id: "p5_other", requestId: "p5_pay_other", data: { paymentType: "partial", periods: [], amount: 100,
    paidAt: "2026-11-05", method: "cash", expectedRevision: require_rev(s, "p5_other") } }, at("2026-11-05"));
  s = rollover(s, "2026-12-02");
  const r = tryRun(() => submitFrom(s, opened, { notes: "بعد الإقفال" }, "2026-12-03"));
  seen("د٥-٢ [الحفظ بعد دفعة على خيل آخر وإقفال نوفمبر]", r.error || "قُبل");
  assert.ok(!r.error);
});

test("د٥-٣ (الحكم ١): دفعة على الخيل نفسه تغيّر «موعد الاستحقاق» المحفوظ: النموذج المفتوح قبلها يُرفض برسالة النموذج القديم", () => {
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "start" }, "2026-11-01");
  const opened = horse(s);
  const paid = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "p5_pay_self", data: { paymentType: "partial", periods: [], amount: 600,
    paidAt: "2026-11-02", method: "cash", expectedRevision: require_rev(s, H) } }, at("2026-11-02"));
  const r = tryRun(() => submitFrom(paid, opened, { notes: "ملاحظة" }, "2026-11-03"));
  seen("د٥-٣ [الموعد قبل/بعد الدفعة، الحفظ]", [opened.dueDate, horse(paid).dueDate, r.error]);
  // الرفض صحيح (الدفعة غيّرت حقلًا محفوظًا يرسله النموذج، dueDate)، ورسالته تطلب إعادة الفتح، وبعدها يُقبل.
  assert.equal(r.error, HORSE_CHANGED_SINCE_OPENED);
  assert.ok(!tryRun(() => submitFrom(paid, horse(paid), { notes: "ملاحظة" }, "2026-11-03")).error, "بعد إعادة الفتح يُقبل");
});

test("د٥-٤ (الحكم ١): خيل قديم بلا بعض الحقول: البصمة واحدة على التطبيق والخادم، وحفظ بلا بصمة يمر بلا حماية", () => {
  const s = add(stable(), {}, "2026-12-01");
  const legacy = { ...horse(s) } as Row;
  delete legacy.registrationNum; delete legacy.notes; delete legacy.photoURL; delete legacy.feeding;
  const t = { ...s, horses: [legacy] } as State;
  const r = tryRun(() => submitFrom(t, legacy, { name: "نجمة الشمال" }, "2026-12-02"));
  seen("د٥-٤ [بصمة القديم، الحفظ]", [horseFormRevision(legacy), r.error || "قُبل"]);
  assert.ok(!r.error);
  // ما يبقى بلا بصمة: horse.save بلا expectedRevision (بتصميم الحكم E: النموذج وحده يرسلها).
  assert.ok(!tryRun(() => edit(t, { name: "بلا بصمة" }, "2026-12-02")).error);
});

test("د٥-٥ (الحكم ٨): الموظف يسجل مصروفًا جديدًا على المالك، ولا يغيّر مبلغ مصروف مسجّل، ولا يعدّل بند المالك ولا يحوّل إليه ولا يحذف", () => {
  let s = add(stable(), {}, "2026-12-01");
  const ownerExp = { name: "زيارة بيطرية", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" };
  const stableExp = { name: "صيانة", cost: 200, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "stable", incurredAt: "2026-12-05" };
  const created = tryRun(() => applyCommand(s, employee, { action: "expense.save", requestId: "p5_exp_owner", data: ownerExp }, at("2026-12-05")));
  assert.ok(!created.error, "تسجيل مصروف جديد على المالك مسموح للموظف: " + created.error);
  s = applyCommand(created.state!, employee, { action: "expense.save", requestId: "p5_exp_stable", data: stableExp }, at("2026-12-05"));
  const oid = s.expenses.find((e) => e.name === "زيارة بيطرية")!.id, sid = s.expenses.find((e) => e.name === "صيانة")!.id;
  const results = {
    stableAmount: tryRun(() => applyCommand(s, employee, { action: "expense.save", id: sid, requestId: "p5_expense_1", data: { ...stableExp, cost: 250, notes: "فاتورة" } }, at("2026-12-06"))).error || "قُبل",
    stableToOwner: tryRun(() => applyCommand(s, employee, { action: "expense.save", id: sid, requestId: "p5_expense_2", data: { ...stableExp, chargedTo: "owner" } }, at("2026-12-06"))).error,
    ownerEdit: tryRun(() => applyCommand(s, employee, { action: "expense.save", id: oid, requestId: "p5_expense_3", data: { ...ownerExp, cost: 100 } }, at("2026-12-06"))).error,
    ownerToStable: tryRun(() => applyCommand(s, employee, { action: "expense.save", id: oid, requestId: "p5_expense_4", data: { ...ownerExp, chargedTo: "stable" } }, at("2026-12-06"))).error,
    ownerDelete: tryRun(() => applyCommand(s, employee, { action: "expense.delete", id: oid, requestId: "p5_expense_5", data: {} }, at("2026-12-06"))).error,
  };
  seen("د٥-٥", results);
  // إسطبلي (العطل 8، ٢٢ ديسمبر): كان مقبولًا (200 ← 250)، ويخالف D-032 بنص أمجد «وما يقدر يغيّر مبلغ مسجّل» (٢١ ديسمبر، الأحدث).
  assert.equal(results.stableAmount, EXPENSE_AMOUNT_STAFF);
  assert.equal(results.stableToOwner, EXPENSE_OWNER_BILLED_STAFF);
  assert.equal(results.ownerEdit, EXPENSE_OWNER_BILLED_STAFF);
  assert.equal(results.ownerToStable, EXPENSE_OWNER_BILLED_STAFF);
  assert.ok(results.ownerDelete, "الحذف لمالك الإسطبل");
});

test("د٥-٦ (الحكم ٣): الموظف يرى معرّفات الأشهر فقط، ومالك الخيل لا يرى الجديد", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  const v = visibleState(s, employee), o = visibleState(s, fahad);
  seen("د٥-٦ [مقفلة، مفتوحة عند الموظف؛ مفاتيح جديدة عند المالك]", [v.closedMonths, v.openMonths, [o.closedMonths, o.openMonths]]);
  assert.ok([...(v.closedMonths || []), ...(v.openMonths || [])].every((m) => /^\d{4}-\d{2}$/.test(m)));
  assert.equal((v.financialPeriods || []).length, 0);
  assert.equal(o.closedMonths, undefined);
  assert.equal(o.openMonths, undefined);
});

test("د٥-٧ (الحكم ٩): المعاينة تسعّر كل شهر برسومه: عدة تغييرات، ورسم صفر، = الكشف بعد الحفظ", () => {
  let s = add(stable(), { entryDate: "2026-10-10", dueDate: "2026-12-01" }, "2026-10-10");
  s = edit(s, { boardingFee: 700, feeFromMonth: "2026-11" }, "2026-10-12");
  s = edit(s, { boardingFee: 0, feeFromMonth: "2026-12" }, "2026-10-12");
  // الإرجاع إلى أكتوبر قبل أي إقفال (لا تقرير مقفل)، والرسوم 900 من مارس.
  const values = { ...horse(s), dueDate: "2026-10-10", boardingFee: 900, feeFromMonth: "2027-03" };
  const lines = billingPreview(s, values, "2026-12-03")!.lines.join(" ");
  const saved = edit(s, { dueDate: "2026-10-10", boardingFee: 900, feeFromMonth: "2027-03" }, "2026-12-03");
  const boarding = horseAccount(saved, horse(saved), "2026-12-03", "2026-12-31").items.filter((x) => x.kind === "boarding").map((x) => x.amount);
  const total = boarding.reduce((n, x) => n + x, 0);
  seen("د٥-٧ [المعاينة، الكشف]", [lines, boarding]);
  assert.ok(lines.includes(fmt(total)), `المعاينة تذكر الإجمالي ${fmt(total)}`);
});

test("د٥-٨ (الحكم ٢): إخراج الموظف حول منتصف الليل بتوقيت الرياض", () => {
  const s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-01");
  const night = "2026-12-20T21:30:00Z"; // 00:30 يوم 21 ديسمبر بتوقيت الرياض
  const exit = (day: string) => tryRun(() => applyCommand(s, employee, { action: "horse.checkout", id: H, requestId: "p5_exit_" + ++seq,
    data: { exitReason: "customer_request", exitDate: day } }, night));
  const today = exit("2026-12-21"), yesterday = exit("2026-12-20");
  seen("د٥-٨ [خروج بتاريخ اليوم (21)، بتاريخ أمس (20)]", [today.error || `قُبل: ${due(s, "2026-12-21")} ← ${due(today.state!, "2026-12-21")}`, yesterday.error || "قُبل"]);
  assert.ok(!today.error, "خروج بتاريخ اليوم (الرياض) تسجيل مقبول");
  assert.ok(yesterday.error, "خروج بتاريخ أمس يمر بالحارس A ويُرفض لأنه يُنقص ما حلّ موعده");
});

test("د٥-٩ (الحكم ٧): الفحص يعرض رفض النموذج القديم فور اختلاف البصمة الحية", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = horse(s);
  const later = edit(s, { notes: "تعديل النائب" }, "2026-12-02", deputy);
  const check = horseFormCheck(later, { ...opened, formRevision: horseFormRevision(opened), name: "نجمة الشمال" }, "2026-12-02");
  assert.equal(check.problem, HORSE_CHANGED_SINCE_OPENED);
});

test("د٥-١٠ (الحكم ١): تغيير أساس مجدول من فبراير ثم حفظ من نموذج قديم لا يمحوه", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = horse(s);
  const scheduled = edit(s, { billingPolicy: "per_day", feeFromMonth: "2027-02" }, "2026-12-05", deputy);
  const feb = (x: State) => boardingTerms(horse(x), "2027-02").policy;
  const r = tryRun(() => submitFrom(scheduled, opened, { notes: "ملاحظة" }, "2026-12-06"));
  seen("د٥-١٠ [البصمة تغيّرت؟، أساس فبراير بعد الجدولة، الحفظ القديم، أساس فبراير بعده]",
    [horseFormRevision(horse(scheduled)) !== horseFormRevision(opened), feb(scheduled), r.error || "قُبل", r.state && feb(r.state)]);
  assert.ok(r.error === HORSE_CHANGED_SINCE_OPENED || feb(r.state!) === "per_day", "النموذج القديم لا يمحو أساسًا جدوله غيره");
});

test("د٥-١١ (مؤكد، فاشل عمدًا؛ قرار الجولة ٣٠ ق-1 والحكم ٤): أول يوم من شهر جديد ونوفمبر لم يُقفل بعد: الافتراضي لا يقع في شهر سيقفله الحفظ", () => {
  // آخر أمر في نوفمبر؛ في 2 ديسمبر يفتح مالك الإسطبل والموظف نموذج خيل دخل 5 نوفمبر.
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "p5_nov");
  const months = [defaultBillingMonth(s, "2026-11-05"), defaultBillingMonth(visibleState(s, employee), "2026-11-05")];
  // الحفظ بالافتراضي يقفل نوفمبر أولًا ثم يحمّل المالك نوفمبر 600 متأخرة («رسوم إيواء عن أشهر سابقة»).
  const saved = add(s, { entryDate: "2026-11-05", dueDate: months[0] === "2026-11" ? "2026-11-05" : months[0] + "-01" }, "2026-12-02");
  seen("د٥-١١ [افتراضي مالك الإسطبل، الموظف، نوفمبر مقفل بعد الحفظ، المتأخر]",
    [...months, saved.financialPeriods.find((p) => p.id === "2026-11")?.closed, due(saved, "2026-12-02")]);
  assert.deepEqual(months, ["2026-12", "2026-12"], "الشهر الذي سيُقفل عند الحفظ يُختار باليد كالمقفل");
});
