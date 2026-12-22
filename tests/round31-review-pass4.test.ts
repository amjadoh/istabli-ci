// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة الرابعة): هجوم على أحكام المدير A–E (الإصلاح الرابع، ef744ba..HEAD).
// الفاشل = عيب مؤكد حتى يُصلح؛ والناجح يثبت سلامة المسار. الأرقام في سطور [r31-p4]. القسم: dl/r31-review.md «الدورة الرابعة».
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, HORSE_ID_EXISTS, HORSE_CHANGED_SINCE_OPENED, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { agreedSchedule } from "../functions/src/service-schedule";
import { closedMonthsCharge, horseFormPayload } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p4_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p4] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin, id = H, instant?: string) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s, id) as Row;
  return applyCommand(s, actor, { action: "horse.save", id, requestId: "p4_edit_" + ++seq, data: { ...h, ...data } }, instant || at(day));
};
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "p4_roll_" + ++seq }, at(day));
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const due = (s: State, day: string, id = H) => { const a = horseAccount(s, horse(s, id), day); return Math.round((a.arrears + a.dueNow) * 100) / 100; };

test("د٤-١ (A): حدود اليوم: مستحق موعده اليوم يُحسب، وغدًا لا يُحسب", () => {
  // «أول كل شهر»: ديسمبر يستحق 1 ديسمبر. في 1 ديسمبر نفسه تقديم البداية يُزيل 600 حلّت اليوم: يُرفض.
  const start = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  const today = tryRun(() => edit(start, { dueDate: "2027-01-01" }, "2026-12-01", employee));
  // «آخر كل شهر»: ديسمبر يستحق 31 ديسمبر. في 30 ديسمبر لم يحل بعد: يُقبل (الحكم «ما حلّ موعده»)؛ وفي 31 ديسمبر: يُرفض.
  const end = add(stable(), {}, "2026-12-01");
  const eve = tryRun(() => edit(end, { dueDate: "2027-01-01" }, "2026-12-30", employee));
  const last = tryRun(() => edit(end, { dueDate: "2027-01-01" }, "2026-12-31", employee));
  seen("د٤-١ [موعده اليوم، قبل موعده بيوم، يوم موعده]", [today.error || "قُبل", eve.error || "قُبل", last.error || "قُبل"]);
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): المقياس صار كل بنود الكشف (حلّ موعدها أو لم يحل)، فقبل الموعد بيوم يُرفض أيضًا؛ كان يُقبل،
  // وبه كان الموظف ينقل مطالبة بين مالكين بتعديلات متتابعة.
  assert.ok(today.error && last.error && eve.error);
});

test("د٤-٢ (A): طرق أخرى للموظف: الرسوم والأساس والموعد ومالك الخيل، وإخراج الخيل بتاريخ سابق", () => {
  const s = add(stable(), { paymentTiming: "start", billingPolicy: "per_day" }, "2026-12-01"); // 600 حلّت 1 ديسمبر
  const out: Record<string, string> = {};
  for (const [label, data] of [
    ["الرسوم من هذا الشهر", { boardingFee: 300, feeFromMonth: "2026-12" }], ["الأساس من هذا الشهر", { billingPolicy: "full_month", feeFromMonth: "2026-12" }],
    ["موعد الاستحقاق إلى آخر الشهر", { paymentTiming: "end" }], ["مالك آخر", { ownerId: "saad" }],
  ] as [string, Record<string, unknown>][]) {
    const r = tryRun(() => edit(s, data, "2026-12-20", employee));
    out[label] = r.error ? "رُفض" : `قُبل: فهد ${due(r.state!, "2026-12-20")}`;
    if (!r.error) assert.equal(due(r.state!, "2026-12-20"), 600, `${label}: إن قُبل فلا يتغير المستحق`);
  }
  // إخراج الخيل («الشهر بعدد أيام الإقامة») بتاريخ 2 ديسمبر من الموظف: أمر horse.checkout لا يمر بحارس الحكم A.
  const checkout = tryRun(() => applyCommand(s, employee, { action: "horse.checkout", id: H, requestId: "p4_checkout",
    data: { exitReason: "customer_request", exitDate: "2026-12-02" } }, at("2026-12-20")));
  out["إخراج بتاريخ 2 ديسمبر"] = checkout.error || `قُبل: المستحق ${due(s, "2026-12-20")} ← ${due(checkout.state!, "2026-12-20")}`;
  seen("د٤-٢", out);
  assert.ok(checkout.error || due(checkout.state!, "2026-12-20") === due(s, "2026-12-20"),
    "إخراج الخيل بتاريخ سابق من الموظف لا يُنقص مستحقًا حلّ موعده (الحكم A: «التصحيح للمدير ونائبه»)");
});

test("د٤-٣ (A): لا رفض خاطئ لتعديلات الموظف التي لا تغيّر مستحقًا: الاسم والملاحظات والعلف ورقم التسجيل", () => {
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  for (const data of [{ name: "نجمة الشمال" }, { notes: "فحص" }, { registrationNum: "SA-1" },
    { feeding: [] }, { boardingFee: 650, feeFromMonth: "2027-01" }]) {
    const r = tryRun(() => edit(s, data, "2026-12-20", employee));
    assert.ok(!r.error, `${JSON.stringify(data)}: ${r.error}`);
  }
});

