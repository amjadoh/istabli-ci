// إسطبلي (الجولة ٢٦): صحة حساب الإيواء. كل رقم هنا بالهللة، واليوم ٣٠ نوفمبر ٢٠٢٦ والرسوم 1,000 ريال كما في
// dl/billing-rules-map.md. «قبل» في التعليقات هو الرقم الخاطئ الذي حسبه الكود قبل هذه الجولة، و«بعد» ما يثبته الاختبار.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision, cycleDueDate } from "../functions/src/accounts";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";
import { horseFinance } from "../functions/src/finance";
import { monthlyServiceLines } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const TODAY = "2026-11-30", NOW = "2026-11-30T09:00:00Z";
let seq = 0;

/** يضيف الخيل عبر الخادم (horse.save) كما يرسله النموذج: بداية الاحتساب يوم الدخول إن كانت في شهره، وإلا أول الشهر المختار. */
function addHorse(entryDate: string, startMonth: string, policy = "full_month", timing = "end", extra: Row = {} as Row, base?: State) {
  const s = base || emptyState();
  if (!s.owners.length) s.owners = [{ id: "o", displayName: "مالك" }];
  const dueDate = startMonth === entryDate.slice(0, 7) ? entryDate : startMonth + "-01";
  const id = "r26_h" + ++seq;
  const next = applyCommand(s, admin, { action: "horse.save", requestId: id, data: {
    name: "خيل " + seq, ownerId: "o", status: "boarding", entryDate, dueDate, boardingFee: 1000,
    billingPolicy: policy, paymentTiming: timing, feeding: [], ...extra } }, NOW);
  return { s: next, h: next.horses.find((x) => x.id === id)! };
}
/** ما حُسب على المالك من الإيواء حتى نهاية الشهر (كل بنود الإيواء في الكشف). */
const billed = (s: State, h: Row, asOf = TODAY) => Math.round(horseAccount(s, h, asOf).items
  .filter((x) => x.kind === "boarding").reduce((n, x) => n + x.amount * 100, 0)) / 100;
/** إيراد قائمة الدخل من أقدم شهر ممكن حتى الشهر المطلوب. */
const revenue = (s: State, to = "2026-11", from = "2024-01") => incomeStatement(s, from, to).revenue;

test("حالة أمجد ١: دخول ١٤ نوفمبر، منذ الدخول، بعدد أيام الإقامة: 566.67 في الكشف وقائمة الدخل", () => {
  const { s, h } = addHorse("2026-11-14", "2026-11", "per_day");
  assert.equal(billed(s, h), 566.67);
  assert.equal(revenue(s), 566.67);
  assert.equal(horseFinance(s, h, "2026-11").expected, 566.67);
  assert.equal(ownerReceivablesToDate(s, TODAY).due, 566.67);
  // ثم 1,000 شهريًا.
  assert.equal(billed(s, h, "2026-12-31"), 1566.67);
});

test("حالة أمجد ٢: دخول ٢٥ نوفمبر والبداية ديسمبر: لا إيراد ولا مطالبة عن نوفمبر، في الطريقتين", () => {
  for (const policy of ["full_month", "per_day"]) {
    const { s, h } = addHorse("2026-11-25", "2026-12", policy);
    // قبل: قائمة الدخل 1,000 (الشهر كاملًا) أو 200 (بالأيام، ومعها مطالبة 200 لأن الخادم استبدل الاختيار بتاريخ الدخول). بعد: 0.
    assert.equal(revenue(s), 0, policy);
    assert.equal(billed(s, h), 0, policy);
    assert.equal(horseFinance(s, h, "2026-11").revenue, 0, policy);
    assert.equal(h.dueDate, "2026-12-01", policy);
    assert.equal(revenue(s, "2026-12", "2026-12"), 1000, policy);
    assert.equal(billed(s, h, "2026-12-31"), 1000, policy);
  }
});

test("حالة أمجد ٣: خيل منذ سنتين والبداية هذا الشهر: الإيراد 1,000 = المطالبة", () => {
  for (const policy of ["full_month", "per_day"]) {
    const { s, h } = addHorse("2024-11-15", "2026-11", policy);
    // قبل: قائمة الدخل من نوفمبر 2024 = 25,000 (أو 24,533.33 بالأيام، ومعها المطالبة نفسها). بعد: 1,000.
    assert.equal(revenue(s), 1000, policy);
    assert.equal(billed(s, h), 1000, policy);
    assert.equal(ownerReceivablesToDate(s, TODAY).due, 1000, policy);
  }
});

