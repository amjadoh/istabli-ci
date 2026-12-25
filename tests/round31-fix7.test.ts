// إسطبلي (الجولة ٣١، الإصلاح السابع): أحكام المدير ١–٦ على ملاحظات Codex الخامسة (round31-codex-pass5). أوامر الخادم نفسها (applyCommand)،
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// وفحص النموذج نفسه (src/billing-start)، وجدول أوامر الإنشاء في dl/r31-report.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, visibleState, HORSE_ID_EXISTS, HORSE_OWNER_LOCKED_STAFF, REQUEST_ID_IN_USE, HORSE_CHANGED_SINCE_OPENED,
  type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { agreedSchedule } from "../functions/src/service-schedule";
import { horseFormRevision } from "../functions/src/horse-revision";
import { describeServerMessage, renderServerMessage, serverMessage, serverMessageKey } from "../functions/src/server-messages";
import { billingPreview, closedMonthsCharge, horseFormCheck, horseOwnerLock } from "../src/billing-start";
import { canCorrectService } from "../src/service-day";
import { maxDone } from "../functions/src/service-times";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "f7_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-f7] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `f7_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
/** كل ما يطالب به كشف مالك حتى نهاية الشهر (حلّ موعده أو لم يحل). */
const ownerClaim = (s: State, ownerId: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => n + horseAccount(s, h, day).items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
const vet = { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" };

test("الحكم ١ (Cx٥-٢): الموظف لا يغيّر مالك خيل له بنود في كشفه؛ فهد يبقى 900 وسعد 0، والنموذج يعرض المالك للقراءة بالسبب", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f7_vet", data: vet }, at("2026-12-05"));
  const r = tryRun(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee));
  seen("الحكم ١ [فهد، سعد، الحفظ]", [ownerClaim(s, "fahad", "2026-12-10"), ownerClaim(s, "saad", "2026-12-10"), r.error || "قُبل"]);
  assert.equal(r.error, HORSE_OWNER_LOCKED_STAFF);
  assert.deepEqual([ownerClaim(s, "fahad", "2026-12-10"), ownerClaim(s, "saad", "2026-12-10")], [900, 0]);
  assert.equal(serverMessageKey(HORSE_OWNER_LOCKED_STAFF), "horseOwnerLockedStaff");
  // إسطبلي (الجولة ٣٢، N-04، الصف 3): النص المعتمد يذكر الحجز برسوم أيضًا (كان: «…that has statement items.»).
  assert.equal(serverMessage("horseOwnerLockedStaff", "en"), "Only the stable owner or deputy stable owner can change the owner of a horse that has statement items or a booking with fees.");
  assert.equal(horseOwnerLock(s, horse(s), "2026-12-10", "employee"), HORSE_OWNER_LOCKED_STAFF);
  assert.equal(horseOwnerLock(s, horse(s), "2026-12-10", "admin"), "", "مالك الإسطبل يرى الحقل للتعديل");
  // مالك الإسطبل ونائبه كما هما.
  assert.equal(horse(edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", deputy)).ownerId, "saad");
  // الموظف يحدد المالك عند الإنشاء، ويغيّره ما دام الخيل بلا أي بند (يبدأ احتسابه الشهر القادم).
  const fresh = add(stable(), { boardingFee: 600, dueDate: "2027-01-01" }, "2026-12-10", employee, "f7_new");
  assert.equal(horseAccount(fresh, horse(fresh, "f7_new"), "2026-12-10").items.length, 0);
  const moved = applyCommand(fresh, employee, { action: "horse.save", id: "f7_new", requestId: rid("own"),
    data: { ...horseData({ dueDate: "2027-01-01" }), ownerId: "saad", ownerTransfer: "move" } }, at("2026-12-10"));
  assert.equal(horse(moved, "f7_new").ownerId, "saad");
  // الواجهة: الحقل للقراءة وسببه تحته.
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  // إسطبلي (الجولة ٣٢، N-05): القفل نفسه (horseOwnerLock) يُحسب من الحالة الحية عند كل عرض للنموذج، لا لحظة فتحه؛ الحقل للقراءة وسببه تحته.
  assert.ok(app.includes("lock: (live: State) => horseOwnerLock(live, live.horses.find((x) => x.id === h.id) || h, today(), horseRole)"));
  assert.ok(app.includes("{f.options && (f.readOnly || locks[f.name]) ? ("));
  // إسطبلي (الجولة ٣٢، A-18): سطر الحقل قد يتبع القيم الحالية (hintFor)؛ سبب القفل يبقى أولًا.
  assert.ok(app.includes("{(locks[f.name] || f.hintFor?.(v) || f.hint) && <small className=\"field-hint\">{locks[f.name] || f.hintFor?.(v) || f.hint}</small>}"));
});

/** خيل بخدمة «تمشية» حسب عدد المرات 50 بتأكيد، يوم الجمعة 09:00، و«آخر كل شهر»؛ الموظف أكّد «تمت» يوم 4 ديسمبر. */
function scheduled(billing = "per_use") {
  let s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0 }, "2026-12-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing, unit: "session", history: [{ month: "2026-12", price: 50 }],
    ...agreedSchedule({ mode: "confirm", days: [5], time: "09:00" }, "2026-12-03T05:00:00Z") }];
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: rid("touch"), data: { ...horseData({ boardingFee: 0 }), notes: "x" } }, "2026-12-04T08:00:00Z");
  const rec = (x: State) => ((horse(x).serviceCharges || []) as Row[]).find((r) => r.source === "scheduled")!;
  s = applyCommand(s, employee, { action: "service.performance", id: H, requestId: rid("done"), data: { chargeId: rec(s).id, decision: "done", quantity: 1, version: rec(s).version } }, "2026-12-04T10:00:00Z");
  const perform = (x: State, actor: Actor, decision: string, quantity = 1) => tryRun(() => applyCommand(x, actor, { action: "service.performance", id: H,
    requestId: rid("perf"), data: { chargeId: rec(x).id, decision, quantity, reason: "تصحيح", version: rec(x).version } }, "2026-12-10T09:00:00Z"));
  return { s, rec, perform };
}

