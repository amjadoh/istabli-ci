// إسطبلي (الجولة ٣١، المراجعة المستقلة): التحقق بالاختبار من ملاحظات Codex على الإصلاح الرابع (dl/r31d-codex-review.md، ef744ba..f667c2a).
// الفاشل = ملاحظة مؤكدة (هدف للمنفّذ)، والناجح = مرفوضة أو خارج الجولة. Cx٤-٢ وCx٤-٤ مكرران (د٤-ع٢ ود٤-ع٣) فلا اختبار لهما هنا.
// القسم في dl/r31-review.md: «تحقق ملاحظات Codex، الدورة الرابعة». الأرقام في سطور [r31-cx4].
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, HORSE_CHANGED_SINCE_OPENED, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { billingPreview, closedMonthsCharge, defaultBillingMonth, horseFormCheck, horseFormPayload } from "../src/billing-start";
import { horseFormRevision } from "../functions/src/horse-revision";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx4_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx4] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "cx4_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "cx4_roll_" + ++seq }, at(day));
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const due = (s: State, day: string) => { const a = horseAccount(s, horse(s), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };

test("Cx٤-١ (خارج الجولة، فاشل عمدًا): الموظف يحوّل مصروفًا على المالك إلى الإسطبل فيسقط 300 من كشف المالك (تستحق آخر الشهر)", () => {
  let s = add(stable(), { boardingFee: 0 }, "2026-12-01");
  const expense = { name: "زيارة بيطرية", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating",
    chargedTo: "owner", incurredAt: "2026-12-05" };
  s = applyCommand(s, admin, { action: "expense.save", requestId: "cx4_vet", data: expense }, at("2026-12-05"));
  const id = s.expenses.find((e) => e.name === "زيارة بيطرية")!.id;
  const r = tryRun(() => applyCommand(s, employee, { action: "expense.save", id, requestId: "cx4_vet_edit", data: { ...expense, chargedTo: "stable" } }, at("2026-12-10")));
  const items = horseAccount(s, horse(s), "2026-12-10", "2027-01-31").items.map((x) => [x.kind, x.dueDate, x.amount]);
  const owedAll = (x: State) => horseAccount(x, horse(x), "2026-12-10", "2027-01-31").items.reduce((n, i) => n + i.remaining, 0);
  seen("Cx٤-١ [بنود الكشف، المطلوب قبل، مقبول؟، بعد]", [items, owedAll(s), r.error || "قُبل", r.state && owedAll(r.state)]);
  assert.ok(r.error || owedAll(r.state!) === owedAll(s),
    "«الموظف يسجل، والتصحيح والإلغاء للمدير ونائبه»: تعديل مصروف يُسقط مستحقًا على المالك لمالك الإسطبل ونائبه");
});

test("Cx٤-٣ (مؤكد): الشهر الافتراضي في نموذج الموظف يقع في نوفمبر المقفل، وعند مالك الإسطبل ديسمبر", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01", admin, "cx4_other");
  s = rollover(s, "2026-12-02");
  const view = visibleState(s, employee);
  const months = [defaultBillingMonth(s, "2026-11-05"), defaultBillingMonth(view, "2026-11-05")];
  seen("Cx٤-٣ [مالك الإسطبل، الموظف، الأشهر المقفلة عند الموظف]", [...months, view.closedMonths]);
  assert.equal(months[0], "2026-12");
  assert.equal(months[1], months[0], "الافتراضي واحد: الشهر المقفل يُختار باليد (الجولة ٣٠، ق-1)");
});

test("Cx٤-٥ (مؤكد): الموظف يعدّل اسم خيل محسوب في نوفمبر المقفل: المعاينة تعرض 600 «أشهر سابقة» والحفظ صفر", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  const view = visibleState(s, employee);
  const preview = closedMonthsCharge(view, { ...horse(view), name: "نجمة الشمال" }, "2026-12-03");
  const saved = edit(s, { name: "نجمة الشمال" }, "2026-12-03", employee);
  const recognized = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  seen("Cx٤-٥ [معاينة الموظف، المثبت]", [preview, recognized]);
  assert.equal(preview?.amount ?? 0, recognized, "المعاينة = الحفظ");
});