test("حالة أمجد ٤: البداية قبل ٤ أشهر (يوليو): متأخرات 4,000 ومستحق اليوم 1,000، والإيراد 5,000", () => {
  const { s, h } = addHorse("2024-11-15", "2026-07");
  // قبل: قائمة الدخل 25,000. بعد: 5,000 = المطالبة.
  assert.equal(revenue(s), 5000);
  assert.equal(billed(s, h), 5000);
  const r = ownerReceivablesToDate(s, TODAY);
  assert.deepEqual([r.due, r.priorArrears, r.dueToday], [5000, 4000, 1000]);
});

/** المتوقع للمصفوفة: من شهر البداية حتى نوفمبر 1,000 لكل شهر، إلا شهر الدخول «بعدد أيام الإقامة» فبأيامه. */
function expectedBilled(entry: string, start: string, policy: string) {
  let total = 0;
  for (let m = start; m <= "2026-11"; m = m.slice(5) === "12" ? `${+m.slice(0, 4) + 1}-01` : `${m.slice(0, 5)}${String(+m.slice(5) + 1).padStart(2, "0")}`) {
    if (policy === "per_day" && m === entry.slice(0, 7)) {
      const days = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
      total += Math.round(1000 * (days - +entry.slice(8) + 1) / days * 100);
    } else total += 100000;
  }
  return total / 100;
}

test("مصفوفة الحالات الـ٧٢: إيراد قائمة الدخل = ما حُسب على المالك = المتوقع، بالهللة", () => {
  const cases: [string, string][] = [];
  for (const day of ["01", "15", "30"]) for (const start of ["entry", "2026-11", "2026-09", "2026-12"]) cases.push(["2026-06-" + day, start]);
  for (const day of ["01", "14", "30"]) for (const start of ["entry", "2026-12"]) cases.push(["2026-11-" + day, start]);
  let count = 0;
  for (const policy of ["full_month", "per_day"]) for (const timing of ["start", "end"]) for (const [entry, choice] of cases) {
    const start = choice === "entry" ? entry.slice(0, 7) : choice;
    const { s, h } = addHorse(entry, start, policy, timing);
    const label = `${policy} ${timing} ${entry} ${choice}`;
    const want = expectedBilled(entry, start, policy);
    assert.equal(billed(s, h), want, label);
    assert.equal(revenue(s), want, label);
    // «استحق» يوم ٣٠ نوفمبر: كل ما حلّ موعده (نوفمبر يستحق اليوم في «آخر كل شهر»، وفي أوله في «أول كل شهر»).
    assert.equal(ownerReceivablesToDate(s, TODAY).due, want, label);
    count++;
  }
  assert.equal(count, 72);
});

test("ح-2: «بعدد أيام الإقامة» مع «من هذا الشهر» لخيل دخل يونيو: الكشف 1,000 لا 6,000", () => {
  const { s, h } = addHorse("2026-06-01", "2026-11", "per_day");
  // قبل: 6,000 (الخادم وضع تاريخ الدخول مكان الاختيار). بعد: 1,000.
  assert.equal(h.dueDate, "2026-11-01");
  assert.equal(billed(s, h), 1000);
});

// إسطبلي (الجولة ٣٠، ق-1، approved-decisions.md:129): كان «… أو في شهر مقفل». صارت البداية في شهر مقفل مقبولة: التقرير المقفل
// يبقى كما هو، ورسوم الشهر المقفل تُسجَّل على الخيل لتظهر في دخل الشهر الحالي «رسوم إيواء عن أشهر سابقة».
test("الخادم يرفض بداية احتساب قبل شهر الدخول، ويقبلها في شهر مقفل", () => {
  const s = emptyState(); s.owners = [{ id: "o", displayName: "مالك" }];
  const save = (state: State, dueDate: string, entryDate = "2026-11-10") => applyCommand(state, admin, { action: "horse.save", requestId: "r26_x_" + ++seq,
    data: { name: "خيل", ownerId: "o", status: "boarding", entryDate, dueDate, boardingFee: 1000, feeding: [] } }, NOW);
  assert.throws(() => save(s, "2026-10-01"), /لا تسبق شهر دخول الخيل/);
  const closed = { ...emptyState(), owners: s.owners, financialPeriods: [{ id: "2026-10", closed: true, summary: { horses: [] } }] } as State;
  const accepted = save(closed, "2026-09-01", "2026-09-01");
  // إسطبلي (الجولة ٣١، ح-1، حكم المدير): سجل «أشهر سابقة» يحفظ ما اعتُرف به لكل نوع (الإيواء والخدمات الشهرية)، فيُفحص المبلغان أيضًا.
  assert.deepEqual(accepted.horses[0].priorBoarding, [{ month: "2026-10", recognizedIn: NOW.slice(0, 7), boarding: 1000, services: 0 }]);
  assert.deepEqual(accepted.financialPeriods.find((p) => p.id === "2026-10"), closed.financialPeriods[0], "التقرير المقفل كما هو");
  assert.equal(save(s, "2026-12-01").horses[0].dueDate, "2026-12-01");
});