test("الحكم ٢ (Cx٥-٣): تصحيح قرار خدمة مسجل من الموظف يُرفض إن غيّر مبلغًا مسجلًا (لم يحل، أو مسدد)، ويُقبل إن لم يغيّر", () => {
  const MESSAGE = "تصحيح هذه الخدمة يغيّر مبلغًا مسجّلًا (50.00 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.";
  const { s, rec, perform } = scheduled();
  assert.equal(rec(s).amount, 50);
  // لم يحل موعده (31 ديسمبر): «تمت» ← «لم تتم» يُرفض، و«لم تتم» ← «تمت» كذلك.
  assert.equal(perform(s, employee, "skip").error, MESSAGE);
  const skipped = perform(s, admin, "skip").state!;
  assert.equal(rec(skipped).amount, 0);
  assert.equal(perform(skipped, employee, "done").error, MESSAGE);
  // مسدد كاملًا: يُرفض كذلك.
  const paid = applyCommand(s, admin, { action: "income.pay", id: H, requestId: rid("pay"), data: { paymentType: "partial", periods: [], amount: 50,
    paidAt: "2026-12-04", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, "2026-12-04T11:00:00Z");
  assert.equal(ownerClaim(paid, "fahad", "2026-12-04"), 0);
  assert.equal(perform(paid, employee, "skip").error, MESSAGE);
  // تصحيح لا يغيّر مبلغًا («تمت» بالكمية نفسها، والسبب): يُقبل. وخدمة شهرية (لا مبلغ في سجل التنفيذ): يُقبل.
  assert.equal(perform(s, employee, "done", 1).error, "");
  const monthly = scheduled("monthly");
  assert.equal(monthly.perform(monthly.s, employee, "skip").error, "");
  // مالك الإسطبل ونائبه كما هما.
  assert.equal(perform(s, deputy, "skip").error, "");
  assert.equal(renderServerMessage(describeServerMessage(MESSAGE), "en"),
    "Correcting this service changes a recorded amount (SAR 50.00). Ask the stable owner or deputy stable owner to make it.");
  // الواجهة: لا زر تصحيح للموظف على خدمة حسب عدد المرات بعد القرار الأول؛ والقرار الأول له.
  assert.deepEqual([canCorrectService(s.horses[0], rec(s), "employee"), canCorrectService(s.horses[0], { ...rec(s), pending: true }, "employee"),
    canCorrectService(s.horses[0], rec(s), "admin"), canCorrectService(monthly.s.horses[0], rec(monthly.s), "employee")], [false, true, true, true]);
  // تمت مرة وهي آخر المتفق عليه (جولة السامسونج 11): كان «تصحيح» يظهر للموظف ولا عدد غيره يُحفظ.
  const full = structuredClone(s.horses[0]); full.services[0].timesHistory = [{ month: "2026-12", times: 1 }];
  assert.equal(maxDone(full, rec(s)), 1);
  assert.deepEqual([canCorrectService(full, rec(s), "employee"), canCorrectService(full, rec(s), "admin"), canCorrectService(full, { ...rec(s), pending: true }, "employee")], [false, true, true]);
});

test("الحكم ٣ (Cx٥-٥): رسوم تسري من يناير لخيل محسوب في نوفمبر المقفل: معاينة الموظف 0 «أشهر سابقة» = الحفظ", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = applyCommand(s, admin, { action: "finance.rollover", requestId: rid("roll") }, at("2026-12-02"));
  const view = visibleState(s, employee);
  const preview = closedMonthsCharge(view, { ...horse(view), boardingFee: 650, feeFromMonth: "2027-01" }, "2026-12-03");
  const saved = edit(s, { boardingFee: 650, feeFromMonth: "2027-01" }, "2026-12-03", employee);
  const recognized = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  assert.deepEqual([preview?.amount ?? 0, recognized], [0, 0]);
  // خيل جديد في نوفمبر المقفل: كما هو (600).
  assert.equal(closedMonthsCharge(view, horseData({ name: "مهرة", entryDate: "2026-11-05", dueDate: "2026-11-05" }), "2026-12-03")?.amount, 600);
});

test("الحكم ٤ (Cx٥-٦): سطر الشهر الواحد يذكر رسم الشهر من الكشف (600 لديسمبر)، لا رسم يناير 900", () => {
  const s = add(stable(), {}, "2026-12-01");
  const values = { ...horse(s), boardingFee: 900, feeFromMonth: "2027-01" };
  const lines = billingPreview(s, values, "2026-12-10")!.lines.join(" ");
  const saved = edit(s, { boardingFee: 900, feeFromMonth: "2027-01" }, "2026-12-10");
  const dec = horseAccount(saved, horse(saved), "2026-12-10").items.find((x) => x.kind === "boarding")!.amount;
  assert.equal(dec, 600);
  assert.ok(lines.includes("600") && !lines.includes("900"), lines);
  // البداية في يناير (شهر مستقبلي): رسم يناير 900 كما سيحتسبه الكشف.
  const future = billingPreview(s, { ...values, dueDate: "2027-01-01" }, "2026-12-10")!.lines.join(" ");
  assert.ok(future.includes("900"), future);
});

test("الحكم ٥ (Cx٥-١٠): مع رفض النموذج القديم لا تُعرض مبالغ المعاينة، وفرع «ملك الإسطبل» يمر بالفحص المرئي", () => {
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-02");
  const opened = { ...horse(s), formRevision: horseFormRevision(horse(s)) };
  const later = edit(s, { notes: "النائب" }, "2026-11-03", deputy);
  assert.equal(horseFormCheck(later, { ...opened, status: "private" }, "2026-11-04").problem, HORSE_CHANGED_SINCE_OPENED);
  const src = readFileSync(new URL("../src/billing-start.tsx", import.meta.url), "utf8");
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٧): الحجب صار مع كل رفض قبل الحفظ (blocked)، لا رفض البصمة وحده (stale).
  assert.ok(src.includes("{!error && !blocked && preview && <div className=\"billing-preview\""), "سطور المبالغ محجوبة مع رفض قبل الحفظ");
  assert.ok(src.includes("const check = values && old ? horseFormCheck(state, values, today, role) : undefined;"), "فرع «ملك الإسطبل» يفحص");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("<PrivateConversionNotice key={f.name} state={state} saved={form.values} today={today()} values={v}"));
});

