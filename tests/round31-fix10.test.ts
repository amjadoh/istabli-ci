// إسطبلي (الجولة ٣١، الإصلاح العاشر): أحكام المنسق ١–٥ على الدورة السابعة (round31-review-pass7 وround31-codex-pass7). أوامر الخادم نفسها
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// (applyCommand)، وما يعرضه النموذج ويرسله (src/billing-start، وApp.tsx، وservices-ui). التفاصيل في dl/r31-report.md، قسم «الإصلاح العاشر».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, visibleState, horseHasFeeBooking, horseOwnerLockedForStaff, HORSE_OWNER_LOCKED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";
import { BOOKING_OWNER_CHANGED, bookingConfirmProblem, bookingOwnerChanged } from "../functions/src/service-commands";
import { PRIVATE_FEE_BOOKING, PRIVATE_OUTSTANDING, privateConversionProblem, statementChange, statementSnapshot } from "../functions/src/prior-boarding";
import { describeServerMessage, renderServerMessage, serverMessage } from "../functions/src/server-messages";
import { horseFormCheck, horseFormPayload, horseOwnerLock } from "../src/billing-start";
import { horseFormRevision } from "../functions/src/horse-revision";
import { HORSE_SAVE_BOOKING_STATUSES } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "f10_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-f10] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `f10_${p}_${++seq}`;
const values = (s: State, data: Record<string, unknown>) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return { ...h, ...data };
};
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: values(s, data) }, at(day));
const result = (fn: () => State) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const recorded = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
const expense = (data: Record<string, unknown> = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H],
  expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...data });
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `f10_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
/** خيل فهد بلا أي بند (إيواء 0 من يناير)، وطلب حجز من فهد 150 يوم 2 يناير (معلّق، أو مؤكد). */
const booked = (confirm: boolean, data: Record<string, unknown> = {}) => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01", ...data }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "f10_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "f10_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  return { s, id };
};

// ——— ١: قاعدة الموظف بندًا ببند ———

test("١ (Cx٧-١): رفع ديسمبر 160 ← 310 مع خفض يناير وفبراير يُرفض بفرق البند (150)، في الخادم والنموذج؛ ومالك الإسطبل يحفظه", () => {
  const base = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-16");
  // مصروف على المالك بتاريخ يناير (بند مسجّل) ومصروف على الإسطبل يذكر الخيل: كلاهما لا يُدخل إيواء يناير وفبراير في المقارنة.
  let s = applyCommand(base, admin, { action: "expense.save", requestId: "f10_owner_jan", data: expense({ incurredAt: "2027-01-05" }) }, at("2026-12-17"));
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f10_stable_jan", data: expense({ chargedTo: "stable", incurredAt: "2027-01-06", cost: 90 }) }, at("2026-12-17"));
  const change = { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 235, feeFromMonth: "2027-01" };
  const out = [result(() => edit(s, change, "2026-12-20", employee)), horseFormCheck(s, values(s, change), "2026-12-20", "employee").problem,
    result(() => edit(s, change, "2026-12-20", admin)), result(() => edit(s, change, "2026-12-20", deputy))];
  seen("١ [الموظف، النموذج، مالك الإسطبل، نائبه]", out);
  assert.deepEqual(out, [recorded("150.00"), recorded("150.00"), "قُبل", "قُبل"]);
});

test("١: المقياس بندًا ببند: نقل مبلغ بين بندين لا يعوّض أحدهما الآخر، وبند مسجّل بتاريخ لاحق يدخل، وإيواء شهر لاحق لا يدخل", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f10_vet_feb", data: expense({ incurredAt: "2027-02-03", cost: 120 }) }, at("2026-12-02"));
  const snap = statementSnapshot(s, [horse(s)], "2026-12-10");
  seen("١ [مفاتيح اللقطة]", [...snap.keys()]);
  assert.deepEqual([...snap.keys()].sort(), [`${H}|boarding|2026-12`, `${H}|expense_f10_vet_feb`].sort());
  // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع١): اللقطة صارت تحمل ما حلّ موعده من البند (dueCents)؛ البنود هنا لم يحل موعدها (0).
  const before = new Map([["a", { cents: 16000, dueCents: 0, owner: "fahad" }], ["b", { cents: 31000, dueCents: 0, owner: "fahad" }]]);
  assert.equal(statementChange(before, new Map([["a", { cents: 31000, dueCents: 0, owner: "fahad" }], ["b", { cents: 16000, dueCents: 0, owner: "fahad" }]])), 150, "المجموع ثابت والبندان تغيّرا");
  assert.equal(statementChange(before, new Map([["a", { cents: 16000, dueCents: 0, owner: "saad" }], ["b", { cents: 31000, dueCents: 0, owner: "fahad" }]])), 160, "انتقال بند إلى مالك آخر");
  assert.equal(statementChange(before, new Map([["b", { cents: 31000, dueCents: 0, owner: "fahad" }]])), 160, "اختفاء بند");
  assert.equal(statementChange(before, before), 0);
  // الرسوم من يناير تُقبل مع مصروف فبراير (د٧-٣)، والبداية إلى مارس تُرفض بإيواء ديسمبر 600، وحذف المصروف بتعديل البداية لا يحدث.
  assert.equal(result(() => edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee)), "قُبل");
  assert.equal(result(() => edit(s, { dueDate: "2027-03-01" }, "2026-12-10", employee)), recorded("600.00"));
});

test("١: إخراج الموظف بتاريخ سابق يُرفض بفرق البند، والإخراج بتاريخ اليوم معفى", () => {
  const s = add(stable(), { billingPolicy: "per_day" }, "2026-12-01");
  const out = (exitDate: string, actor = employee) => result(() => applyCommand(s, actor, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitReason: "customer_request", exitDate } }, at("2026-12-20")));
  const results = [out("2026-12-02"), out("2026-12-20"), out("2026-12-02", admin)];
  seen("١ [الإخراج: سابق، اليوم، مالك الإسطبل]", results);
  assert.deepEqual(results, [recorded("580.65"), "قُبل", "قُبل"]);
});

test("١: تعديلات الموظف المشروعة تُقبل على خيل عليه كل أنواع البنود، والمبالغ كما هي", () => {
  let s = applyCommand(stable(), admin, { action: "meal.save", requestId: "f10_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed", minThreshold: 2,
    feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-11-01"));
  s = applyCommand(s, admin, { action: "stock.purchase", id: "f10_feed", requestId: "f10_buy", data: { amount: 10, total: 300, paidAt: "2026-11-01", method: "cash" } }, at("2026-11-01"));
  s = add(s, { entryDate: "2026-11-01", dueDate: "2027-01-01" }, "2026-11-02");
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "f10_open", data: { ...horseData({ entryDate: "2026-11-01", dueDate: "2027-01-01" }), openingAmount: "450" } }, at("2026-11-02"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "f10_svc_shoe", data: { kind: "horse", name: "حدوة", billing: "per_use", unit: "session", price: 80, description: "" } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "service.save", requestId: "f10_svc_ride", data: ride }, at("2026-12-01"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "f10_vet", data: expense() }, at("2026-12-05"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "f10_vet_feb", data: expense({ incurredAt: "2027-02-03", cost: 120 }) }, at("2026-12-05"));
  s = applyCommand(s, employee, { action: "service.record", requestId: "f10_rec", data: { serviceId: "f10_svc_shoe", horseId: H, date: "2026-12-06", quantity: 1, expectedUnitPrice: 80 } }, at("2026-12-06"));
  s = run(s, fahad, "booking.create", { serviceId: "f10_svc_ride", horseId: H, date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const attended = s.bookings[s.bookings.length - 1].id;
  s = run(s, employee, "booking.review", { decision: "confirm" }, attended);
  s = run(s, employee, "booking.attendance", { attended: true }, attended, "2026-12-12T14:05:00Z");
  // وحجز مؤكد وطلب معلّق برسوم لم يحن موعدهما.
  s = run(s, fahad, "booking.create", { serviceId: "f10_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-13T09:00:00Z");
  s = run(s, admin, "booking.review", { decision: "confirm" }, s.bookings[s.bookings.length - 1].id, "2026-12-13T09:00:00Z");
  s = run(s, fahad, "booking.create", { serviceId: "f10_svc_ride", horseId: H, date: "2027-01-03", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-13T09:00:00Z");
  const kinds = [...new Set(horseAccount(s, horse(s), "2026-12-13", "2027-03-31").items.map((x) => x.id.replace(/_.*$/, "")))].sort();
  const before = statementSnapshot(s, [horse(s)], "2026-12-13");
  const edits: Record<string, Record<string, unknown>> = { name: { name: "نجمة الشمال" }, notes: { notes: "فحص" }, registration: { registrationNum: "SA-7" },
    feeding: { feeding: [{ mealTypeId: "f10_feed", quantity: 2, frequency: "daily" }] }, status: { status: "boarding_breeding" }, fee: { boardingFee: 700, feeFromMonth: "2027-02" } };
  const out: Record<string, string> = {};
  for (const [k, data] of Object.entries(edits)) {
    try {
      const after = edit(s, data, "2026-12-13", employee);
      out[k] = statementChange(before, statementSnapshot(after, [horse(after)], "2026-12-13")) === 0 ? "قُبل، المبالغ كما هي" : "قُبل وتغيّر مبلغ";
    } catch (e) { out[k] = (e as Error).message; }
  }
  seen("١ [أنواع البنود؛ النتائج]", [kinds, out]);
  assert.deepEqual(kinds, ["boarding", "expense", "opening", "service"]);
  for (const k of Object.keys(edits)) assert.equal(out[k], "قُبل، المبالغ كما هي", k);
  assert.equal(result(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-13", employee)), HORSE_OWNER_LOCKED_STAFF);
});

// ——— ٢ و٣: التحويل إلى «ملك الإسطبل» ———

test("٢ (Cx٧-٣): مصروف على المالك بتاريخ شهر لاحق يمنع التحويل إلى «ملك الإسطبل» لكل عضو، في الخادم والنموذج", () => {
  let s = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f10_vet_jan", data: expense({ incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  const out = [result(() => edit(s, { status: "private" }, "2026-12-10")), result(() => edit(s, { status: "private" }, "2026-12-10", deputy)),
    result(() => edit(s, { status: "private" }, "2026-12-10", employee)),
    privateConversionProblem(s, horse(s), "2026-12-10"), privateConversionProblem(visibleState(s, employee), horse(s), "2026-12-10")];
  seen("٢ [مالك الإسطبل، نائبه، الموظف، النموذج لمالك الإسطبل، النموذج للموظف]", out);
  assert.deepEqual(out, Array(5).fill(PRIVATE_OUTSTANDING));
  // وبلا مصروف (إيواء يناير لم يظهر في الكشف بعد) يجوز التحويل، ومصروف على الإسطبل يذكر الخيل لا يمنعه.
  let plain = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01");
  plain = applyCommand(plain, admin, { action: "expense.save", requestId: "f10_stable_jan", data: expense({ chargedTo: "stable", incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  assert.equal(result(() => edit(plain, { status: "private" }, "2026-12-10")), "قُبل");
});

test("٣ (Cx٧-٤): حجز مفتوح برسوم (معلّق أو مؤكد) يمنع التحويل إلى «ملك الإسطبل» لكل عضو، في الخادم والنموذج؛ والملغي وبلا رسوم لا يمنعان", () => {
  const out: Record<string, string[]> = {};
  for (const [label, confirm] of [["pending", false], ["confirmed", true]] as const) {
    const { s } = booked(confirm);
    out[label] = [result(() => edit(s, { status: "private" }, "2026-12-10")), result(() => edit(s, { status: "private" }, "2026-12-10", employee)),
      privateConversionProblem(visibleState(s, employee), horse(s), "2026-12-10"), privateConversionProblem(s, horse(s), "2026-12-10")];
  }
  const { s, id } = booked(false);
  const cancelled = run(s, fahad, "booking.cancel", {}, id);
  let free = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  free = applyCommand(free, admin, { action: "service.save", requestId: "f10_svc_free", data: { ...ride, ownerPrice: 0, ownerFree: true } }, at("2026-12-01"));
  free = run(free, admin, "booking.create", { serviceId: "f10_svc_free", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 0 });
  out.cancelled = [result(() => edit(cancelled, { status: "private" }, "2026-12-10", employee))];
  out.free = [result(() => edit(free, { status: "private" }, "2026-12-10", employee))];
  seen("٣ [معلّق، مؤكد، ملغي، بلا رسوم]", out);
  assert.deepEqual(out, { pending: Array(4).fill(PRIVATE_FEE_BOOKING), confirmed: Array(4).fill(PRIVATE_FEE_BOOKING), cancelled: ["قُبل"], free: ["قُبل"] });
  // إسطبلي (الجولة ٣٢، N-04، الصف 3): نص الرسالة المعتمد (يذكر المؤكد والمعلّق كليهما)، والإنجليزي معه.
  assert.equal(renderServerMessage(describeServerMessage(PRIVATE_FEE_BOOKING), "en"),
    "This horse has a booking with fees and no attendance recorded. Before making it Stable-owned, record attendance, cancel the confirmed booking, or decline the pending request.");
  // والنموذج يعرض السبب بالمكوّن نفسه (PrivateConversionNotice يستدعي privateConversionProblem على حالة النموذج).
  assert.ok(readFileSync("src/billing-start.tsx", "utf8").includes("const problem = privateConversionProblem(state, old, today);"));
});

// ——— ٤: الإرسال من الحالة الحية ———

test("٤ (Cx٧-٥): النموذج يرسل من الحالة الحية عند الإرسال ويحمل بصمة الفتح", () => {
  const s = add(stable(), {}, "2026-12-01");
  const opened = { ...values(s, {}), formRevision: horseFormRevision(horse(s)) };
  // تغيّر الخيل بعد الفتح (اسم من عضو آخر): الطلب من الحالة الحية يحمل بصمة الفتح، فيرفضه الخادم بالرسالة المعتادة.
  const live = edit(s, { name: "نجمة الشمال" }, "2026-12-02");
  const payload = horseFormPayload(live, horse(s), { ...opened, notes: "فحص" }, "2026-12-03", "admin");
  assert.equal(payload.expectedRevision, horseFormRevision(horse(s)));
  assert.notEqual(payload.expectedRevision, horseFormRevision(horse(live)));
  assert.match(result(() => applyCommand(live, admin, { action: "horse.save", id: H, requestId: rid("stale"), data: payload }, at("2026-12-03"))), /تغيّرت بيانات هذا الخيل بعد فتح النموذج/);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.ok(app.includes("const liveState = useRef(s);") && app.includes("liveState.current = s;"));
  assert.ok(app.includes(`data: { ...horseFormPayload(withNewOwner(liveState.current, newOwnerId, d), h, d, today(), horseRole)`));
  assert.ok(!/horseFormPayload\((withNewOwner\()?s,/.test(app), "لا إرسال بحالة الفتح");
});

// ——— ٥: تأكيد طلب مالك سابق ———

test("٥ (د٧-ع١ / Cx٧-٢): طلب حجز من مالك سابق لا يُؤكَّد لأي عضو، والتأكيد يقرأ الخيل؛ والطلب من المالك الحالي يُؤكَّد", () => {
  const { s, id } = booked(false);
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const out = [result(() => run(moved, admin, "booking.review", { decision: "confirm" }, id)), result(() => run(moved, deputy, "booking.review", { decision: "confirm" }, id)),
    result(() => run(moved, employee, "booking.review", { decision: "confirm" }, id)), bookingOwnerChanged(moved, moved.bookings.find((b) => b.id === id)!)];
  // إسطبلي (T-091، متابعة النقل ٢١ ديسمبر): الطلب المعلّق للمالك السابق يُلغى عند النقل نفسه ويُبلَّغ به (كان يبقى معلّقًا حتى ترفضه
  // الإدارة)، فلا يبقى ما يُؤكَّد ولا ما يُرفض. والمالك الحالي يطلب ويُؤكَّد طلبه.
  const declined = moved;
  assert.deepEqual([moved.bookings.find((b) => b.id === id)!.status, moved.bookings.find((b) => b.id === id)!.ownerTransferred], ["cancelled", true]);
  const fresh = run(declined, saad, "booking.create", { serviceId: "f10_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const freshId = fresh.bookings[fresh.bookings.length - 1].id;
  const confirmed = run(fresh, employee, "booking.review", { decision: "confirm" }, freshId);
  seen("٥ [مالك الإسطبل، نائبه، الموظف، تغيّر المالك؛ الرفض؛ طلب سعد]", [out, declined.bookings.find((b) => b.id === id)!.status, confirmed.bookings.find((b) => b.id === freshId)!.status]);
  assert.deepEqual(out, ["تمت مراجعة الحجز سابقًا", "تمت مراجعة الحجز سابقًا", "تمت مراجعة الحجز سابقًا", true]);
  assert.equal(confirmed.bookings.find((b) => b.id === freshId)!.status, "confirmed");
  assert.equal(bookingOwnerChanged(s, s.bookings.find((b) => b.id === id)!), false);
  assert.ok(needs["booking.review"].includes("horses"));
  assert.equal(serverMessage("bookingOwnerChanged", "en"),
    "The horse's owner changed after this booking was requested, so it can't be confirmed. Decline the request; the current owner can request a new booking.");
  // الواجهة: لا زر «تأكيد» لطلب مالك سابق، والسبب بنص الخادم.
  const ui = readFileSync("src/services-ui.tsx", "utf8");
  // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، Cx٨-٤): سبب منع التأكيد صار من bookingConfirmProblem (يشمل تغيّر المالك وشروط الخيل)، والنص بـserverText.
  assert.ok(ui.includes("bookingConfirmProblem(state, b)") && ui.includes("{serverText(confirmProblem)}"));
  assert.equal(bookingConfirmProblem(moved, moved.bookings.find((b) => b.id === id)!), BOOKING_OWNER_CHANGED);
});

test("٥: الحجز المؤكد يعيده فهد «معلّقًا» بتغيير موعده: يبقى القفل، ولا يُؤكَّد بعد تغيير مالك الإسطبل للمالك", () => {
  const { s, id } = booked(true);
  const moved = run(s, fahad, "booking.move", { date: "2027-01-03", time: "17:00" }, id);
  const out = [moved.bookings.find((b) => b.id === id)!.status, result(() => edit(moved, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)),
    horseOwnerLock(visibleState(moved, employee), horse(moved), "2026-12-10", "employee"),
    result(() => run(edit(moved, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10"), admin, "booking.review", { decision: "confirm" }, id))];
  seen("٥ [بعد النقل: الحالة، الموظف، النموذج، التأكيد بعد تغيير المالك]", out);
  // إسطبلي (T-091): الطلب المعلّق يُلغى عند النقل، فتأكيده بعده «تمت مراجعة الحجز سابقًا» (كان BOOKING_OWNER_CHANGED).
  assert.deepEqual(out, ["pending", HORSE_OWNER_LOCKED_STAFF, HORSE_OWNER_LOCKED_STAFF, "تمت مراجعة الحجز سابقًا"]);
});

test("٥: قفل المالك للموظف يعدّ الطلب المعلّق برسوم في الخادم والنموذج بدالة واحدة؛ والخادم يقرأ المعلّق والمؤكد", () => {
  const { s } = booked(false);
  assert.deepEqual([horseHasFeeBooking(s, horse(s)), horseOwnerLockedForStaff(s, horse(s), "2026-12-10")], [true, true]);
  const index = readFileSync("functions/src/index.ts", "utf8");
  // إسطبلي (الجولة ٣٢، الإصلاح، R-1/R-2): horse.save يقرأ كل حالة من HORSE_SAVE_BOOKING_STATUSES باستعلام محدود (المعلّق والمؤكد منها)،
  // بدل استعلامين مكتوبين نصًّا؛ والإخراج يبقى على استعلام المؤكد.
  assert.ok(HORSE_SAVE_BOOKING_STATUSES.includes("pending") && HORSE_SAVE_BOOKING_STATUSES.includes("confirmed"));
  assert.ok(index.includes(`for (const status of HORSE_SAVE_BOOKING_STATUSES)`));
  assert.ok(index.includes(`ref.where("horseId", "==", c.id).where("status", "==", status).limit(4001)`));
  // إسطبلي (الجولة ٣٣، مراجعة ٦): والإخراج يقرأ المؤكد والمعلّق كذلك (EXIT_CANCELS_BOOKING) بالاستعلام نفسه لكل حالة؛ كان استعلام المؤكد نصًّا.
  assert.ok(index.includes(`for (const status of EXIT_CANCELS_BOOKING)`));
  // ومالك الإسطبل ونائبه يغيّران المالك والطلب معلّق (حسب التصميم).
  assert.equal(horse(edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", deputy)).ownerId, "saad");
});