test("ح-1 خ-17: قبول طلب الإيواء يبدأ الاحتساب من يوم الدخول، أو من الشهر الذي حدده العرض", () => {
  const request = (billingStartMonth?: string) => {
    const s = emptyState();
    s.users = [{ id: "owner", role: "owner", displayName: "فهد" }];
    s.registrationRequests = [{ id: "r1", ownerId: "owner", ownerName: "فهد", horseName: "برق", requestType: "boarding",
      status: "pending" }];
    const reviewed = applyCommand(s, admin, { action: "request.review", id: "r1", requestId: "r26_rv_" + ++seq,
      data: { status: "awaiting_owner_approval", boardingFee: 1000, ...(billingStartMonth ? { billingStartMonth } : {}) } }, NOW);
    return applyCommand(reviewed, { uid: "owner", role: "owner", displayName: "فهد", ownerRecordId: "owner" } as Actor,
      { action: "request.accept", id: "r1", requestId: "r26_ac_" + ++seq, data: { expectedOffer: 1, expectedDay: TODAY } }, NOW);
  };
  const now = request();
  // قبل: dueDate = اليوم + شهر (30 ديسمبر)، والإيراد 1,000 عن نوفمبر بلا مطالبة. بعد: نوفمبر محسوب على المالك ومساوٍ للإيراد.
  assert.equal(now.horses[0].dueDate, TODAY);
  assert.equal(billed(now, now.horses[0]), 1000);
  assert.equal(revenue(now), 1000);
  const later = request("2026-12");
  assert.equal(later.horses[0].dueDate, "2026-12-01");
  assert.equal(billed(later, later.horses[0]), 0);
  assert.equal(revenue(later), 0);
  assert.throws(() => request("2026-10"), /لا تسبق شهر دخول الخيل/);
});

test("ح-4 خ-10: «ملك الإسطبل» ← إخراج ← استعادة ← «إيواء» يُحسب في الرئيسية ويُقبل سداده", () => {
  let s = emptyState(); s.owners = [{ id: "o", displayName: "مالك" }];
  const stable = (action: string, data: Record<string, unknown>, now: string, id = "r26_private") => applyCommand(s, admin, { action, id, requestId: "r26_" + action.replace(".", "_") + "_" + ++seq, data }, now);
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r26_private", data: { name: "خيل", ownerId: "o", status: "private", entryDate: "2026-06-01", boardingFee: 0, feeding: [] } }, "2026-06-01T09:00:00Z");
  s = stable("horse.checkout", { exitDate: "2026-09-10", exitReason: "customer_request" }, "2026-09-10T09:00:00Z");
  s = stable("horse.restore", { entryDate: "2026-10-05" }, "2026-10-05T09:00:00Z");
  assert.equal(s.horses[0].previousStatus, undefined);
  const h = s.horses[0];
  s = stable("horse.save", { ...h, status: "boarding", dueDate: "2026-11-01", boardingFee: 1000, feeding: [] }, NOW);
  // قبل: «استحق» 0 والدفعة مرفوضة «الخيل غير مشمول بالدفعات المستلمة». بعد: استحق 1,000 والدفعة تُقبل.
  assert.equal(ownerReceivablesToDate(s, TODAY).due, 1000);
  s = applyCommand(s, admin, { action: "income.pay", id: "r26_private", requestId: "r26_pay_" + ++seq, data: { paymentType: "monthly", paidAt: TODAY, amount: 1000,
    method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) } }, NOW);
  assert.equal(ownerReceivablesToDate(s, TODAY).outstanding, 0);
  // الحالة القديمة المخزنة قبل هذه الجولة (previousStatus باقٍ على خيل غير مؤرشف) تُعامل «إيواء» أيضًا.
  const legacy = { ...s, horses: [{ ...s.horses[0], previousStatus: "private" }] } as State;
  assert.equal(ownerReceivablesToDate(legacy, TODAY).due, 1000);
});