test("الحكم ٦ (Cx٥-١): لا إنشاء يقع على وثيقة قائمة: مصروف بمعرّف مصروف شراء، ومالك وصنف وطلب وخيل وحجز", () => {
  let s = add(stable(), { boardingFee: 0 }, "2026-12-01");
  s = applyCommand(s, admin, { action: "meal.save", requestId: "f7_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed", minThreshold: 2,
    feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "owner.save", requestId: "f7_owner", data: { displayName: "ناصر" } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "stock.purchase", id: "f7_feed", requestId: "f7_buy", data: { amount: 10, total: 300, paidAt: "2026-12-02", method: "cash" } }, at("2026-12-02"));
  const purchase = s.expenses.find((e) => e.id === "f7_buy_purchase")!;
  const saadMember: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
  s = applyCommand(s, fahad, { action: "request.create", requestId: "f7_req_fahad", data: { horseName: "سحاب", age: "4", requestType: "boarding", paymentTiming: "end" } }, at("2026-12-02"));
  const crafted = (actor: Actor, action: string, requestId: string, data: Row | Record<string, unknown>) =>
    tryRun(() => applyCommand(s, actor, { action, requestId, data }, at("2026-12-03"))).error;
  const results = {
    expense: crafted(employee, "expense.save", "f7_buy_purchase", { ...vet, incurredAt: "2026-12-03" }),
    owner: crafted(employee, "owner.save", "f7_owner", { displayName: "بديل" }),
    meal: crafted(employee, "meal.save", "f7_feed", { name: "تبن", unit: "حزمة", itemKind: "feed", minThreshold: 1, feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 20 }),
    horse: crafted(employee, "horse.save", H, horseData({ name: "بديل" })),
    // إسطبلي (الإصلاح الثامن، Cx٦-٥): الحارس يقرأ المجموعة التي يكتب فيها الأمر وحدها؛ فالطلب بمعرّف طلب قائم لعضو آخر (لا بمعرّف دفعة شراء).
    request: crafted(saadMember, "request.create", "f7_req_fahad", { horseName: "مهرة", age: "3", requestType: "boarding", paymentTiming: "end" }),
  };
  const across = crafted(fahad, "request.create", "f7_buy_payment", { horseName: "مهرة", age: "3", requestType: "boarding", paymentTiming: "end" });
  seen("الحكم ٦", results);
  assert.deepEqual(results, { expense: REQUEST_ID_IN_USE, owner: REQUEST_ID_IN_USE, meal: REQUEST_ID_IN_USE, horse: HORSE_ID_EXISTS, request: REQUEST_ID_IN_USE });
  assert.equal(s.expenses.find((e) => e.id === "f7_buy_purchase")!.name, purchase.name);
  assert.equal(ownerClaim(s, "fahad", "2026-12-03"), 0, "فهد يبقى 0");
  assert.equal(serverMessageKey(REQUEST_ID_IN_USE), "actionIdAlreadyUsed");
  assert.equal(across, "", "طلب بمعرّف وثيقة في مجموعة أخرى لا يستبدل شيئًا فيُقبل");
  // الإنشاء العادي بمعرّف جديد يعمل، وإعادة الطلب نفسه من الفاعل نفسه بلا أثر.
  assert.ok(crafted(employee, "expense.save", "f7_new_vet", { ...vet, incurredAt: "2026-12-03" }) === "");
  assert.deepEqual(applyCommand(s, admin, { action: "stock.purchase", id: "f7_feed", requestId: "f7_buy", data: { amount: 10, total: 300, paidAt: "2026-12-02", method: "cash" } }, at("2026-12-02")), s);
  // الحجز الجديد خارج نافذة القراءة: الخادم يقرأ الوثيقة بمعرّف العملية قبل الأمر (index.ts).
  const index = readFileSync(new URL("../functions/src/index.ts", import.meta.url), "utf8");
  assert.ok(index.includes('if (c.action === "booking.create" && !state.bookings.some((b) => b.id === c.requestId)) {'));
});