test("د٤-٤ (B): أول حفظ للموظف في شهر جديد ونوفمبر ما زال مفتوحًا: معاينته = الحفظ", () => {
  // نوفمبر مفتوح (آخر أمر في نوفمبر). في 2 ديسمبر يسجّل الموظف خيلًا دخل 5 نوفمبر من شهر دخوله.
  const s = add(stable(), { entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-11-20", admin, "p4_other");
  const view = visibleState(s, employee);
  const values = horseData({ entryDate: "2026-11-05", dueDate: "2026-11-05" });
  const preview = closedMonthsCharge(view, values, "2026-12-02");
  const saved = add(s, { entryDate: "2026-11-05", dueDate: "2026-11-05" }, "2026-12-02", employee);
  const boarding = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  seen("د٤-٤ [الأشهر المقفلة عند الموظف، المعاينة، المثبت]", [view.closedMonths, preview, boarding]);
  assert.equal(preview?.amount ?? 0, boarding, "معاينة الموظف = الحفظ في أول أمر من الشهر");
});

test("د٤-٥ (B): لا رقم من التقارير في حالة الموظف ومالك الخيل", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  for (const a of [employee, fahad]) {
    const v = visibleState(s, a);
    assert.equal((v.financialPeriods || []).some((p) => p.summary), false, `${a.role}: لا ملخص تقرير`);
    assert.equal((v.financialReports || []).length, 0, `${a.role}: لا تقارير`);
    assert.ok((v.closedMonths || []).every((m) => /^\d{4}-\d{2}$/.test(m)), `${a.role}: معرّفات أشهر وحدها`);
  }
});

test("د٤-٦ (D): الإنشاء لا يستبدل خيلًا قائمًا، وإعادة الطلب نفسه تُتجاهل، والقبول والإنشاء العادي يعملان", () => {
  const s = add(stable(), {}, "2026-12-01");
  assert.equal(tryRun(() => add(s, { name: "بديل" }, "2026-12-02", employee)).error, HORSE_ID_EXISTS);
  assert.deepEqual(add(s, {}, "2026-12-01"), s, "إعادة طلب الإنشاء نفسه من الفاعل نفسه: بلا أثر ولا خطأ");
  const two = add(s, { name: "ثانية" }, "2026-12-02", employee, "p4_second");
  assert.equal(two.horses.length, 2);
});

test("د٤-٧ (E): البصمة: نموذج قديم يُرفض، والحفظ الثاني من نموذج جديد يُقبل", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = horse(s);
  const payload = horseFormPayload(s, opened, { ...opened, notes: "أ" }, "2026-12-02", "admin");
  const first = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "p4_form_1", data: payload }, at("2026-12-02"));
  const again = tryRun(() => applyCommand(first, admin, { action: "horse.save", id: H, requestId: "p4_form_2", data: { ...payload, notes: "ب" } }, at("2026-12-02")));
  const reopened = horseFormPayload(first, horse(first), { ...horse(first), notes: "ب" }, "2026-12-02", "admin");
  const fresh = tryRun(() => applyCommand(first, admin, { action: "horse.save", id: H, requestId: "p4_form_3", data: reopened }, at("2026-12-02")));
  seen("د٤-٧ [النموذج القديم، المعاد فتحه]", [again.error, fresh.error || "قُبل"]);
  assert.equal(again.error, HORSE_CHANGED_SINCE_OPENED);
  assert.ok(!fresh.error);
});

test("د٤-٨ (E): خيل له خدمة مجدولة: أول حفظ في يوم موعدها يُرفض «تغيّرت بيانات هذا الخيل» ولم يغيّره أحد", () => {
  // خدمة «تمشية» تلقائية يوم الجمعة 09:00. النموذج فُتح الجمعة 20 نوفمبر 08:00 من حالة لم يُسجَّل فيها الموعد بعد (لا أمر منذ الصباح).
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 0 }, "2026-11-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing: "per_use", unit: "session", history: [{ month: "2026-11", price: 50 }],
    ...agreedSchedule({ mode: "auto", days: [5], time: "09:00" }, "2026-11-19T05:00:00Z") }];
  const opened = horse(s);
  const payload = horseFormPayload(s, opened, { ...opened, notes: "ملاحظة" }, "2026-11-20", "admin");
  const r = tryRun(() => applyCommand(s, admin, { action: "horse.save", id: H, requestId: "p4_sched", data: payload }, "2026-11-20T08:00:00Z"));
  // الحفظ المرفوض لا يكتب شيئًا، فالنموذج المعاد فتحه على الحالة نفسها يحمل البصمة نفسها ويُرفض مرة أخرى (حتى يمر أمر مالي آخر).
  const reopened = horseFormPayload(s, horse(s), { ...horse(s), notes: "ملاحظة" }, "2026-11-20", "admin");
  const retry = tryRun(() => applyCommand(s, admin, { action: "horse.save", id: H, requestId: "p4_sched_2", data: reopened }, "2026-11-20T08:05:00Z"));
  seen("د٤-٨ [حفظ الملاحظة، بعد إعادة الفتح، بصمة النموذج]", [r.error || "قُبل", retry.error || "قُبل", payload.expectedRevision]);
  assert.ok(!r.error, "حفظ ملاحظة من نموذج فُتح على آخر حالة لا يُرفض بسبب تسجيل الخادم الموعد المجدول قبل الأمر");
});
