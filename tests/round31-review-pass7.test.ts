// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة السابعة): هجوم على الإصلاحين الثامن والتاسع (5388f40..b09d514): قاعدة الموظف بكل بنود الكشف
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// (ownerDueChange وstatementHorizon)، وقفل المالك بالحجز المؤكد، والشهر التلقائي (liveBillingValues)، وحارس الإنشاء (createdCollection)، والمعاينة = الحفظ.
// الفاشل عمدًا = عيب مؤكد (هدف للمنفّذ)، والناجح = سلوك صحيح ثابت بالاختبار. القسم «الدورة السابعة» في dl/r31-review.md، والأرقام في سطور [r31-p7].
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, visibleState, HORSE_OWNER_LOCKED_STAFF, HORSE_ID_EXISTS, REQUEST_ID_IN_USE, statementHorizon,
  type Actor, type Row, type State } from "../functions/src/domain";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { BOOKING_OWNER_CHANGED } from "../functions/src/service-commands";
import { financialSummary } from "../functions/src/finance";
import { horseStatement } from "../src/owner-statement";
import { billingPreview, billingStartDate, closedMonthsCharge, defaultBillingMonth, horseFormCheck, horseFormPayload, horseOwnerLock,
  liveBillingValues, savedHorseBilling } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p7_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p7] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `p7_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const result = (fn: () => State) => tryRun(fn).error || "قُبل";
/** كل ما يطالب به كشف مالك حتى أفق (حلّ موعده أو لم يحل). */
const ownerClaim = (s: State, ownerId: string, day: string, horizon = "2027-01-31") => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => n + horseAccount(s, h, day, horizon).items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
const vet = (data: Record<string, unknown> = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H],
  expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...data });
const recorded = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;

// ——— الحجز ———
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `p7_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), a.role === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
/** خيل فهد بلا أي بند (إيواء 0 من يناير)، وخدمة حجز، وحجز فهد المعلّق 150 يوم 2 يناير. */
const pendingBooking = () => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "p7_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "p7_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  return { s, id: s.bookings[s.bookings.length - 1].id as string };
};
const ownerChange = (s: State, actor: Actor, day = "2026-12-10") => tryRun(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, day, actor));
/** ما يقرؤه الخادم لحفظ الخيل (index.ts): حجوزات هذا الخيل المفتوحة وحدها.
 *  إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): والمعلّقة أيضًا (كان المؤكدة وحدها)، كما صار الخادم يقرأ. */
const serverView = (s: State) => ({ ...s, bookings: s.bookings.filter((b) => b.horseId === H && ["pending", "confirmed"].includes(b.status)) }) as State;

// إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١، حكم المنسق ٥): أُصلح العيب بالأمرين معًا. الطلب المعلّق برسوم يقفل المالك للموظف (الخادم والنموذج).
// وطلب مالك سابق لا يُؤكَّد بعد تغيّر مالك الخيل، لأي عضو (كـ service.add.review)، فيطلب المالك الحالي من جديد. كان الاختبار يتطلب أن يمر
// تغيير الموظف ثم التأكيد ثم الحضور وتقع الرسوم على فهد (150/0)؛ صار: التغيير يُرفض، وبعد تغيير مالك الإسطبل التأكيد يُرفض فلا رسوم على أحد.
test("د٧-١ (أُصلح في الإصلاح العاشر): حجز فهد المعلّق يقفل المالك للموظف، وبعد تغيير مالك الإسطبل للمالك لا يُؤكَّد الطلب، فلا تقع رسوم فهد على سعد", () => {
  const { s, id } = pendingBooking();
  const lockedWhilePending = [horseOwnerLock(visibleState(s, employee), horse(s), "2026-12-10", "employee") || "للتعديل",
    result(() => edit(serverView(s), { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)), ownerChange(s, employee).error];
  // مالك الإسطبل يغيّر المالك (حسب التصميم)، ثم لا يؤكد الطلب أحد.
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const confirms = [result(() => run(moved, employee, "booking.review", { decision: "confirm" }, id)), result(() => run(moved, admin, "booking.review", { decision: "confirm" }, id))];
  // إسطبلي (T-091، متابعة النقل ٢١ ديسمبر): الطلب المعلّق للمالك السابق يُلغى عند النقل نفسه ويُبلَّغ به، فتأكيده بعده «تمت مراجعة الحجز سابقًا».
  const declined = moved;
  // ومالك الخيل يعيد حجزه المؤكد إلى «معلّق» بتغيير موعده: يبقى القفل، ولا يُؤكَّد بعد تغيير المالك.
  let c = run(s, admin, "booking.review", { decision: "confirm" }, id);
  c = run(c, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, id);
  const afterMove = [c.bookings.find((x) => x.id === id)!.status, ownerChange(c, employee).error || "قُبل",
    result(() => run(edit(c, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10"), admin, "booking.review", { decision: "confirm" }, id))];
  const owners = [ownerClaim(declined, "fahad", "2027-01-02"), ownerClaim(declined, "saad", "2027-01-02")];
  seen("د٧-١ [القفل والطلب معلّق: النموذج، الخادم، الكامل؛ التأكيد بعد تغيير مالك الإسطبل: الموظف، مالك الإسطبل؛ الرفض؛ فهد/سعد؛ بعد نقل فهد للموعد]",
    [lockedWhilePending, confirms, declined.bookings.find((x) => x.id === id)!.status, owners, afterMove]);
  assert.deepEqual(lockedWhilePending, [HORSE_OWNER_LOCKED_STAFF, HORSE_OWNER_LOCKED_STAFF, HORSE_OWNER_LOCKED_STAFF]);
  assert.deepEqual(confirms, ["تمت مراجعة الحجز سابقًا", "تمت مراجعة الحجز سابقًا"]);
  assert.equal(declined.bookings.find((x) => x.id === id)!.status, "cancelled");
  assert.deepEqual(owners, [0, 0], "لا رسوم على سعد لحجز طلبه فهد");
  assert.equal(financialSummary(declined, "2027-01", "2027-01-02").revenue, owners[0] + owners[1], "مجموع الإسطبل = مجموع الملاك");
  assert.deepEqual(afterMove, ["pending", HORSE_OWNER_LOCKED_STAFF, "تمت مراجعة الحجز سابقًا"]);
});

test("د٧-٢ (سليم): الخادم والنموذج يتفقان على قفل الحجز: قراءة الخادم (المؤكدة على الخيل) = حالة الموظف الكاملة، والحجز المؤكد بعد فتح النموذج يظهر رفضه قبل الحفظ", () => {
  const { s, id } = pendingBooking();
  // حجز زائر مؤكد وحجز مالك لخيل آخر لا يقفلان.
  let t = add(s, { name: "برق", boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01", admin, "p7_other");
  t = run(t, admin, "booking.create", { serviceId: "p7_svc_ride", horseId: "p7_other", date: "2027-01-04", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  t = run(t, admin, "booking.create", { serviceId: "p7_svc_ride", who: "visitor", visitorName: "زائر", visitorPhone: "0500000000",
    date: "2027-01-05", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): الطلب المعلّق برسوم صار يقفل المالك، فيُلغي فهد طلبه أولًا لتبقى حالة «بلا قفل» (حجز خيل آخر وزائر)،
  // ثم يطلب حجزًا جديدًا بعد فتح النموذج ويؤكده مالك الإسطبل. كان: النموذج يُفتح والطلب الأول معلّق (لا يقفل يومها).
  const tc = run(t, fahad, "booking.cancel", {}, id);
  const unlocked = [result(() => edit(tc, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)), horseOwnerLock(visibleState(tc, employee), horse(tc), "2026-12-10", "employee") || "للتعديل"];
  // نموذج الموظف فُتح بلا حجز مفتوح، ثم طلب فهد حجزًا وأكده مالك الإسطبل: الحقل ما زال قابلًا للتعديل (حُسب عند الفتح)، لكن فحص النموذج على الحالة الحية يرفض قبل الحفظ.
  const openedOn = visibleState(tc, employee);
  const fieldAtOpen = horseOwnerLock(openedOn, horse(tc), "2026-12-10", "employee") || "للتعديل";
  const again = run(tc, fahad, "booking.create", { serviceId: "p7_svc_ride", horseId: H, date: "2027-01-06", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const live = run(again, admin, "booking.review", { decision: "confirm" }, again.bookings[again.bookings.length - 1].id);
  const check = horseFormCheck(visibleState(live, employee), { ...horse(live), ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", "employee").problem;
  const server = [result(() => edit(live, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)), result(() => edit(serverView(live), { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)),
    result(() => edit(serverView(live), { name: "نجمة الشمال" }, "2026-12-10", employee))];
  // قراءة الخادم الجزئية للحجوزات لا تغيّر ما يحفظه حفظ الخيل (لا كتابة على الحجوزات).
  const full = edit(live, { name: "نجمة الشمال" }, "2026-12-10"), part = edit(serverView(live), { name: "نجمة الشمال" }, "2026-12-10");
  seen("د٧-٢ [بلا قفل (حجز خيل آخر وزائر)؛ الحقل عند الفتح؛ الفحص الحي؛ الخادم كامل/جزئي/الاسم]", [unlocked, fieldAtOpen, check, server]);
  assert.deepEqual(unlocked, ["قُبل", "للتعديل"]);
  assert.equal(fieldAtOpen, "للتعديل");
  assert.equal(check, HORSE_OWNER_LOCKED_STAFF);
  assert.deepEqual(server, [HORSE_OWNER_LOCKED_STAFF, HORSE_OWNER_LOCKED_STAFF, "قُبل"]);
  assert.deepEqual(horse(full), horse(part));
  assert.deepEqual(full.bookings, live.bookings);
  // index.ts: الاستعلام على الخيل والمؤكد، ولا يمر حفظ الخيل بقراءة الحجز بمعرّفه.
  const index = readFileSync("functions/src/index.ts", "utf8");
  // إسطبلي (الجولة ٣٢، N-08): والإخراج يقرأ حجوزات الخيل بقراءته الخاصة (c.id معرّف الخيل لا حجز).
  assert.ok(index.includes(`if (!["booking.create", "horse.save", "horse.checkout"].includes(c.action) && c.id && needs[c.action].includes("bookings")`));
});

test("د٧-٣ (عيب صنف ٢، فاشل عمدًا): مصروف على المالك بتاريخ لاحق يمد أفق القاعدة، فتُرفض رسوم تسري من يناير لم تظهر في كشف المالك", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p7_vet_jan", data: vet({ incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  const plain = add(stable(), {}, "2026-12-01");
  const statement = horseStatement(s, horse(s), "2026-12-10");
  const months = (st: State) => [...new Set(horseAccount(st, horse(st), "2026-12-10", statementHorizon(st, horse(st), "2026-12-10")).items
    .filter((x) => x.kind === "boarding").map((x) => String(x.cycleKey).slice(0, 7)))];
  const results = {
    plain: result(() => edit(plain, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee)),
    withJanExpense: result(() => edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee)),
    name: result(() => edit(s, { name: "نجمة الشمال" }, "2026-12-10", employee)),
  };
  // و«رصيد سابق» لخيل يبدأ في مارس يمد الأفق إلى مارس.
  let o = add(stable(), { entryDate: "2026-12-01", dueDate: "2027-03-01" }, "2026-12-01");
  o = applyCommand(o, admin, { action: "horse.save", id: H, requestId: "p7_opening", data: { ...horseData({ dueDate: "2027-03-01" }), openingAmount: "450" } }, at("2026-12-01"));
  const opening = result(() => edit(o, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee));
  seen("د٧-٣ [أشهر الإيواء في الأفق: بلا مصروف، مع مصروف يناير؛ بنود الكشف المعروضة للمالك؛ النتائج؛ رصيد سابق وبداية مارس]",
    [months(plain), months(s), statement.upcoming.map((u) => u.date), results, horse(o).openingBalance, opening]);
  // إسطبلي (الجولة ٣١، الإصلاح العاشر): حُذف `: Row` من معامل upcoming (نوعه DatedDue) كي ينجح tsc؛ التأكيدات كما هي.
  assert.deepEqual(months(s), ["2026-12", "2027-01", "2027-02"]);
  assert.ok(!statement.upcoming.some((u) => String(u.date).slice(0, 7) === "2027-01" && String(u.date) !== "2027-01-05"),
    "كشف المالك لا يعرض إيواء يناير الآن");
  assert.equal(results.plain, "قُبل");
  assert.equal(results.name, "قُبل");
  assert.deepEqual([results.withJanExpense, opening], ["قُبل", "قُبل"], "رسوم تسري من شهر لم يظهر إيواؤه في كشف المالك تُقبل كما تُقبل بلا المصروف");
});

test("د٧-٤ (سليم): تعديلات الموظف المشروعة على خيل عليه كل أنواع البنود تُقبل، ولا يتغير مبلغ", () => {
  let s = applyCommand(stable(), admin, { action: "meal.save", requestId: "p7_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed", minThreshold: 2,
    feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-11-01"));
  s = applyCommand(s, admin, { action: "stock.purchase", id: "p7_feed", requestId: "p7_buy", data: { amount: 10, total: 300, paidAt: "2026-11-01", method: "cash" } }, at("2026-11-01"));
  s = add(s, { entryDate: "2026-11-01", dueDate: "2027-01-01" }, "2026-11-02");
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "p7_open", data: { ...horseData({ entryDate: "2026-11-01", dueDate: "2027-01-01" }), openingAmount: "450" } }, at("2026-11-02"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "p7_svc_shoe", data: { kind: "horse", name: "حدوة", billing: "per_use", unit: "session", price: 80, description: "" } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "p7_svc_ride", data: ride }, at("2026-12-01"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "p7_vet", data: vet() }, at("2026-12-05"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "p7_vet_feb", data: vet({ incurredAt: "2027-02-03", cost: 120 }) }, at("2026-12-05"));
  s = applyCommand(s, employee, { action: "service.record", requestId: "p7_rec", data: { serviceId: "p7_svc_shoe", horseId: H, date: "2026-12-06", quantity: 1, expectedUnitPrice: 80 } }, at("2026-12-06"));
  s = run(s, fahad, "booking.create", { serviceId: "p7_svc_ride", horseId: H, date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const bid = s.bookings[s.bookings.length - 1].id;
  s = run(s, employee, "booking.review", { decision: "confirm" }, bid);
  s = run(s, employee, "booking.attendance", { attended: true }, bid, "2026-12-12T14:05:00Z");
  const before = [ownerClaim(s, "fahad", "2026-12-13", "2027-03-31"), ownerClaim(s, "saad", "2026-12-13", "2027-03-31")];
  const edits: Record<string, Record<string, unknown>> = { name: { name: "نجمة الشمال" }, notes: { notes: "فحص" }, registration: { registrationNum: "SA-7" },
    feeding: { feeding: [{ mealTypeId: "p7_feed", quantity: 2, frequency: "daily" }] }, status: { status: "boarding_breeding" }, fee: { boardingFee: 700, feeFromMonth: "2027-04" } };
  const out: Record<string, string> = {};
  for (const [k, data] of Object.entries(edits)) {
    const r = tryRun(() => edit(s, data, "2026-12-13", employee));
    out[k] = r.error || (JSON.stringify([ownerClaim(r.state!, "fahad", "2026-12-13", "2027-03-31"), ownerClaim(r.state!, "saad", "2026-12-13", "2027-03-31")]) === JSON.stringify(before) ? "قُبل، المبالغ كما هي" : "قُبل وتغيّر مبلغ");
  }
  // وتسجيل حدث جديد بعد ذلك من الموظف (خدمة ومصروف) مقبول.
  out.recordAfter = result(() => applyCommand(s, employee, { action: "service.record", requestId: "p7_rec2", data: { serviceId: "p7_svc_shoe", horseId: H, date: "2026-12-13", quantity: 1, expectedUnitPrice: 80 } }, at("2026-12-13")));
  seen("د٧-٤ [فهد/سعد قبل؛ النتائج]", [before, out]);
  for (const k of Object.keys(edits)) assert.equal(out[k], "قُبل، المبالغ كما هي", k);
  assert.equal(out.recordAfter, "قُبل");
  assert.equal(ownerChange(s, employee, "2026-12-13").error, HORSE_OWNER_LOCKED_STAFF);
});

test("د٧-٥ (سليم): تسلسلات الموظف لا تنقل مبلغًا ولا تغيّره: البداية بعد مصروف بعيد، والمالك بعد إلغاء البند، والإخراج اليوم ثم الاستعادة", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p7_vet_jun", data: vet({ incurredAt: "2027-06-01" }) }, at("2026-12-02"));
  const res: Record<string, string> = {
    startToJuly: result(() => edit(s, { dueDate: "2027-07-01" }, "2026-12-10", employee)),
    startToJan: result(() => edit(s, { dueDate: "2027-01-01" }, "2026-12-10", employee)),
    owner: result(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)),
    private: result(() => edit(s, { status: "private" }, "2026-12-10", employee)),
  };
  // إخراج اليوم (تسجيل) ثم استعادة اليوم لخيل «بعدد أيام الإقامة»: المبلغ يعود كما كان، ولا يتغير المالك.
  const p = add(stable(), { billingPolicy: "per_day" }, "2026-12-01");
  const out = applyCommand(p, employee, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitReason: "customer_request", exitDate: "2026-12-20" } }, at("2026-12-20"));
  const back = applyCommand(out, employee, { action: "horse.restore", id: H, requestId: rid("back"), data: { entryDate: "2026-12-20" } }, at("2026-12-20"));
  const dec = (st: State) => horseAccount(st, horse(st), "2026-12-20").items.filter((x) => x.kind === "boarding").reduce((n, x) => n + x.amount, 0);
  seen("د٧-٥ [النتائج؛ إيواء ديسمبر: قبل، بعد الإخراج، بعد الاستعادة]", [res, [dec(p), dec(out), dec(back)]]);
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-١ ود٧-ع٢): القاعدة تقارن البنود بندًا ببند، والإيواء للأشهر التي يعرضها كشف المالك وحدها (حتى نهاية
  // الشهر الحالي)؛ كان 4,200 (إيواء ديسمبر حتى يونيو لأن مصروف يونيو مدّ الأفق). البند المسجّل هنا إيواء ديسمبر 600، والرفض باقٍ.
  assert.equal(res.startToJuly, recorded("600.00"));
  assert.equal(res.startToJan, recorded("600.00"));
  assert.equal(res.owner, HORSE_OWNER_LOCKED_STAFF);
  assert.notEqual(res.private, "قُبل");
  assert.equal(dec(back), dec(p), "الاستعادة في يوم الإخراج نفسه لا تزيد ولا تنقص إيواء الشهر");
});

test("د٧-٦ (سليم): الشهر التلقائي يتبع اليوم في مسار النموذج: خيل «ملك الإسطبل» يُحوَّل إلى إيواء، والموظف، والمختار باليد، والمعاينة = الحفظ", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "p7_old");
  s = add(s, { status: "private", entryDate: "2026-11-10", dueDate: "" }, "2026-11-20");
  // نموذج تعديل خيل «ملك الإسطبل» فُتح في 30 نوفمبر: بلا بداية محفوظة، فالبداية تلقائية (billingManual: false).
  const opened = { ...horse(s), ...savedHorseBilling(s, horse(s), "2026-11-30"), status: "boarding", formRevision: undefined };
  delete (opened as Row).formRevision;
  const payload = horseFormPayload(s, horse(s), opened, "2026-12-01", "admin");
  const saved = applyCommand(s, admin, { action: "horse.save", id: H, requestId: rid("conv"), data: payload }, at("2026-12-01"));
  const prior = ((horse(saved).priorBoarding || []) as Row[]).reduce((m, e) => m + Number(e.boarding || 0), 0);
  const live = liveBillingValues(s, opened, "2026-12-01");
  const shown = closedMonthsCharge(s, { ...opened, dueDate: live.dueDate }, "2026-12-01");
  const preview = billingPreview(s, { ...opened, dueDate: live.dueDate }, "2026-12-01")?.lines.join(" ");
  const dec = horseAccount(saved, horse(saved), "2026-12-01").items.filter((x) => x.kind === "boarding").map((x) => [x.cycleKey, x.amount]);
  // في اليوم نفسه (فُتح وحُفظ في 1 ديسمبر) لا يتغير شيء؛ والقيمة التي بلا شهر صالح تُترك كما هي.
  const same = liveBillingValues(s, { ...opened, billingMonth: "2026-12", dueDate: "2026-12-01" }, "2026-12-01");
  const empty = liveBillingValues(s, { billingMonth: "" }, "2026-12-01");
  seen("د٧-٦ [عند الفتح، عند الحفظ، المرسل، المثبت عن نوفمبر، المعاينة، بنود الإيواء]", [savedHorseBilling(s, horse(s), "2026-11-30"), live.billingMonth, payload.dueDate, prior, shown?.amount ?? 0, preview, dec]);
  assert.equal(savedHorseBilling(s, horse(s), "2026-11-30").billingMonth, "2026-11");
  assert.deepEqual([live.billingMonth, payload.dueDate, prior, shown?.amount ?? 0], ["2026-12", "2026-12-01", 0, 0]);
  assert.deepEqual(dec, [["2026-12-01", 600]]);
  assert.ok(preview?.includes("600"));
  assert.equal(same.billingMonth, "2026-12");
  assert.deepEqual(empty, { billingMonth: "" });
});

test("د٧-٧ (سليم): حارس الإنشاء في مجموعته وحدها: لا رفض لإنشاء بمعرّف من مجموعة أخرى، ولا استبدال لوثيقة في المجموعة نفسها، وإعادة الطلب نفسه بلا أثر", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, employee, { action: "expense.save", requestId: "p7_vet", data: vet() }, at("2026-12-05"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "p7_svc_ride", data: ride }, at("2026-12-05"));
  s = run(s, fahad, "booking.create", { serviceId: "p7_svc_ride", horseId: H, date: "2026-12-20", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const bid = s.bookings[s.bookings.length - 1].id as string;
  const out = {
    // خيل جديد بمعرّف مصروف قائم: مجموعة أخرى، يُقبل والمصروف باقٍ.
    horseWithExpenseId: (() => { const r = tryRun(() => add(s, { name: "برق" }, "2026-12-06", employee, "p7_vet")); return r.error || `قُبل، المصروف ${r.state!.expenses.find((e) => e.id === "p7_vet")?.cost}`; })(),
    expenseWithHorseId: result(() => applyCommand(s, employee, { action: "expense.save", requestId: H, data: vet({ name: "علاج" }) }, at("2026-12-06"))),
    horseWithHorseId: result(() => add(s, { name: "برق" }, "2026-12-06", employee, H)),
    bookingWithBookingId: result(() => applyCommand(s, admin, { action: "booking.create", requestId: bid, data: { serviceId: "p7_svc_ride", horseId: H, date: "2026-12-21",
      time: "17:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === "p7_svc_ride")!, 150, "owner").text } }, at("2026-12-06"))),
    ownerWithOwnerId: result(() => applyCommand(applyCommand(s, admin, { action: "owner.save", requestId: "p7_owner_new", data: { displayName: "ماجد" } }, at("2026-12-06")),
      employee, { action: "owner.save", requestId: "p7_owner_new", data: { displayName: "بديل" } }, at("2026-12-06"))),
    editExpenseAsAdmin: result(() => applyCommand(s, admin, { action: "expense.save", id: "p7_vet", requestId: "p7_vet_edit", data: vet({ cost: 250 }) }, at("2026-12-06"))),
    reviewWithHorseId: result(() => applyCommand(s, employee, { action: "booking.review", id: bid, requestId: H, data: { decision: "confirm" } }, at("2026-12-06"))),
  };
  const again = applyCommand(s, employee, { action: "expense.save", requestId: "p7_vet", data: vet() }, at("2026-12-05"));
  seen("د٧-٧", out);
  // إسطبلي (T-157): المعرّف نفسه للعضو نفسه بأمر آخر كان يُقال عنه «تم» ولا يُكتب شيء؛ صار يُرفض، والمصروف باقٍ.
  assert.match(out.horseWithExpenseId, /حُفظت العملية الأولى من هذا النموذج/); assert.equal(s.expenses.find((e) => e.id === "p7_vet")?.cost, 300);
  assert.equal(out.expenseWithHorseId, "قُبل");
  assert.equal(out.horseWithHorseId, HORSE_ID_EXISTS);
  assert.equal(out.bookingWithBookingId, REQUEST_ID_IN_USE);
  assert.equal(out.ownerWithOwnerId, REQUEST_ID_IN_USE);
  assert.equal(out.editExpenseAsAdmin, "قُبل");
  assert.equal(out.reviewWithHorseId, "قُبل");
  assert.deepEqual(again, s, "إعادة الطلب نفسه من صاحبه بلا أثر");
});

test("د٧-٨ (سليم): المعاينة = الحفظ بعد الإصلاح الثامن: الأساس مع سجل رسوم بتغييرين، وخيل الموظف الجديد بنوفمبر مقفل باليد", () => {
  // خيل «بعدد أيام الإقامة» دخل 16 ديسمبر 310، ثم 400 «شهر كامل» من فبراير: المعاينة في 20 ديسمبر تذكر 160 لديسمبر.
  const s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day" }, "2026-12-16");
  const values = { ...horse(s), boardingFee: 400, billingPolicy: "full_month", feeFromMonth: "2027-02" };
  const lines = billingPreview(s, values, "2026-12-20")!.lines.join(" ");
  const saved = edit(s, { boardingFee: 400, billingPolicy: "full_month", feeFromMonth: "2027-02" }, "2026-12-20");
  const items = horseAccount(saved, horse(saved), "2026-12-20", "2027-02-28").items.filter((x) => x.kind === "boarding").map((x) => x.amount);
  // الموظف يسجل خيلًا جديدًا دخل 5 نوفمبر بعد إقفال نوفمبر، ويختار نوفمبر بيده: المعاينة 600 = الحفظ 600 (سطر ق-1).
  let c = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "p7_old");
  c = applyCommand(c, admin, { action: "finance.rollover", requestId: "p7_roll", data: {} }, at("2026-12-02"));
  const emp = visibleState(c, employee);
  const manual = { name: "برق", ownerId: "saad", status: "boarding", entryDate: "2026-11-05", billingMonth: "2026-11", billingManual: true,
    dueDate: billingStartDate("2026-11-05", "2026-11"), boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", openingAmount: "", feeding: [] };
  const shown = closedMonthsCharge(emp, manual, "2026-12-03");
  const savedNew = applyCommand(c, employee, { action: "horse.save", requestId: "p7_new", data: horseFormPayload(emp, undefined, manual, "2026-12-03", "employee") }, at("2026-12-03"));
  const prior = ((horse(savedNew, "p7_new").priorBoarding || []) as Row[]).reduce((m, e) => m + Number(e.boarding || 0), 0);
  seen("د٧-٨ [المعاينة، الكشف ديسمبر–فبراير؛ الافتراضي عند الموظف، المعاينة، المثبت]", [lines, items, defaultBillingMonth(emp, "2026-11-05", "2026-12-03"), shown?.amount, prior]);
  assert.ok(lines.includes("160"), "ديسمبر بمبلغ الكشف");
  assert.deepEqual(items, [160, 310, 400]);
  assert.equal(defaultBillingMonth(emp, "2026-11-05", "2026-12-03"), "2026-12");
  assert.equal(shown?.amount, prior);
  assert.equal(prior, 600);
});