test("الإصلاح الثامن، الحكم ١: قفل المالك يقرأ كل بند مسجل أيًّا كان تاريخه: مصروف 5 يناير والاحتساب من يناير، والتغيير في 10 ديسمبر يُرفض", () => {
  let s = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01", admin, "f7_jan");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f7_jan_vet", data: { ...vet, horseIds: ["f7_jan"], incurredAt: "2027-01-05" } }, at("2026-12-01"));
  const claim = (x: State, ownerId: string) => Math.round(x.horses.filter((h) => h.ownerId === ownerId)
    .reduce((n, h) => n + horseAccount(x, h, "2026-12-10", "2027-02-28").items.filter((i) => i.dueDate <= "2027-01-31").reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
  assert.equal(horseAccount(s, horse(s, "f7_jan"), "2026-12-10").items.length, 0, "لا بند حتى نهاية ديسمبر");
  const r = tryRun(() => applyCommand(s, employee, { action: "horse.save", id: "f7_jan", requestId: rid("own"),
    data: { ...horseData({ dueDate: "2027-01-01" }), ownerId: "saad", ownerTransfer: "move" } }, at("2026-12-10")));
  assert.equal(r.error, HORSE_OWNER_LOCKED_STAFF);
  assert.deepEqual([claim(s, "fahad"), claim(s, "saad")], [900, 0]);
  assert.equal(horseOwnerLock(s, horse(s, "f7_jan"), "2026-12-10", "employee"), HORSE_OWNER_LOCKED_STAFF);
  // ولا منع على تسجيل مصروف بتاريخ لاحق نفسه.
  assert.equal(tryRun(() => applyCommand(s, employee, { action: "expense.save", requestId: rid("vet2"), data: { ...vet, horseIds: ["f7_jan"], incurredAt: "2027-01-06" } }, at("2026-12-10"))).error, "");
});
