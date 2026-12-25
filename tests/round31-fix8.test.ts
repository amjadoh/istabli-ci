// إسطبلي (الجولة ٣١، الإصلاح الثامن، الملحق ٤–٩): أحكام المنسق على ملاحظات Codex السادسة (round31-codex-pass6). أوامر الخادم نفسها
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// (applyCommand)، وما يرسله النموذج ويعاينه (src/billing-start). التفاصيل في dl/r31-report.md، قسم «الإصلاح الثامن».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, createdCollection, emptyState, horseHasFeeBooking, HORSE_OWNER_LOCKED_STAFF, REQUEST_ID_IN_USE, type Actor, type Row, type State } from "../functions/src/domain";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { billingPreview, billingStartDate, closedMonthsCharge, defaultBillingMonth, horseFormCheck, horseFormPayload, horseOwnerLock, liveBillingValues } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "f8_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-f8] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `f8_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const recorded = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;

test("٤ (Cx٦-١): قاعدة الموظف تقيس كل بنود الكشف: الخطوة الأولى من التعديلات الثلاثة تُرفض بالنص الجديد بالعربية والإنجليزية", () => {
  const s = add(stable(), {}, "2026-12-01");
  const first = tryRun(() => edit(s, { dueDate: "2027-03-01" }, "2026-12-10", employee));
  seen("٤ [البداية إلى مارس]", first.error);
  assert.equal(first.error, recorded("600.00"));
  assert.equal(renderServerMessage(describeServerMessage(first.error), "en"),
    "This change alters an amount recorded in the statement (SAR 600.00). Ask the stable owner or deputy stable owner to make it.");
  // والنموذج يعرض الرسالة نفسها للموظف قبل الحفظ، ومالك الإسطبل يحفظه.
  assert.equal(horseFormCheck(s, { ...horse(s), dueDate: "2027-03-01" }, "2026-12-10", "employee").problem, recorded("600.00"));
  assert.equal(horse(edit(s, { dueDate: "2027-03-01" }, "2026-12-10")).dueDate, "2027-03-01");
});

test("٤: تعديلات الموظف المشروعة تُقبل: الاسم، والملاحظات، والتغذية، ورسوم تسري من شهر لم يظهر في الكشف بعد", () => {
  let s = applyCommand(stable(), admin, { action: "meal.save", requestId: "f8_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed", minThreshold: 2,
    feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "stock.purchase", id: "f8_feed", requestId: "f8_buy", data: { amount: 10, total: 300, paidAt: "2026-12-01", method: "cash" } }, at("2026-12-01"));
  s = add(s, {}, "2026-12-01");
  const results = {
    name: tryRun(() => edit(s, { name: "نجمة الشمال" }, "2026-12-10", employee)).error || "قُبل",
    notes: tryRun(() => edit(s, { notes: "تحتاج متابعة" }, "2026-12-10", employee)).error || "قُبل",
    feeding: tryRun(() => edit(s, { feeding: [{ mealTypeId: "f8_feed", quantity: 2, frequency: "daily" }] }, "2026-12-10", employee)).error || "قُبل",
    fee: tryRun(() => edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee)).error || "قُبل",
  };
  seen("٤ [المشروعة]", results);
  assert.deepEqual(results, { name: "قُبل", notes: "قُبل", feeding: "قُبل", fee: "قُبل" });
  // والرسوم من الشهر الظاهر (ديسمبر) تغيّر بندًا في الكشف: تُرفض.
  assert.equal(tryRun(() => edit(s, { boardingFee: 700, feeFromMonth: "2026-12" }, "2026-12-10", employee)).error, recorded("100.00"));
});

test("٤: إخراج الموظف بتاريخ سابق يغيّر بندًا لم يحل موعده فيُرفض؛ والإخراج بتاريخ اليوم معفى", () => {
  const s = add(stable(), { billingPolicy: "per_day" }, "2026-12-01"); // «آخر كل شهر»: ديسمبر لم يحل
  const out = (exitDate: string, actor = employee) => tryRun(() => applyCommand(s, actor, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitReason: "customer_request", exitDate } }, at("2026-12-20"))).error;
  const results = [out("2026-12-02"), out("2026-12-20"), out("2026-12-02", admin)];
  seen("٤ [سابق، اليوم، مالك الإسطبل]", results);
  assert.deepEqual(results, [recorded("580.65"), "", ""]);
});