test("Cx٤-٦ (مرفوض): كل شهر مقفل يحمل basis، فاستعلام الموظف لا يُسقط شهرًا مقفلًا", () => {
  let s = add(stable(), { entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-10-01");
  s = rollover(s, "2026-11-02");
  s = rollover(s, "2026-12-02");
  const closed = s.financialPeriods.filter((p) => p.closed);
  seen("Cx٤-٦ [الأشهر المقفلة، لها basis]", closed.map((p) => [p.id, !!p.basis && typeof p.basis === "object"]));
  assert.ok(closed.length >= 2 && closed.every((p) => p.basis && typeof p.basis === "object"));
});

test("Cx٤-٧ (مؤكد): المحو الصريح للرصيد مع إرجاع البداية: تحذير حذف 450 يحجب تنبيه الارتفاع 450 ← 1,200", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const values = { ...horse(s), dueDate: "2026-09-05", openingAmount: "" };
  const check = horseFormCheck(s, values, "2026-11-10");
  const saved = edit(s, { dueDate: "2026-09-05", openingAmount: "0" }, "2026-11-10");
  seen("Cx٤-٧ [الفحص، المستحق قبل، بعد]", [check, due(s, "2026-11-10"), due(saved, "2026-11-10")]);
  assert.ok(due(saved, "2026-11-10") > due(s, "2026-11-10"));
  assert.ok(check.warning.includes("1,200") || check.warning.includes("1200"), "حكم علم ١: يظهر تنبيه الارتفاع بالرقمين مع تحذير الحذف");
});

test("Cx٤-٨ (خارج الجولة): معاينة الإيواء تحسب نوفمبر وديسمبر برسم يناير 900 والحفظ 600", () => {
  let s = add(stable(), { entryDate: "2026-11-10", dueDate: "2026-12-01" }, "2026-11-10");
  s = rollover(s, "2026-12-02");
  const values = { ...horse(s), dueDate: "2026-11-10", boardingFee: 900, feeFromMonth: "2027-01" };
  const lines = billingPreview(s, values, "2026-12-03")!.lines.join(" ");
  const saved = edit(s, { dueDate: "2026-11-10", boardingFee: 900, feeFromMonth: "2027-01" }, "2026-12-03");
  const boarding = horseAccount(saved, horse(saved), "2026-12-03", "2026-12-31").items.filter((x) => x.kind === "boarding").map((x) => x.amount);
  seen("Cx٤-٨ [سطر المعاينة، إيواء الكشف بعد الحفظ]", [lines, boarding]);
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، حكم المدير ٩): كان يثبت المعاينة 1,800 (سجل رسوم واحد بسعر النموذج). صارت المعاينة تسعّر كل شهر
  // برسومه السارية من سجل الرسوم الذي يكتبه الحفظ، فتساوي الكشف: 600 + 600 = 1,200.
  assert.deepEqual(boarding, [600, 600]);
  assert.ok(lines.includes("1,200") && !lines.includes("1,800") && !lines.includes("900"), "المعاينة = الكشف بعد الحفظ");
});

test("Cx٤-٩ (مؤكد، منخفض): الفحص يأخذ البصمة من الحالة الحالية فيعرض 160 ← 310، والحفظ يُرفض بالبصمة القديمة", () => {
  let s = add(stable({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 310, unit: "" }] } as Partial<State>),
    { entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-16");
  s = applyCommand(s, admin, { action: "horse.services.save", id: H, requestId: "cx4_pool", data: { services: [{ serviceId: "pool", price: 310 }] } }, at("2027-01-16"));
  const opened = horse(s); // مالك الإسطبل يفتح النموذج
  const later = edit(s, { notes: "ملاحظة النائب" }, "2027-01-20", deputy); // النائب يعدّل، وتصل الحالة إلى التطبيق
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ١ و٧): البصمة صارت تجزئة حقول النموذج، يضعها App.tsx في قيم النموذج لحظة فتحه
  // (formRevision)؛ فقيم النموذج هنا تحملها كما في التطبيق. كانت القيم بلا بصمة (البصمة updatedAt من الخيل نفسه).
  const values = { ...opened, formRevision: horseFormRevision(opened), entryDate: "2027-01-01", dueDate: "2027-01-01" };
  const check = horseFormCheck(later, values, "2027-01-20");
  const r = tryRun(() => applyCommand(later, admin, { action: "horse.save", id: H, requestId: "cx4_stale",
    data: horseFormPayload(later, opened, values, "2027-01-20", "admin") }, at("2027-01-20")));
  seen("Cx٤-٩ [الفحص، الحفظ]", [check, r.error || "قُبل"]);
  assert.equal(r.error, HORSE_CHANGED_SINCE_OPENED);
  assert.ok(!check.warning || check.problem === HORSE_CHANGED_SINCE_OPENED, "الفحص يعرض ما سيحدث عند الحفظ (نموذج قديم)، لا ارتفاعًا لن يُحفظ");
});