test("ح-3 خ-6: تغيير الرسوم لا يعيد تسعير أشهر سابقة لخيل أُضيف اليوم بتاريخ دخول قديم", () => {
  let { s, h } = addHorse("2026-06-01", "2026-06");
  // إسطبلي (الجولة ٣٠، ق-3، approved-decisions.md:130): تغيير الرسوم يسري افتراضيًا من الشهر القادم؛ هنا يُختار ديسمبر صراحة
  // (لم يُسدَّد منه شيء ولم يحل موعده) فيبقى قصد الاختبار: لا يُعاد تسعير ما قبله.
  s = applyCommand(s, admin, { action: "horse.save", id: h.id, requestId: "r26_fee_" + ++seq, data: { ...s.horses[0], boardingFee: 1200, feeFromMonth: "2026-12" } }, "2026-12-15T09:00:00Z");
  // قبل: يونيو–أكتوبر 1,200 لكل شهر (المجموع حتى نوفمبر 7,000). بعد: 1,000 لكل شهر حتى نوفمبر، و1,200 من ديسمبر.
  assert.equal(billed(s, s.horses[0]), 6000);
  assert.equal(billed(s, s.horses[0], "2026-12-31"), 7200);
});

test("ح-5 خ-2: دفعة قبل بداية الحسابات في الإسطبل تُرفض بدل أن تُقبل ثم تختفي", () => {
  const { s } = addHorse("2026-09-01", "2026-09");
  s.settings = [{ id: "general", accountingStartDate: "2026-09-01" }];
  assert.throws(() => applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "r26_early_" + ++seq, data: {
    paymentType: "partial", paidAt: "2026-08-20", amount: 500, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) } }, NOW),
    /يسبق دخول الخيل|يسبق بداية الحسابات/);
  const old = { ...s, horses: [{ ...s.horses[0], entryDate: "2024-11-15" }] } as State;
  assert.throws(() => applyCommand(old, admin, { action: "income.pay", id: old.horses[0].id, requestId: "r26_early_" + ++seq, data: {
    paymentType: "partial", paidAt: "2026-08-20", amount: 500, method: "cash", periods: [], expectedRevision: accountRevision(old, old.horses[0]) } }, NOW),
    /يسبق بداية الحسابات في الإسطبل/);
});

test("ح-6 خ-7 خ-8: شهر الخروج «الشهر كاملًا» يُطالب به وهو مؤرشف، وشهر الغياب لا يظهر بندًا صفريًا", () => {
  let { s, h } = addHorse("2026-06-20", "2026-06");
  s = applyCommand(s, admin, { action: "horse.checkout", id: h.id, requestId: "r26_out_" + ++seq, data: { exitDate: "2026-09-15", exitReason: "customer_request" } }, "2026-09-15T09:00:00Z");
  // قبل: الكشف يونيو–أغسطس 3,000 وسبتمبر غير مطالب به (والإيراد 4,000). بعد: 4,000 في الاثنين.
  assert.equal(billed(s, s.horses[0], "2026-10-31"), 4000);
  assert.equal(revenue(s, "2026-10"), 4000);
  s = applyCommand(s, admin, { action: "horse.restore", id: h.id, requestId: "r26_back_" + ++seq, data: { entryDate: "2026-11-20" } }, "2026-11-20T09:00:00Z");
  const items = horseAccount(s, s.horses[0], TODAY).items.filter((x) => x.kind === "boarding");
  // قبل: بند أكتوبر بمبلغ 0 يظهر «تم السداد». بعد: لا بند لأكتوبر.
  assert.deepEqual(items.map((x) => x.name), ["إيواء 2026-06", "إيواء 2026-07", "إيواء 2026-08", "إيواء 2026-09", "إيواء 2026-11"]);
  assert.equal(billed(s, s.horses[0]), revenue(s));
});

test("ح-7: «رسوم الإيواء المتوقعة هذا الشهر» لمالك الخيل من الكشف: البداية ديسمبر = 0 في نوفمبر", async () => {
  const { s, h } = addHorse("2026-06-01", "2026-12");
  // إسطبلي (D-134): دالة واحدة لإيواء الشهر من بنود الكشف؛ كانت لها نسخة ثانية في finance.ts.
  const { boardingOfMonth: boardingRevenue } = await import("../functions/src/prior-boarding");
  // قبل: 1,000 (من أيام الإقامة). بعد: 0.
  assert.equal(boardingRevenue(horseAccount(s, h, TODAY).items, "2026-11"), 0);
  assert.equal(boardingRevenue(horseAccount(s, h, "2026-12-31").items, "2026-12"), 1000);
});