// ——— ٥: من يتحمل رسوم الحجز ———
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `f8_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };

// إسطبلي (الجولة ٣١، الإصلاح التاسع، حكم المدير على البند ٥): سُحب البند ٥ (رسوم الحجز تتبع من سُجّل أنه يتحملها، payerId). كشف الخيل كله
// يتبع الخيل إلى مالكه الحالي، فتحميل مالك سابق رسوم حجز واحد يناقض التصميم. حُذف payerId وbookingPayer، وحلّ محل اختبار «٥ (Cx٦-٢)»
// اختبارات القفل: حجز مؤكد برسوم على الخيل يقفل المالك للموظف في الخادم والنموذج، بالسبب نفسه.
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const booked = (kind: "confirmed" | "pending" | "cancelled" | "free" | "attended") => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "f8_svc_ride", data: kind === "free" ? { ...ride, ownerPrice: 0, ownerFree: true } : ride }, at("2026-12-01"));
  const price = kind === "free" ? 0 : 150;
  s = run(s, kind === "free" ? admin : fahad, "booking.create", { serviceId: "f8_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: price });
  const b = s.bookings[s.bookings.length - 1];
  if (kind === "confirmed" || kind === "attended") s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  if (kind === "cancelled") s = run(s, fahad, "booking.cancel", {}, b.id);
  if (kind === "attended") s = run(s, admin, "booking.attendance", { attended: true }, b.id, "2027-01-02T14:05:00Z");
  return { s, b: s.bookings.find((x) => x.id === b.id)! };
};
const ownerChange = (s: State, actor: Actor, day = "2026-12-10") => tryRun(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, day, actor));

test("الإصلاح التاسع (ج): حجز مؤكد برسوم على الخيل يقفل المالك للموظف: الخادم يرفض، والنموذج يعرضه للقراءة بالسبب نفسه؛ ومالك الإسطبل ونائبه يغيّرانه", () => {
  const { s, b } = booked("confirmed");
  assert.equal(b.status, "confirmed");
  assert.equal(b.price, 150);
  assert.equal(b.payerId, undefined, "لا payerId بعد سحب البند ٥");
  // الخيل بلا أي بند في كشفه (الإيواء 0، والحجز لم يُحضر بعد): القفل من الحجز وحده.
  assert.equal(horseAccount(s, horse(s), "2026-12-10").items.length, 0);
  const results = [ownerChange(s, employee).error, horseOwnerLock(s, horse(s), "2026-12-10", "employee")];
  seen("٩ (ج) [الموظف: الخادم، النموذج]", results);
  assert.deepEqual(results, [HORSE_OWNER_LOCKED_STAFF, HORSE_OWNER_LOCKED_STAFF]);
  assert.equal(horseOwnerLock(s, horse(s), "2026-12-10", "admin"), "", "مالك الإسطبل ونائبه يريان الحقل للتعديل");
  assert.equal(horse(ownerChange(s, admin).state!).ownerId, "saad");
  assert.equal(horse(ownerChange(s, deputy).state!).ownerId, "saad");
  // وتعديل الموظف لغير المالك يُقبل.
  assert.equal(horse(edit(s, { name: "نجمة الشمال" }, "2026-12-10", employee)).name, "نجمة الشمال");
});

// إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١، حكم المنسق ٥): الطلب المعلّق برسوم يقفل المالك أيضًا (كان «لا يقفل»): يغيّر الموظف المالك والطلب
// معلّق ثم يؤكده، فتقع رسوم حجز فهد على سعد.
test("الإصلاح التاسع (ج): لا يقفل: الحجز الملغي، والحجز بلا رسوم؛ ويقفل: الطلب المعلّق برسوم (الإصلاح العاشر)، والحجز المحضور ببنده في الكشف", () => {
  const out: Record<string, [string, string]> = {};
  for (const kind of ["pending", "cancelled", "free", "attended"] as const) {
    const { s, b } = booked(kind);
    const day = kind === "attended" ? "2027-01-03" : "2026-12-10";
    out[kind] = [b.status + "/" + b.price, kind === "attended"
      ? `${ownerChange(s, employee, day).error === HORSE_OWNER_LOCKED_STAFF}|${horseOwnerLock(s, horse(s), day, "employee") === HORSE_OWNER_LOCKED_STAFF}`
      : `${ownerChange(s, employee, day).error || "قُبل"}|${horseOwnerLock(s, horse(s), day, "employee") || "للتعديل"}`];
  }
  seen("٩ (ج) [غير المقفول]", out);
  assert.deepEqual(out, {
    pending: ["pending/150", `${HORSE_OWNER_LOCKED_STAFF}|${HORSE_OWNER_LOCKED_STAFF}`],
    cancelled: ["cancelled/150", "قُبل|للتعديل"],
    free: ["confirmed/0", "قُبل|للتعديل"],
    attended: ["attended/150", "true|true"],
  });
});

test("الإصلاح التاسع (أ وج): لا payerId في الكود؛ والخادم يقرأ في حفظ الخيل حجوزاته المؤكدة، والنموذج والخادم بدالة واحدة", () => {
  const commands = readFileSync("functions/src/service-commands.ts", "utf8");
  assert.ok(!commands.includes("payerId") && !commands.includes("bookingPayer"), "بيانات البند ٥ المسحوب حُذفت");
  assert.ok(needs["horse.save"].includes("bookings"));
  const index = readFileSync("functions/src/index.ts", "utf8");
  // إسطبلي (الجولة ٣٣، مراجعة ٦): الاستعلام المكتوب بـ"confirmed" نصًّا كان للإخراج وحده بعد الجولة ٣٢؛ حفظ الخيل يقرأ كل حالة من
  // HORSE_SAVE_BOOKING_STATUSES (منها المؤكد) بلا حد زمني. التأكيد على حفظ الخيل نفسه.
  const save = index.slice(index.indexOf(`c.action === "horse.save") {`), index.indexOf(`c.action === "horse.save") {`) + 1200);
  assert.ok(save.includes(`for (const status of HORSE_SAVE_BOOKING_STATUSES)`) && save.includes(`ref.where("horseId", "==", c.id).where("status", "==", status)`),
    "حفظ الخيل يقرأ حجوزاته المؤكدة أيًّا كان تاريخها");
  assert.ok(readFileSync("functions/src/domain.ts", "utf8").includes("ensure(!horseOwnerLockedForStaff(s, old, today), why(a, \"horsesWithBalance\", HORSE_OWNER_LOCKED_STAFF))"));
  assert.ok(readFileSync("src/billing-start.tsx", "utf8").includes(`role !== "employee" || !horseOwnerLockedForStaff(state, h, today)`));
  // الدالة المشتركة: الحجز المفتوح (معلّق أو مؤكد) برسوم وحده.
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): المعلّق برسوم صار يقفل (كان false).
  const h = { id: "x" } as Row, base = { id: "b1", who: "owner", horseId: "x", price: 150, status: "confirmed" };
  const lockWith = (b: Row) => horseHasFeeBooking({ ...emptyState(), bookings: [b] } as State, h);
  assert.deepEqual([lockWith(base as Row), lockWith({ ...base, status: "pending" } as Row), lockWith({ ...base, status: "cancelled" } as Row),
    lockWith({ ...base, price: 0 } as Row), lockWith({ ...base, horseId: "y" } as Row)], [true, true, false, false, false]);
});

// ——— ٦: الشهر التلقائي يتبع اليوم ———

test("٦ (Cx٦-٣): نموذج فُتح في 30 نوفمبر وحُفظ في 1 ديسمبر بالبداية التلقائية: لا شيء عن نوفمبر ولا سطر أشهر سابقة؛ والمختار باليد يبقى", () => {
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "f8_old");
  const opened = defaultBillingMonth(s, "2026-11-30", "2026-11-30");
  const values = { ...horseData({ entryDate: "2026-11-30", dueDate: billingStartDate("2026-11-30", opened) }), billingMonth: opened, billingManual: false };
  const atSave = liveBillingValues(s, values, "2026-12-01");
  const payload = horseFormPayload(s, undefined, values, "2026-12-01", "admin");
  const saved = applyCommand(s, admin, { action: "horse.save", requestId: H, data: payload }, at("2026-12-01"));
  const prior = ((horse(saved).priorBoarding || []) as Row[]).reduce((m, e) => m + Number(e.boarding || 0), 0);
  const shown = closedMonthsCharge(s, atSave, "2026-12-01");
  seen("٦ [عند الفتح، عند الحفظ، المرسل، سطر الأشهر السابقة، المثبت]", [opened, atSave.billingMonth, payload.dueDate, shown?.months, prior]);
  assert.equal(opened, "2026-11");
  assert.deepEqual([atSave.billingMonth, payload.dueDate, prior], ["2026-12", "2026-12-01", 0]);
  assert.ok(!shown?.months.length, "لا سطر «أشهر سابقة»");
  // المختار باليد يبقى كما اختير.
  const manual = { ...values, billingManual: true };
  assert.equal(horseFormPayload(s, undefined, manual, "2026-12-01", "admin").dueDate, "2026-11-30");
  // والسؤال يعاين بالشهر الحي (المصدر).
  const src = readFileSync(new URL("../src/billing-start.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const auto = liveBillingValues(state, values, today);"));
  assert.ok(src.includes("const { formRevision, ...values } = liveBillingValues(state, d, today);"));
});

test("٧ (Cx٦-٤): تغيير الأساس إلى «شهر كامل» من يناير: المعاينة 160 لديسمبر كما يحفظ الكشف", () => {
  const s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day" }, "2026-12-16");
  const lines = billingPreview(s, { ...horse(s), billingPolicy: "full_month", feeFromMonth: "2027-01" }, "2026-12-20")!.lines.join(" ");
  const saved = edit(s, { billingPolicy: "full_month", feeFromMonth: "2027-01" }, "2026-12-20");
  const dec = horseAccount(saved, horse(saved), "2026-12-20").items.find((x) => x.kind === "boarding")!.amount;
  seen("٧", [lines, dec]);
  assert.equal(dec, 160);
  // إسطبلي (الجولة ٣٢، N-12): «ريال» في المعاينة صارت «ر.س» كبقية المبالغ.
  assert.ok(lines.includes("160.00 ر.س عن 16 يومًا من ديسمبر"), "ديسمبر بمبلغ الكشف (بعدد أيام الإقامة)، ثم رسم يناير");
});

test("٨ (Cx٦-٥ وCx٦-٦): حارس الإنشاء لأوامر الإنشاء وحدها، وفي المجموعة التي يكتب فيها الأمر وحدها", () => {
  assert.equal(createdCollection({ action: "expense.save" }), "expenses");
  assert.equal(createdCollection({ action: "expense.save", id: "x" }), undefined, "الحفظ بمعرّف تعديل");
  assert.equal(createdCollection({ action: "income.void" }), undefined);
  assert.equal(createdCollection({ action: "booking.create" }), "bookings");
  let s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "f8_pay", data: { paymentType: "monthly", periods: ["2026-12"], amount: 600,
    paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  const voided = tryRun(() => applyCommand(s, admin, { action: "income.void", id: "f8_pay", requestId: "2026-12",
    data: { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-03")));
  // مصروف بمعرّف دفعة قائمة (مجموعة أخرى) لا يستبدل شيئًا: يُقبل؛ ومصروف بمعرّف مصروف قائم من عضو آخر: يُرفض.
  const vet = { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-03" };
  const across = tryRun(() => applyCommand(s, employee, { action: "expense.save", requestId: "f8_pay", data: vet }, at("2026-12-03")));
  const once = applyCommand(s, employee, { action: "expense.save", requestId: "f8_vet", data: vet }, at("2026-12-03"));
  const same = tryRun(() => applyCommand(once, admin, { action: "expense.save", requestId: "f8_vet", data: vet }, at("2026-12-03")));
  seen("٨ [إلغاء بمعرّف 2026-12، مصروف بمعرّف دفعة، مصروف بمعرّف مصروف]", [voided.error || "قُبل", across.error || "قُبل", same.error]);
  assert.deepEqual([voided.error, across.error, same.error], ["", "", REQUEST_ID_IN_USE]);
});

test("٩ (Cx٦-٧ وCx٦-٨): مع كل رفض قبل الحفظ لا مبلغ معاينة ولا قيمة محفوظة قديمة؛ والرصيد المعروض من سجل الخيل الحي", () => {
  const s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-16");
  assert.equal(horseFormCheck(s, { ...horse(s), entryDate: "2026-12-01", dueDate: "2026-12-01" }, "2026-12-20", "employee").problem, recorded("150.00"));
  const src = readFileSync(new URL("../src/billing-start.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const blocked = !!check.problem;"));
  assert.ok(src.includes("{!error && !blocked && preview && <div className=\"billing-preview\""), "سطور المعاينة محجوبة مع أي رفض");
  assert.ok(src.includes("{opening && openingReadOnly && !blocked && Number(saved?.amount) > 0"), "سطر الرصيد للموظف محجوب مع الرفض");
  assert.ok(src.includes("{opening && !blocked && Number(saved?.amount) > 0"), "وفي فرع البداية المقفلة");
  assert.ok(src.includes("const saved = (live ? live.openingBalance : values.openingBalance) as Vals | undefined;"), "الرصيد من السجل الحي");
  assert.ok(!src.includes("const stale ="), "لا حجب على رفض البصمة وحده");
});
