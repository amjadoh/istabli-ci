// إسطبلي (الجولة ٣١، مراجعة، الدورة الثامنة): هجوم مستقل على الإصلاح العاشر (d5b1333..9f76795) وتفاعله مع الإصلاحين الثامن والتاسع.
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// أوامر الخادم نفسها (applyCommand)، وما يعرضه النموذج (src/billing-start) وما تعرضه قائمة الحجوزات (bookingOwnerChanged). الأرقام في سطور [r31-p8].
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, HORSE_OWNER_LOCKED_STAFF, HORSE_CHANGED_SINCE_OPENED, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { BOOKING_OWNER_CHANGED, bookingOwnerChanged } from "../functions/src/service-commands";
import { PRIVATE_FEE_BOOKING, PRIVATE_OUTSTANDING, privateConversionProblem, statementSnapshot } from "../functions/src/prior-boarding";
import { financialSummary } from "../functions/src/finance";
import { horseFormCheck, horseFormPayload, horseOwnerLock } from "../src/billing-start";
import { horseFormRevision } from "../functions/src/horse-revision";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "p8_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-p8] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `p8_${p}_${++seq}`;
const values = (s: State, data: Record<string, unknown>) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return { ...h, ...data };
};
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: values(s, data) }, at(day));
const result = (fn: () => State) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const tryRun = (fn: () => State): { state?: State; error?: string } => { try { return { state: fn() }; } catch (e) { return { error: (e as Error).message }; } };
const expense = (data: Record<string, unknown> = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H],
  expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...data });
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `p8_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), data.who === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
/** كل ما على مالك في يوم: مجموع بنود كشوف خيوله (حتى نهاية الشهر الذي يلي اليوم). */
const ownerClaim = (s: State, owner: string, day: string) => s.horses.filter((h) => h.ownerId === owner)
  .reduce((m, h) => m + horseAccount(s, h, day, "2027-02-28").items.reduce((k, x) => k + x.amount, 0), 0);
/** خيل فهد بلا أي بند (إيواء 0 من يناير)، وخدمة «ركوب» 150، وطلب حجز من فهد يوم 2 يناير. */
const booked = (confirm: boolean) => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "p8_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "p8_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  return { s, id };
};
const item = (s: State, day: string, month: string) => {
  const x = horseAccount(s, horse(s), day).items.find((i) => i.kind === "boarding" && String(i.cycleKey || i.dueDate).startsWith(month));
  return x && { amount: x.amount, dueDate: x.dueDate };
};
const dueNow = (s: State, day: string) => horseAccount(s, horse(s), day).items.filter((i) => i.dueDate <= day).reduce((m, i) => m + i.remaining, 0);

// ——— (أ) قرار المنفّذ: تغيّر الموعد وحده بالمبلغ نفسه ———

test("د٨-١ (عيب، صنف ١، فاشل عمدًا): قرار المنفّذ (الموعد وحده لا يُعدّ) يترك الموظف يجعل مستحقًا حلّ موعده غير مستحق (600 ← 0 اليوم)، والتحذير يقول «سيُزال 600»", () => {
  // «أول كل شهر» و«الشهر كاملًا»: ديسمبر 600 يستحق يوم الدخول. في 10 ديسمبر: مستحق الآن 600. الموظف يصحّح الدخول إلى 31 ديسمبر (بعد اليوم).
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  const later = { entryDate: "2026-12-31", dueDate: "2026-12-31" };
  const r = tryRun(() => edit(s, later, "2026-12-10", employee));
  const check = horseFormCheck(s, values(s, later), "2026-12-10", "employee");
  // والاتجاه المعاكس: خيل سُجّل بدخول قادم (20 ديسمبر)، فيقدّمه الموظف إلى 2 ديسمبر فيصير 600 مستحقًا الآن (0 ← 600).
  const f = add(stable(), { paymentTiming: "start", entryDate: "2026-12-20", dueDate: "2026-12-20" }, "2026-12-01");
  const earlier = tryRun(() => edit(f, { entryDate: "2026-12-02", dueDate: "2026-12-02" }, "2026-12-10", employee));
  seen("د٨-١ [الموظف: النتيجة؛ ديسمبر قبل/بعد؛ المستحق الآن قبل/بعد؛ فحص النموذج؛ الاتجاه المعاكس: النتيجة، المستحق قبل/بعد]", [
    r.error || "قُبل", item(s, "2026-12-10", "2026-12"), r.state && item(r.state, "2026-12-10", "2026-12"), dueNow(s, "2026-12-10"),
    r.state && dueNow(r.state, "2026-12-10"), check, earlier.error || "قُبل", dueNow(f, "2026-12-10"), earlier.state && dueNow(earlier.state, "2026-12-10")]);
  // الحقائق: المبلغ والمالك والوجود كما هي، والموعد وحده تغيّر، فيقع المستحق اليوم 600 ← 0؛ والنموذج يحذّر بالرقم نفسه ولا يرفض.
  assert.equal(item(s, "2026-12-10", "2026-12")?.amount, 600);
  assert.ok(check.warning.includes("600"), check.warning);
  // المتوقع (القاعدة ٣: «الموظف لا يحفظ تعديلًا يُزيل مستحقًا حلّ موعده … بالرقم نفسه الذي يعرضه التحذير»؛ والحكم A: «الموظف لا يغيّر
  // مستحقًا حلّ موعده، أي فرق يُرفض»): يُرفض الاتجاهان، بالرسالة employeeChangesDue و600.
  assert.ok(r.error?.includes("600.00"), "الموظف لا يجعل مستحقًا حلّ موعده غير مستحق: " + (r.error || "قُبل"));
  assert.ok(earlier.error?.includes("600.00"), "الموظف لا يجعل مبلغًا لم يحل موعده مستحقًا اليوم: " + (earlier.error || "قُبل"));
  assert.ok(check.problem.includes("600.00"), "النموذج يعرض الرفض قبل الحفظ");
});

test("د٨-٢ (سليم): تغيّر الموعد داخل ما حلّ موعده (1 ← 5 ديسمبر، والتقرير ليس مقفلًا) لا يغيّر مستحقًا ولا يُرفض؛ و«آخر كل شهر» لا يتأثر بالدخول", () => {
  const s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  const inside = tryRun(() => edit(s, { entryDate: "2026-12-05", dueDate: "2026-12-05" }, "2026-12-10", employee));
  const e = add(stable(), {}, "2026-12-01");
  const endTiming = tryRun(() => edit(e, { entryDate: "2026-12-07", dueDate: "2026-12-07" }, "2026-12-10", employee));
  seen("د٨-٢ [داخل ما حلّ: النتيجة، البند؛ آخر الشهر: النتيجة، البند]", [inside.error || "قُبل", inside.state && item(inside.state, "2026-12-10", "2026-12"),
    endTiming.error || "قُبل", endTiming.state && item(endTiming.state, "2026-12-10", "2026-12")]);
  assert.deepEqual(item(inside.state!, "2026-12-10", "2026-12"), { amount: 600, dueDate: "2026-12-05" });
  assert.equal(dueNow(inside.state!, "2026-12-10"), 600);
  assert.deepEqual(item(endTiming.state!, "2026-12-10", "2026-12"), { amount: 600, dueDate: "2026-12-31" });
});

// ——— (ب) المقارنة بندًا ببند ———

test("د٨-٣ (سليم): مفاتيح اللقطة: مصروف ورصيد سابق وخدمة مسجلة وحجز محضور بمعرّفاتها، والإيواء والخدمة الشهرية للشهر الحالي وحده", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p8_vet_mar", data: expense({ incurredAt: "2027-03-03", cost: 120 }) }, at("2026-12-02"));
  s = applyCommand(s, admin, { action: "expense.save", requestId: "p8_stable_apr", data: expense({ chargedTo: "stable", incurredAt: "2027-04-03", cost: 90 }) }, at("2026-12-02"));
  const keys = [...statementSnapshot(s, [horse(s)], "2026-12-10").keys()].sort();
  // رسوم تسري من يناير تُقبل رغم أن مصروف مارس مدّ الأفق إلى أبريل؛ ورسوم تسري من ديسمبر تُرفض بـ100.
  const r = [result(() => edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee)),
    result(() => edit(s, { boardingFee: 700, feeFromMonth: "2026-12" }, "2026-12-10", employee))];
  seen("د٨-٣ [المفاتيح؛ من يناير، من ديسمبر]", [keys, r]);
  assert.deepEqual(keys, [`${H}|boarding|2026-12`, `${H}|expense_p8_vet_mar`].sort());
  assert.equal(r[0], "قُبل");
  assert.ok(r[1].includes("100.00"), r[1]);
});

test("د٨-٤ (سليم): الإخراج بتاريخ سابق «الشهر كاملًا» مع مصروف على المالك بعد الخروج: البنود كما هي فيُقبل؛ و«بعدد أيام الإقامة» يُرفض بفرق البند", () => {
  let full = add(stable(), {}, "2026-12-01");
  full = applyCommand(full, admin, { action: "expense.save", requestId: "p8_vet_jan", data: expense({ incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  const out = (st: State) => tryRun(() => applyCommand(st, employee, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitDate: "2026-12-05", exitReason: "customer_request" } }, at("2026-12-10")));
  const a = out(full);
  const perDay = add(stable(), { billingPolicy: "per_day", boardingFee: 310 }, "2026-12-01");
  const b = out(perDay);
  const claim = (st?: State) => st && horseAccount(st, horse(st), "2026-12-10", "2027-02-28").items.map((x) => [x.kind, x.amount]);
  seen("د٨-٤ [الشهر كاملًا: النتيجة، البنود قبل/بعد؛ بعدد الأيام: النتيجة]", [a.error || "قُبل", claim(full), claim(a.state), b.error || "قُبل"]);
  // الأشهر بعد الحالي (يناير وفبراير) تسقط كما تسقط بالإخراج بتاريخ اليوم؛ ديسمبر 600 والمصروف 300 (بعد الخروج) باقيان.
  assert.equal(a.error, undefined);
  assert.deepEqual(claim(a.state), [["boarding", 600], ["expense", 300]]);
  assert.ok(b.error?.includes("270.00"), b.error);
});

// ——— الحجز: التأكيد بعد تغيّر المالك، والقفل، والتحويل ———

test("د٨-٥ (سليم): التأكيد بعد تغيّر المالك لا يمس حجز الزائر، ولا حجز الإدارة، ويُقبل إن عاد الخيل إلى مالكه؛ والواجهة (حالة الموظف) = الخادم", () => {
  const { s, id } = booked(false);
  // طلب زائر بنفسه (معلّق؛ حجز الزائر من الإدارة يُنشأ مؤكدًا).
  const visitorActor: Actor = { uid: "v_1", role: "visitor", displayName: "زائر" };
  let t = Object.assign(s, { visitorAccounts: [{ id: "v_1", uid: "v_1", name: "زائر", phone: "0500000000", charges: [], payments: [] }] }) as State;
  const v = tryRun(() => run(t, visitorActor, "booking.create", { serviceId: "p8_svc_ride", who: "visitor", date: "2027-01-03", time: "17:00", acceptPolicy: true, expectedPrice: 150 }));
  const moved = edit(v.state || t, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const visitorId = v.state && v.state.bookings[v.state.bookings.length - 1].id;
  const visitorConfirm = visitorId ? result(() => run(moved, employee, "booking.review", { decision: "confirm" }, visitorId)) : "لا حجز زائر: " + v.error;
  // حجز من الإدارة لخيل سعد بعد النقل: مؤكد عند الإنشاء، فلا مراجعة.
  const staffMade = run(moved, employee, "booking.create", { serviceId: "p8_svc_ride", horseId: H, date: "2027-01-04", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const sb = staffMade.bookings[staffMade.bookings.length - 1];
  // عاد الخيل إلى فهد: يُؤكَّد طلبه.
  const back = edit(moved, { ownerId: "fahad", ownerTransfer: "move" }, "2026-12-10");
  const backConfirm = result(() => run(back, employee, "booking.review", { decision: "confirm" }, id));
  const fahadBooking = moved.bookings.find((x) => x.id === id)!;
  const ui = [bookingOwnerChanged(visibleState(moved, employee), fahadBooking), bookingOwnerChanged(visibleState(back, employee), fahadBooking)];
  seen("د٨-٥ [حجز الزائر؛ حجز الإدارة: الحالة والمالك؛ بعد العودة لفهد؛ الواجهة: بعد النقل، بعد العودة]", [visitorConfirm, [sb.status, sb.ownerId], backConfirm, ui]);
  assert.equal(visitorConfirm, "قُبل");
  assert.deepEqual([sb.status, sb.ownerId], ["confirmed", "saad"]);
  // إسطبلي (T-091، متابعة النقل ٢١ ديسمبر): طلب فهد المعلّق أُلغي عند النقل الأول وبُلِّغ به، فلا يعود بعودة الخيل إليه (كان «قُبل»).
  assert.equal(backConfirm, "تمت مراجعة الحجز سابقًا");
  assert.deepEqual(ui, [true, false]);
});

// إسطبلي (الجولة ٣١، مراجعة، الدورة الثامنة): صنف ١ (عضو يعمل خارج عضويته: فهد لم يعد مالك الخيل ويسجّل مبلغًا على كشف سعد)، فيبقى فاشلًا.
test("د٨-٦ (عيب، صنف ١، يحتاج حكمًا، فاشل عمدًا): بعد نقل الخيل من فهد إلى سعد يلغي فهد حجزه المؤكد إلغاءً متأخرًا فتقع رسوم الإلغاء 75 على سعد، وسعد لا يملك إلغاءه", () => {
  const { s, id } = booked(true);
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const late = "2027-01-02T09:00:00Z"; // قبل الموعد بأقل من 12 ساعة
  const bySaad = result(() => run(moved, saad, "booking.cancel", { expectedFee: 75 }, id, late));
  const byFahad = tryRun(() => run(moved, fahad, "booking.cancel", { expectedFee: 75 }, id, late));
  const st = byFahad.state;
  const owners = st ? [ownerClaim(st, "fahad", "2027-01-02"), ownerClaim(st, "saad", "2027-01-02")] : [];
  const fahadSees = visibleState(moved, fahad).bookings.some((b) => b.id === id), saadSees = visibleState(moved, saad).bookings.some((b) => b.id === id);
  seen("د٨-٦ [سعد يلغي؛ فهد يلغي؛ فهد/سعد بعد إلغاء فهد؛ يرى الحجز: فهد، سعد]", [bySaad, byFahad.error || "قُبل", owners, fahadSees, saadSees]);
  if (st) assert.equal(financialSummary(st, "2027-01", "2027-01-02").revenue, owners[0] + owners[1], "مجموع الإسطبل = مجموع الملاك");
  // المتوقع: من لم يعد يملك الخيل لا يُنشئ رسومًا على كشف مالكه الحالي (والمالك الحالي يتحمل رسوم حجز لا يستطيع إلغاءه).
  assert.ok(byFahad.error || owners[1] === 0, "فهد (المالك السابق) يحمّل سعد رسوم إلغاء متأخر لحجز لا يملكه سعد ولا يستطيع إلغاءه");
});

test("د٨-٧ (سليم): قفل المالك والتحويل بالحجز المفتوح: الموظف يرفض الطلب ثم يغيّر المالك بلا رسوم على أحد؛ والحجز المجاني والملغي لا يمنعان التحويل", () => {
  const { s, id } = booked(false);
  const rejected = run(s, employee, "booking.review", { decision: "reject" }, id);
  const after = tryRun(() => edit(rejected, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee));
  const lock = [horseOwnerLock(visibleState(s, employee), horse(s), "2026-12-10", "employee") || "للتعديل",
    horseOwnerLock(visibleState(rejected, employee), horse(rejected), "2026-12-10", "employee") || "للتعديل"];
  const conv = [privateConversionProblem(s, horse(s), "2026-12-10"), privateConversionProblem(rejected, horse(rejected), "2026-12-10") || "لا سبب",
    result(() => edit(s, { status: "private" }, "2026-12-10")), result(() => edit(rejected, { status: "private" }, "2026-12-10", employee))];
  // خيل عليه بند (إيواء ديسمبر 600) وحجز معلّق: سبب البند يأتي أولًا.
  let w = add(stable(), {}, "2026-12-01", admin, "p8_w_horse");
  w = applyCommand(w, admin, { action: "service.save", requestId: "p8_svc_ride2", data: ride }, at("2026-12-01"));
  w = run(w, fahad, "booking.create", { serviceId: "p8_svc_ride2", horseId: "p8_w_horse", date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  seen("د٨-٧ [الموظف يغيّر المالك بعد الرفض؛ القفل: معلّق، بعد الرفض؛ التحويل: السبب معلّق، بعد الرفض، مالك الإسطبل، الموظف بعد الرفض؛ سبب خيل عليه بند]",
    [after.error || "قُبل", lock, conv, privateConversionProblem(w, horse(w, "p8_w_horse"), "2026-12-10")]);
  assert.equal(after.error, undefined);
  assert.deepEqual([ownerClaim(after.state!, "fahad", "2027-01-02"), ownerClaim(after.state!, "saad", "2027-01-02")], [0, 0]);
  assert.deepEqual(lock, [HORSE_OWNER_LOCKED_STAFF, "للتعديل"]);
  assert.deepEqual(conv, [PRIVATE_FEE_BOOKING, "لا سبب", PRIVATE_FEE_BOOKING, "قُبل"]);
  assert.equal(privateConversionProblem(w, horse(w, "p8_w_horse"), "2026-12-10"), PRIVATE_OUTSTANDING);
});

// ——— الإرسال بالحالة الحية ———

test("د٨-٨ (سليم): الإرسال بالحالة الحية يبقي بصمة الفتح: تعديل الرسوم من عضو آخر بعد الفتح يُرفض، وبند لا يمس حقول النموذج يُقبل والمرسل كما هو", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = horse(s);
  const formValues = { ...values(s, { name: "نجمة الشمال" }), formRevision: horseFormRevision(opened) };
  const feeChanged = edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10");
  const withExpense = applyCommand(s, admin, { action: "expense.save", requestId: "p8_vet_live", data: expense() }, at("2026-12-10"));
  const send = (live: State) => tryRun(() => applyCommand(live, employee, { action: "horse.save", id: H, requestId: rid("live"),
    data: horseFormPayload(live, opened, formValues, "2026-12-10", "employee") }, at("2026-12-10")));
  const a = send(feeChanged), b = send(withExpense);
  const same = JSON.stringify(horseFormPayload(withExpense, opened, formValues, "2026-12-10", "employee")) ===
    JSON.stringify(horseFormPayload(s, opened, formValues, "2026-12-10", "employee"));
  seen("د٨-٨ [بعد تعديل الرسوم؛ بعد مصروف؛ المرسل نفسه]", [a.error || "قُبل", b.error || "قُبل", same]);
  assert.equal(a.error, HORSE_CHANGED_SINCE_OPENED);
  assert.equal(b.error, undefined);
  assert.equal(horse(b.state!).name, "نجمة الشمال");
  assert.ok(same);
});