test("ح-8 خ-15 خ-17: الخدمة الشهرية لا تُحسب قبل بداية الاحتساب، وتُجزّأ بالأيام في «بعدد أيام الإقامة»", () => {
  // الخدمات تُضاف من «خدمات الخيل»، فنضعها على الخيل بعد حفظه.
  const walk = (month: string) => [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month, price: 300 }] }];
  const late = addHorse("2026-06-01", "2026-11").h;
  late.services = walk("2026-06");
  // قبل: تمشية يونيو–أكتوبر 1,500 مطالب بها قبل بداية الإيواء. بعد: نوفمبر وحده 300.
  assert.deepEqual(monthlyServiceLines(late, TODAY, late.dueDate).map((x) => [x.month, x.amount]), [["2026-11", 300]]);
  const daily = addHorse("2026-11-14", "2026-11", "per_day");
  daily.h.services = walk("2026-11");
  // قبل: 300 كاملة لدخول ١٤ نوفمبر. بعد: 300 × 17 ÷ 30 = 170.
  const line = horseAccount(daily.s, daily.h, TODAY).items.find((x) => x.kind === "service")!;
  assert.equal(line.amount, 170);
  assert.equal(horseFinance(daily.s, daily.h, "2026-11").serviceExpected, 170);
});

test("ح-9 خ-16: مصروف على المالك قبل بداية الحسابات في الإسطبل لا يُطالب به", () => {
  const { s, h } = addHorse("2026-09-01", "2026-11");
  s.expenses = [{ id: "vet", name: "طبيب", cost: 200, frequency: "once", incurredAt: "2026-08-10", chargedTo: "owner", allocations: { [h.id]: 200 } }];
  // بلا بداية للإسطبل: يُطالب به (مال دفعه الإسطبل فعلًا).
  assert.equal(horseAccount(s, h, TODAY).items.filter((x) => x.kind === "expense").length, 1);
  s.settings = [{ id: "general", accountingStartDate: "2026-09-01" }];
  // قبل: متأخر 200 بموعد 31 أغسطس. بعد: لا بند.
  assert.equal(horseAccount(s, h, TODAY).items.filter((x) => x.kind === "expense").length, 0);
});

test("ح-10 خ-18: تغيير موعد الاستحقاق بعد دفعات لا يغيّر مواعيد الأشهر السابقة", () => {
  let { s, h } = addHorse("2026-08-01", "2026-08", "full_month", "end");
  s = applyCommand(s, admin, { action: "income.pay", id: h.id, requestId: "r26_pay_" + ++seq, data: { paymentType: "arrears", periods: ["2026-08", "2026-09"],
    paidAt: "2026-10-05", amount: 2000, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-10-05T09:00:00Z");
  const before = horseAccount(s, s.horses[0], TODAY).items.map((x) => x.dueDate);
  s = applyCommand(s, admin, { action: "horse.save", id: h.id, requestId: "r26_t_" + ++seq, data: { ...s.horses[0], paymentTiming: "start" } }, "2026-11-10T09:00:00Z");
  const after = horseAccount(s, s.horses[0], "2026-12-31").items.map((x) => x.dueDate);
  // قبل: كل المواعيد صارت يوم 1 (أغسطس–نوفمبر). بعد: أغسطس–نوفمبر كما كانت، والتغيير من ديسمبر.
  assert.deepEqual(after.slice(0, 4), before);
  assert.equal(after[4], "2026-12-01");
  assert.equal(s.horses[0].paymentTiming, "start");
});

test("ح-11 خ-14: «أول كل شهر» مع دخول ١٤ نوفمبر: موعد نوفمبر يوم الدخول لا يوم 1", () => {
  const { s, h } = addHorse("2026-11-14", "2026-11", "per_day", "start");
  assert.equal(cycleDueDate(h, h.dueDate), "2026-11-14");
  // قبل: «متأخر» 566.67 يوم دخوله (موعده 1 نوفمبر). بعد: يستحق اليوم 14 نوفمبر.
  const r = ownerReceivablesToDate(s, "2026-11-14");
  assert.deepEqual([r.dueToday, r.priorArrears], [566.67, 0]);
  assert.equal(cycleDueDate(h, "2026-12-14"), "2026-12-01");
});
