// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة السادسة): هجوم على الإصلاحين السادس والسابع (39cb191..5388f40)، أحكام المدير ١ و٢ و٤ و٦.
// الفاشل عمدًا = عيب مؤكد (هدف للمنفّذ)، والناجح = سلوك صحيح ثابت بالاختبار. القسم «الدورة السادسة» في dl/r31-review.md، والأرقام في سطور [r31-p6].
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, REQUEST_ID_IN_USE, HORSE_OWNER_LOCKED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { agreedSchedule } from "../functions/src/service-schedule";
import { billingPreview } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p6_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p6] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `p6_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
/** صافي ما على مالك في كشوف خيله إلى نهاية شهر لاحق: البنود المتبقية ناقص الرصيد الدائن (الدفعات غير المخصصة). */
const ownerNet = (s: State, ownerId: string, day: string, horizon = "2027-01-31") => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => { const a = horseAccount(s, h, day, horizon) as any; return n + a.items.reduce((m: number, i: Row) => m + i.remaining, 0) - Number(a.credit || 0); }, 0) * 100) / 100;
const vet = (data: Record<string, unknown> = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H],
  expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...data });

// ——— الحكم ٦: حارس الإنشاء العام والمسارات المشروعة التي تعيد معرّفًا ———

test("الحكم ٦ (أ): إعادة الطلب نفسه من صاحبه (انقطاع الاتصال) تعيد الحالة بلا خطأ ولا سجل مكرر؛ ومن عضو آخر تُرفض", () => {
  let s = add(stable(), {}, "2026-12-01");
  const once = applyCommand(s, admin, { action: "expense.save", requestId: "p6_vet_once", data: vet() }, at("2026-12-05"));
  const again = tryRun(() => applyCommand(once, admin, { action: "expense.save", requestId: "p6_vet_once", data: vet() }, at("2026-12-05")));
  const horseAgain = tryRun(() => add(once, {}, "2026-12-05"));
  const other = tryRun(() => applyCommand(once, deputy, { action: "expense.save", requestId: "p6_vet_once", data: vet() }, at("2026-12-05")));
  seen("الحكم ٦ (أ) [إعادة المصروف، إعادة الخيل، عضو آخر، عدد المصروفات]", [again.error || "قُبل", horseAgain.error || "قُبل", other.error, again.state?.expenses.length]);
  assert.equal(again.error, "");
  assert.deepEqual(again.state, once, "الحالة نفسها (receipt)");
  assert.equal(horseAgain.error, "");
  assert.equal(again.state!.expenses.filter((e) => e.id === "p6_vet_once").length, 1);
  assert.equal(other.error, REQUEST_ID_IN_USE);
  s = once;
});

test("الحكم ٦ (ب): التعديلات والحفظ المتكرر (الإعدادات، والصنف، وخدمات الخيل، والخيل) بمعرّفات عمليات جديدة تُقبل؛ والمعرّف المشتق محروس", () => {
  let s = add(stable(), {}, "2026-12-01");
  const steps: [string, () => State][] = [
    ["settings ×2", () => { const a = applyCommand(s, admin, { action: "settings.save", requestId: rid("set"), data: { stableName: "إسطبل" } }, at("2026-12-02"));
      return applyCommand(a, admin, { action: "settings.save", requestId: rid("set"), data: { stableName: "إسطبل ٢" } }, at("2026-12-02")); }],
    ["meal create+edit", () => { const a = applyCommand(s, admin, { action: "meal.save", requestId: "p6_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed",
      minThreshold: 2, feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-02"));
      return applyCommand(a, admin, { action: "meal.save", id: "p6_feed", requestId: rid("meal"), data: { name: "شعير", unit: "كيس", itemKind: "feed",
        minThreshold: 3, feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-02")); }],
    ["horse edit ×2 (employee)", () => edit(edit(s, { notes: "أ" }, "2026-12-03", employee), { notes: "ب" }, "2026-12-03", employee)],
  ];
  const out = steps.map(([k, f]) => [k, tryRun(f).error || "قُبل"]);
  // معرّف مشتق: مصروف أُنشئ بمعرّف «X_purchase»، ثم شراء بمعرّف X: يُرفض ولا يستبدل المصروف.
  s = applyCommand(s, admin, { action: "meal.save", requestId: "p6_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed",
    minThreshold: 2, feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-02"));
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p6_buy_purchase", data: vet() }, at("2026-12-05"));
  const buy = tryRun(() => applyCommand(s, admin, { action: "stock.purchase", id: "p6_feed", requestId: "p6_buy", data: { amount: 10, total: 300,
    paidAt: "2026-12-05", method: "cash" } }, at("2026-12-05")));
  seen("الحكم ٦ (ب) [التعديلات، الشراء بمعرّف مشتق مأخوذ]", [out, buy.error || "قُبل"]);
  assert.ok(out.every(([, e]) => e === "قُبل"), JSON.stringify(out));
  assert.ok(buy.error, "الشراء لا يستبدل مصروفًا قائمًا بمعرّفه المشتق");
});

// ——— الحكم ١: قفل مالك الخيل على الموظف ———

test("الحكم ١ (أ): خيل بلا بنود في الشهر وعليه «رصيد سابق» فقط: مقفل على الموظف", () => {
  const s = add(stable(), { entryDate: "2026-10-05", dueDate: "2026-12-01", boardingFee: 0, openingAmount: "450" }, "2026-12-01");
  const items = horseAccount(s, horse(s), "2026-12-10").items.map((i) => [i.kind, i.amount]);
  const r = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-10", employee));
  seen("الحكم ١ (أ) [البنود، تغيير المالك]", [items, r.error || "قُبل"]);
  assert.equal(r.error, HORSE_OWNER_LOCKED_STAFF);
});

test("الحكم ١ (ب، عيب مؤكد، فاشل عمدًا): مصروف على المالك مؤرخ في الشهر القادم، والخيل بلا بند حتى نهاية الشهر: الموظف ينقله من فهد إلى سعد", () => {
  let s = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01");
  const future = tryRun(() => applyCommand(s, admin, { action: "expense.save", requestId: "p6_vet_jan", data: vet({ incurredAt: "2027-01-05" }) }, at("2026-12-05")));
  seen("الحكم ١ (ب) [مصروف بتاريخ يناير]", future.error || "قُبل");
  if (!future.state) return; // الخادم يرفض المصروف المستقبلي: لا مسار.
  s = future.state;
  const before = [ownerNet(s, "fahad", "2026-12-10"), ownerNet(s, "saad", "2026-12-10")];
  const r = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-10", employee));
  seen("الحكم ١ (ب) [بنود ديسمبر، فهد/سعد قبل، التغيير، فهد/سعد بعد]", [horseAccount(s, horse(s), "2026-12-10").items.length, before, r.error || "قُبل",
    r.state && [ownerNet(r.state, "fahad", "2026-12-10"), ownerNet(r.state, "saad", "2026-12-10")]]);
  assert.ok(r.error, "مصروف مسجل على مالك لا ينتقل بتغيير المالك من الموظف، ولو كان تاريخه بعد نهاية الشهر");
});

test("الحكم ١ (ج، ثابت): دفعة مقدّمة من فهد على خيل بلا بند بعد: تغيير المالك من الموظف يرفضه قفل السند القائم، فلا تصير رصيدًا دائنًا لسعد", () => {
  let s = add(stable(), { dueDate: "2027-01-01", paymentTiming: "start" }, "2026-12-01");
  const pay = tryRun(() => applyCommand(s, admin, { action: "income.pay", id: H, requestId: "p6_adv", data: { paymentType: "partial", amount: 600,
    paidAt: "2026-12-05", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-05")));
  seen("الحكم ١ (ج) [دفعة بلا بند]", pay.error || "قُبل");
  if (!pay.state) return; // لا دفعة بلا بند: لا مسار.
  s = pay.state;
  const r = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-10", employee));
  seen("الحكم ١ (ج) [فهد/سعد قبل، التغيير، فهد/سعد بعد]", [[ownerNet(s, "fahad", "2026-12-10"), ownerNet(s, "saad", "2026-12-10")], r.error || "قُبل",
    r.state && [ownerNet(r.state, "fahad", "2026-12-10"), ownerNet(r.state, "saad", "2026-12-10")]]);
  assert.ok(r.error, "دفعة فهد لا تنتقل إلى كشف سعد بتغيير المالك من الموظف");
});

test("الحكم ١ (د): «ملك الإسطبل» ثم «إيواء» بمالك آخر: مسار جانبي لتغيير المالك من الموظف على خيل له بنود؟", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p6_vet_p", data: vet() }, at("2026-12-05"));
  const before = [ownerNet(s, "fahad", "2026-12-10"), ownerNet(s, "saad", "2026-12-10")];
  const toPrivate = tryRun(() => edit(s, { status: "private" }, "2026-12-10", employee));
  const back = toPrivate.state ? tryRun(() => {
    const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(toPrivate.state!) as Row;
    return applyCommand(toPrivate.state!, employee, { action: "horse.save", id: H, requestId: rid("back"), data: { ...h, status: "boarding", ownerId: "saad",
      dueDate: "2026-12-10" } }, at("2026-12-10"));
  }) : undefined;
  seen("الحكم ١ (د) [فهد/سعد قبل، إلى ملك الإسطبل، عودة بمالك سعد، فهد/سعد بعد]", [before, toPrivate.error || "قُبل", back?.error ?? "—",
    back?.state && [ownerNet(back.state, "fahad", "2026-12-10"), ownerNet(back.state, "saad", "2026-12-10")]]);
  assert.ok(toPrivate.error || back?.error, "لا طريق جانبي يغيّر به الموظف مالك خيل له بنود");
});

test("الحكم ١ (هـ، ثابت): طلب خدمة معلّق من فهد، ثم يغيّر الموظف المالك (بلا بنود): موافقة مالك الإسطبل تُرفض فلا تُحمَّل الخدمة على سعد", () => {
  let s = add(stable({ services: [{ id: "groom", name: "عناية", kind: "horse", billing: "monthly", active: true, price: 200 }] } as Partial<State>),
    { dueDate: "2027-01-01" }, "2026-12-01");
  const ask = tryRun(() => applyCommand(s, fahad, { action: "service.add.request", id: H, requestId: "p6_ask", data: { serviceId: "groom", expectedPrice: 200 } }, at("2026-12-02")));
  seen("الحكم ١ (هـ) [طلب الخدمة]", ask.error || "قُبل");
  if (!ask.state) return;
  s = ask.state;
  const moved = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-10", employee));
  const req = moved.state?.registrationRequests.find((r) => r.requestType === "service_add");
  const review = moved.state && req ? tryRun(() => applyCommand(moved.state!, admin, { action: "service.add.review", id: req.id, requestId: rid("rev"),
    data: { decision: "approve", price: 200 } }, at("2026-12-11"))) : undefined;
  seen("الحكم ١ (هـ) [التغيير، الطلب بعده، موافقة مالك الإسطبل، خدمات الخيل بعدها]", [moved.error || "قُبل", req && { status: req.status, ownerId: req.ownerId },
    review?.error || "قُبل", review?.state && [horse(review.state).ownerId, (horse(review.state).services || []).map((e: Row) => e.serviceId)]]);
  assert.ok(review?.error, "طلب فهد لا يُفعَّل على خيل صار لسعد");
});

// ——— الحكم ٢: تصحيح قرار خدمة مسجل ———

function scheduled(billing: "per_use" | "monthly" = "per_use") {
  let s = add(stable(), { boardingFee: 0 }, "2026-12-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing, unit: "session", history: [{ month: "2026-12", price: 50 }],
    ...agreedSchedule({ mode: "confirm", days: [5], time: "09:00" }, "2026-12-03T05:00:00Z") }];
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "p6_touch", data: { ...horseData({ boardingFee: 0 }), notes: "x" } }, "2026-12-04T08:00:00Z");
  const rec = (st: State) => ((horse(st).serviceCharges || []) as Row[]).find((r) => r.source === "scheduled")!;
  s = applyCommand(s, employee, { action: "service.performance", id: H, requestId: "p6_done", data: { chargeId: rec(s).id, decision: "done", quantity: 1, version: rec(s).version } }, "2026-12-04T10:00:00Z");
  return { s, rec };
}
const perform = (s: State, a: Actor, rec: Row, decision: string, quantity = 1) => tryRun(() => applyCommand(s, a, { action: "service.performance", id: H,
  requestId: rid("perf"), data: { chargeId: rec.id, decision, quantity, reason: "تصحيح", version: rec.version } }, "2026-12-10T09:00:00Z"));

test("الحكم ٢: مالك الإسطبل ونائبه يصححان كما كانا؛ مالك الخيل لا يصحح؛ والموظف يصحح الشهرية (بلا مبلغ) ويُرفض في حسب عدد المرات", () => {
  const p = scheduled("per_use");
  const results = {
    admin: perform(p.s, admin, p.rec(p.s), "skip").error || "قُبل",
    deputy: perform(p.s, deputy, p.rec(p.s), "done", 2).error || "قُبل",
    owner: perform(p.s, fahad, p.rec(p.s), "skip").error || "قُبل",
    employeePerUse: perform(p.s, employee, p.rec(p.s), "done", 2).error || "قُبل",
    employeeSame: perform(p.s, employee, p.rec(p.s), "done", 1).error || "قُبل",
  };
  const m = scheduled("monthly");
  const before = ownerNet(m.s, "fahad", "2026-12-10");
  const monthly = perform(m.s, employee, m.rec(m.s), "skip");
  seen("الحكم ٢ [النتائج، الشهرية: قبل، النتيجة، بعد]", [results, before, monthly.error || "قُبل", monthly.state && ownerNet(monthly.state, "fahad", "2026-12-10")]);
  assert.deepEqual([results.admin, results.deputy, results.employeeSame], ["قُبل", "قُبل", "قُبل"]);
  assert.notEqual(results.owner, "قُبل");
  assert.match(results.employeePerUse, /يغيّر مبلغًا مسجّلًا \(50\.00/);
  assert.equal(monthly.error, "");
  assert.equal(ownerNet(monthly.state!, "fahad", "2026-12-10"), before, "تصحيح الشهرية لا يغيّر مبلغًا");
});

// ——— الحكم ٤: كل سطر رسوم قبل الحفظ = الكشف ———

test("الحكم ٤: سطر «بعدد أيام الإقامة» وسطر الشهر المستقبلي يطابقان الكشف مع تغيير رسوم لاحق", () => {
  // (أ) خيل جديد يدخل 10 ديسمبر بالأيام برسوم 620: «… عن 22 يومًا، ثم 620 شهريًا»، والكشف بعد الحفظ.
  const s = stable();
  const days = billingPreview(s, horseData({ entryDate: "2026-12-10", dueDate: "2026-12-10", boardingFee: 620, billingPolicy: "per_day" }), "2026-12-10")!.lines.join(" ");
  const saved = add(s, { entryDate: "2026-12-10", dueDate: "2026-12-10", boardingFee: 620, billingPolicy: "per_day" }, "2026-12-10");
  const dec = horseAccount(saved, horse(saved), "2026-12-10").items.find((x) => x.kind === "boarding")!.amount;
  // (ب) الخيل نفسه: رسوم 930 من يناير: «… ثم 930 شهريًا» (رسم يناير)، وديسمبر يبقى كما في الكشف.
  const changed = billingPreview(saved, { ...horse(saved), boardingFee: 930, feeFromMonth: "2027-01" }, "2026-12-11")!.lines.join(" ");
  const after = edit(saved, { boardingFee: 930, feeFromMonth: "2027-01" }, "2026-12-11");
  const decAfter = horseAccount(after, horse(after), "2026-12-11").items.find((x) => x.kind === "boarding")!.amount;
  const jan = horseAccount(after, horse(after), "2027-01-01", "2027-01-31").items.filter((x) => x.kind === "boarding").map((x) => [x.cycleKey, x.amount]);
  // (ج) خيل يبدأ احتسابه في يناير برسوم 600، ثم 900 من فبراير: «من يناير: 600».
  const fut = add(stable(), { dueDate: "2027-01-01" }, "2026-12-10");
  const future = billingPreview(fut, { ...horse(fut), boardingFee: 900, feeFromMonth: "2027-02" }, "2026-12-10")!.lines.join(" ");
  seen("الحكم ٤ [سطر الأيام، ديسمبر، سطر بعد التغيير، ديسمبر بعد، يناير، السطر المستقبلي]", [days, dec, changed, decAfter, jan, future]);
  assert.ok(days.includes(String(dec)) && days.includes("620"));
  assert.equal(decAfter, dec);
  assert.ok(changed.includes(String(dec)) && changed.includes("930"));
  assert.ok(future.includes("600") && !future.includes("900"), "سطر الشهر المستقبلي برسم يناير (600)");
});
