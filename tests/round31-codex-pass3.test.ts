// إسطبلي (الجولة ٣١، المراجعة المستقلة): التحقق بالاختبار من ملاحظات Codex على الإصلاح الثالث (dl/r31c-codex-review.md).
// كل اختبار يعيد سيناريو الملاحظة على HEAD. الاختبار الفاشل = ملاحظة مؤكدة (هدف للمنفّذ)، والناجح = مرفوضة أو خارج الجولة.
// القسم في dl/r31-review.md: «تحقق ملاحظات Codex، الدورة الثالثة». الأرقام في سطور [r31-cx3].
import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyServiceCommand } from "./legacy-service";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { closedMonthsCharge, horseFormCheck, horseFormPayload, billingStartDate } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx3_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx3] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const pool = (price = 200) => ({ services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price, unit: "" }] } as Partial<State>);
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin, id = H) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s, id) as Row;
  return applyCommand(s, actor, { action: "horse.save", id, requestId: "cx3_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "cx3_roll_" + ++seq }, at(day));
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
/** المستحق (حلّ موعده ولم يُسدَّد) على مالك في يوم: مجموع كشوف خيله. */
const ownerDue = (s: State, ownerId: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => { const a = horseAccount(s, h, day); return n + a.arrears + a.dueNow; }, 0) * 100) / 100;
const due = (s: State, day: string, id = H) => { const a = horseAccount(s, horse(s, id), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
/** طلب إيواء مقبول (الخيل request_<id> بلا boardingHistory)، بداية احتسابه شهر `startMonth`. */
const acceptedHorse = (s: State, rid: string, day: string, startMonth?: string) => {
  s = applyCommand(s, fahad, { action: "request.create", requestId: rid, data: { horseName: "مهرة", age: "3", requestType: "boarding", paymentTiming: "end" } }, at(day));
  s = applyCommand(s, admin, { action: "request.review", id: rid, requestId: rid + "_rev", data: { status: "awaiting_owner_approval", boardingFee: 600,
    ...(startMonth ? { billingStartMonth: startMonth } : {}) } }, at(day));
  return applyCommand(s, fahad, { action: "request.accept", id: rid, requestId: rid + "_acc", data: { expectedOffer: 1, expectedDay: day } }, at(day));
};

test("Cx٣-١ (مؤكد): الموظف يغيّر مالك الخيل فينقل 600 حلّ موعدها من فهد إلى سعد", () => {
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  const r = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-20", employee));
  seen("Cx٣-١ [فهد قبل، سعد قبل، مقبول؟، فهد بعد، سعد بعد]", [ownerDue(s, "fahad", "2026-12-20"), ownerDue(s, "saad", "2026-12-20"),
    r.error || "قُبل", r.state && ownerDue(r.state, "fahad", "2026-12-20"), r.state && ownerDue(r.state, "saad", "2026-12-20")]);
  assert.ok(r.error, "الموظف لا يُزيل من كشف مالك مستحقًا حلّ موعده (القاعدة ٤) ولو بنقله إلى مالك آخر");
});

test("Cx٣-٢ (مؤكد، يحتاج حكمًا): الموظف يصحح الدخول إلى أول الشهر فيرتفع مستحق حلّ موعده 160 ← 310", () => {
  let s = add(stable(pool(310)), { entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-16");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "cx3_pool", data: { services: [{ serviceId: "pool", price: 310 }] } }, at("2027-01-16"));
  const r = tryRun(() => edit(s, { entryDate: "2027-01-01", dueDate: "2027-01-01" }, "2027-01-20", employee));
  seen("Cx٣-٢ [قبل، مقبول؟، بعد]", [due(s, "2027-01-20"), r.error || "قُبل", r.state && due(r.state, "2027-01-20")]);
  assert.ok(r.error, "«الموظف يسجل، والتصحيح للمدير ونائبه»: تصحيح يغيّر مبلغًا حلّ موعده (زيادة أو نقصًا) لمالك الإسطبل ونائبه");
});

test("Cx٣-٣ (خارج الجولة، فاشل عمدًا: عيب قائم قبل الجولة ٣١): إنشاء خيل بمعرف عملية يساوي معرف خيل قائم (request_…) يستبدله", () => {
  let s = acceptedHorse(stable(), "cx3req", "2026-12-01");
  const hid = "request_cx3req";
  const before = due(s, "2026-12-31", hid);
  const r = tryRun(() => add(s, { name: "بديل", boardingFee: 0 }, "2026-12-02", employee, hid));
  seen("Cx٣-٣ [مستحق الخيل القائم آخر ديسمبر، مقبول؟، الاسم والرسوم بعد]", [before, r.error || "قُبل",
    r.state && [horse(r.state, hid).name, horse(r.state, hid).boardingFee, due(r.state, "2026-12-31", hid)]]);
  assert.ok(r.error || horse(r.state!, hid).name === "مهرة", "الإنشاء لا يستبدل خيلًا قائمًا");
});

test("Cx٣-٤ (خارج الجولة): نموذج قديم يحفظ ملاحظة بعد أن صفّر النائب الرصيد فيعيد 450", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const openedBy = horse(s); // مالك الإسطبل فتح النموذج هنا
  const values = { ...openedBy, openingAmount: "450", notes: "ملاحظة" };
  const cleared = edit(s, { openingAmount: "0" }, "2026-11-03", deputy);
  const r = tryRun(() => applyCommand(cleared, admin, { action: "horse.save", id: H, requestId: "cx3_stale",
    data: horseFormPayload(s, openedBy, values, "2026-11-03", "admin") }, at("2026-11-03")));
  seen("Cx٣-٤ [بعد التصفير، بعد حفظ الملاحظة]", [horse(cleared).openingBalance ?? null, r.state && horse(r.state).openingBalance]);
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، الحكم E): كان الاختبار يثبت «آخر حفظ يغلب» (تعود 450). صار النموذج يرسل expectedRevision
  // (updatedAt الخيل حين فُتح)، فيرفض الخادم الحفظ القديم برسالة واضحة، ويبقى الرصيد مصفّرًا.
  assert.equal(horse(cleared).openingBalance, undefined, "النائب صفّر الرصيد");
  assert.equal(r.error, "تغيّرت بيانات هذا الخيل بعد فتح النموذج. أغلق النموذج وافتحه من جديد ثم عدّل.");
  assert.equal(r.state, undefined, "الرصيد يبقى 0");
});

test("Cx٣-٥ (مرفوض): خيل من طلب إيواء: له سجل رسوم، ومعاينة نوفمبر المقفل برسمه 600 = الحفظ (لا برسم يناير 900)", () => {
  let s = acceptedHorse(stable(), "cx3fee", "2026-11-10", "2026-12");
  const hid = "request_cx3fee";
  s = rollover(s, "2026-12-02");
  const values = { ...horse(s, hid), dueDate: "2026-11-10", boardingFee: 900, feeFromMonth: "2027-01" };
  const preview = closedMonthsCharge(s, values, "2026-12-03");
  const saved = edit(s, { dueDate: "2026-11-10", boardingFee: 900, feeFromMonth: "2027-01" }, "2026-12-03", admin, hid);
  const entries = ((horse(saved, hid).priorBoarding || []) as Row[]).filter((e) => e.recognizedIn === "2026-12");
  const boarding = entries.reduce((n, e) => n + Number(e.boarding || 0), 0);
  seen("Cx٣-٥ [سجل الرسوم قبل، المعاينة، المثبت]", [horse(s, hid).boardingHistory ?? null, preview, boarding]);
  assert.deepEqual(horse(s, hid).boardingHistory, [{ month: "0000-00", fee: 600, policy: "full_month" }], "قبول الطلب يكتب سجل الرسوم");
  assert.deepEqual([preview?.amount, boarding], [600, 600], "المعاينة = الحفظ");
});

test("Cx٣-٦ (مؤكد، يحتاج حكمًا): معاينة الموظف لا تعرض إيراد نوفمبر المقفل الذي يثبته الحفظ", () => {
  let s = add(stable(), { entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-10-01", admin, "cx3_other");
  s = rollover(s, "2026-11-02");
  s = rollover(s, "2026-12-02"); // نوفمبر مقفل
  const view = visibleState(s, employee);
  const values = horseData({ entryDate: "2026-11-05", dueDate: "2026-11-05" });
  const preview = closedMonthsCharge(view, values, "2026-12-03");
  const saved = add(s, { entryDate: "2026-11-05", dueDate: "2026-11-05" }, "2026-12-03", employee);
  const boarding = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  seen("Cx٣-٦ [فترات حالة الموظف، المعاينة، المثبت]", [view.financialPeriods.length, preview, boarding]);
  assert.equal(preview?.amount ?? 0, boarding, "معاينة الموظف = الحفظ");
});

test("Cx٣-٧ (مؤكد): فحص النموذج لا يعرض رفض تصحيح الدخول على شهر مدفوع جزئيًا", () => {
  let s = add(stable(), { entryDate: "2026-11-25", dueDate: "2026-11-25", boardingFee: 620, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-02");
  s = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "cx3_pay", data: { paymentType: "partial", periods: [], amount: 50,
    paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  const values = { ...horse(s), entryDate: "2026-11-26" };
  const check = horseFormCheck(s, values, "2026-12-03");
  const r = tryRun(() => edit(s, { entryDate: "2026-11-26" }, "2026-12-03"));
  seen("Cx٣-٧ [فحص النموذج، رسالة الحفظ]", [check, r.error]);
  assert.ok(r.error, "الحفظ يُرفض");
  assert.equal(check.problem, r.error, "النموذج يعرض سبب الرفض نفسه قبل الحفظ");
});

test("Cx٣-٨ (مرفوض): بداية محفوظة في منتصف شهر غير شهر الدخول: النموذج يحاكي أول الشهر، بلا أثر ظاهر؛ و«رصيد سابق حتى 14 نوفمبر» لا يُنشأ", () => {
  // دخول 15 نوفمبر وبداية 15 نوفمبر «بعدد أيام الإقامة»، ثم صُحح الدخول إلى 5 سبتمبر (البداية تبقى 15 نوفمبر). نوفمبر يُقفل.
  let s = add(stable(), { entryDate: "2026-11-15", dueDate: "2026-11-15", billingPolicy: "per_day" }, "2026-11-15");
  s = edit(s, { entryDate: "2026-09-05" }, "2026-11-16");
  s = rollover(s, "2026-12-02");
  const h = horse(s);
  // ما يبنيه BillingStartQuestion: الشهر المحفوظ (savedHorseBilling) ثم billingStartDate(الدخول، الشهر).
  const rebuilt = billingStartDate(String(h.entryDate), String(h.dueDate).slice(0, 7));
  const preview = closedMonthsCharge(s, { ...h, name: "نجمة الشمال", dueDate: rebuilt }, "2026-12-03");
  const r = tryRun(() => edit(s, { name: "نجمة الشمال" }, "2026-12-03"));
  seen("Cx٣-٨ [البداية المحفوظة، المعاد بناؤها، مشكلة المعاينة، الحفظ]", [h.dueDate, rebuilt, preview?.problem, r.error || "قُبل"]);
  assert.ok(!r.error, "حفظ الاسم يُقبل");
  // الفرق كامن (المحاكاة بأول الشهر 2026-11-01 والمرسل 2026-11-15)، والإرجاع يزيد المطالبة فلا يطلق تحذيرًا ولا رفضًا للموظف.
  assert.equal(rebuilt, "2026-11-01");
  assert.deepEqual(horseFormCheck(s, { ...h, name: "نجمة الشمال", dueDate: rebuilt }, "2026-12-03", "employee"), { warning: "", problem: "", amount: 0 });
  // سيناريو Codex يفترض رصيدًا حتى 14 نوفمبر لبداية 15 نوفمبر؛ الخادم يؤرخ الرصيد بآخر الشهر السابق للبداية دائمًا (31 أكتوبر).
  const o = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-15", billingPolicy: "per_day", openingAmount: "450" }, "2026-11-02", admin, "cx3_open15");
  assert.equal(horse(o, "cx3_open15").openingBalance.dueDate, "2026-10-31");
  assert.ok(!preview?.problem, "لا تعرض المعاينة رفضًا لحفظ يُقبل");
});

test("Cx٣-٩ (مرفوض): مبلغ أقل من نصف هللة من مالك الإسطبل يمحو الرصيد، والموظف لا يستطيعه", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const owner = tryRun(() => edit(s, { openingAmount: "0.004" }, "2026-11-03"));
  const staff = tryRun(() => edit(s, { openingAmount: "0.004" }, "2026-11-03", employee));
  const fee = tryRun(() => edit(s, { boardingFee: "600.004", feeFromMonth: "2026-12" }, "2026-11-03"));
  seen("Cx٣-٩ [مالك الإسطبل، الموظف، رسوم 600.004]", [owner.error || horse(owner.state!).openingBalance || null, staff.error || "قُبل",
    fee.error || horse(fee.state!).boardingFee]);
  assert.ok(staff.error, "الموظف لا يمحو الرصيد");
  // مالك الإسطبل يملك المحو أصلًا بصفر صريح؛ والتقريب إلى الهللة سلوك عام لكل المبالغ منذ الجولة ٢٧ (الرسوم كذلك).
});
