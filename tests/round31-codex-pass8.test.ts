// إسطبلي (الجولة ٣١، مراجعة، الدورة الثامنة): التحقق بالتشغيل من ملاحظات Codex على الإصلاح العاشر (dl/r31h-codex-review.md، الفرق d5b1333..9f76795).
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// Codex لم يشغّل شيئًا؛ كل ملاحظة هنا شُغّلت بأوامر الخادم نفسها (applyCommand). الأرقام في سطور [r31-cx8].
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, HORSE_OWNER_LOCKED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";
import { BOOKING_HORSE_NOT_YOURS } from "../functions/src/service-commands";
import { defaultBillingMonth, billingStartDate, horseFormPayload, liveBillingValues } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx8_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx8] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `cx8_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State): { state?: State; error?: string } => { try { return { state: fn() }; } catch (e) { return { error: (e as Error).message }; } };
const result = (fn: () => State) => tryRun(fn).error || "قُبل";
const claim = (s: State, owner: string, day: string) => s.horses.filter((h) => h.ownerId === owner)
  .reduce((m, h) => m + horseAccount(s, h, day, "2027-02-28").items.reduce((k, x) => k + x.amount, 0), 0);
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `cx8_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
/** خيل فهد بلا بند (إيواء 0 من يناير)، وطلب حجز «ركوب» 150 من فهد في اليوم المعطى، معلّق أو مؤكد. */
const booked = (confirm: boolean, date = "2027-01-02") => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "cx8_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "cx8_svc_ride", horseId: H, date, time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-10T08:00:00Z");
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id, "2026-12-10T08:30:00Z");
  return { s, id };
};

// إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢ / Cx٨-١، حكم المنسق ٢): كان يثبت الحالة المعيبة (فهد 0، سعد 75) وهدفه في د٨-٦. الحكم: «مالك الخيل
// (أو وكيله) يعمل على خيوله الحالية وحدها»، فإلغاء فهد بعد نقل الخيل يُرفض، ولا رسوم على أحد.
test("Cx٨-١ (أُصلح): المالك السابق لا يلغي حجزه بعد نقل الخيل إلى سعد، فلا تقع رسوم على سعد", () => {
  const { s, id } = booked(true);
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const cancel = result(() => run(moved, fahad, "booking.cancel", { expectedFee: 75 }, id, "2027-01-02T09:00:00Z"));
  const owners = [claim(moved, "fahad", "2027-01-02"), claim(moved, "saad", "2027-01-02")];
  seen("Cx٨-١ [إلغاء فهد؛ فهد/سعد]", [cancel, owners]);
  // إسطبلي (الجولة ٣٢، N-09، حكم المدير): الحجز المؤكد انتقل مع الخيل إلى سعد، فلم يعد حجز فهد (كان: BOOKING_HORSE_NOT_YOURS). لا رسوم على أحد.
  assert.equal(cancel, "يمكنك إلغاء حجوزاتك فقط");
  assert.deepEqual(owners, [0, 0]);
});

test("Cx٨-٢ (خارج الجولة، تصميم قائم منذ b4e43d0، يحتاج حكمًا): إلغاء الإدارة (والموظف منها) بلا رسوم، فيُسقط 75 ويرفع قفل المالك؛ ولا ينقل مبلغًا", () => {
  const { s, id } = booked(true, "2026-12-12");
  const late = "2026-12-12T09:00:00Z";
  const self = run(s, fahad, "booking.cancel", { expectedFee: 75 }, id, late);
  const staffFee = result(() => run(s, employee, "booking.cancel", { expectedFee: 75 }, id, late));
  const byStaff = run(s, employee, "booking.cancel", { expectedFee: 0, reason: "طلب المالك" }, id, late);
  const b = byStaff.bookings.find((x) => x.id === id)!;
  const lock = [result(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee)), result(() => edit(byStaff, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-12", employee))];
  const src = readFileSync("functions/src/service-commands.ts", "utf8");
  seen("Cx٨-٢ [فهد يلغي: فهد؛ الموظف برسوم 75؛ الموظف: الحالة، cancelledByStaff، فهد؛ قفل المالك قبل/بعد]",
    [claim(self, "fahad", "2026-12-12"), staffFee, b.status, b.cancelledByStaff, claim(byStaff, "fahad", "2026-12-12"), lock]);
  assert.equal(claim(self, "fahad", "2026-12-12"), 75);
  assert.equal(staffFee, "تغيّرت رسوم الإلغاء؛ راجع التفاصيل قبل التأكيد", "الموظف لا يستطيع تسجيل إلغاء برسوم");
  assert.deepEqual([b.status, b.cancelledByStaff, claim(byStaff, "fahad", "2026-12-12")], ["cancelled", true, 0]);
  assert.deepEqual(lock, [HORSE_OWNER_LOCKED_STAFF, "قُبل"], "القفل يزول بعد الإلغاء، ولا مبلغ ينتقل (فهد 0، سعد 0)");
  assert.ok(src.includes("// A cancellation by the stable never carries a fee"), "التصميم مكتوب في الكود منذ النقل الأول");
});

test("Cx٨-٣ (مرفوض بحكم الإصلاح التاسع، علم B): طلب بتاريخ 30 نوفمبر يصل الخادم في 1 ديسمبر = نوفمبر مختار باليد؛ لا يعرف الخادم الفرق", () => {
  // فترة نوفمبر مفتوحة في 30 نوفمبر، والنموذج يُرسل قبل منتصف الليل على الشهر التلقائي.
  const base = applyCommand(add(stable(), { name: "قديم", boardingFee: 0, status: "private", entryDate: "2026-11-01", dueDate: "" }, "2026-11-01", admin, "cx8_seed"),
    admin, { action: "finance.rollover", requestId: "cx8_roll", data: {} }, at("2026-11-30"));
  const month = defaultBillingMonth(base, "2026-11-30", "2026-11-30");
  const auto = { ...horseData({ entryDate: "2026-11-30" }), billingMonth: month, dueDate: billingStartDate("2026-11-30", month), openingAmount: "" };
  const payload = horseFormPayload(base, undefined, liveBillingValues(base, auto, "2026-11-30"), "2026-11-30", "admin");
  const manual = horseFormPayload(base, undefined, { ...auto, billingManual: true }, "2026-11-30", "admin");
  const save = (data: Row) => applyCommand(base, admin, { action: "horse.save", requestId: rid("mid"), data }, "2026-11-30T21:00:01Z"); // 1 ديسمبر بتوقيت الرياض
  const [a, m] = [save(payload as Row), save(manual as Row)];
  const prior = (st: State) => ((horse(st, st.horses[st.horses.length - 1].id).priorBoarding || []) as Row[]).reduce((k, e) => k + Number(e.boarding || 0), 0);
  seen("Cx٨-٣ [الشهر عند الإرسال، المرسل تلقائيًا، المثبت تلقائيًا، المثبت باليد، المرسلان متطابقان في dueDate]",
    [month, payload.dueDate, prior(a), prior(m), payload.dueDate === manual.dueDate]);
  // الواقعة صحيحة: 600 عن نوفمبر. لكن الطلب نفسه هو طلب «نوفمبر باليد» المسموح (ق-1)، وحكم الإصلاح التاسع (علم B) عدّ هذا الطلب المجمّد مشروعًا
  // على الخادم، والنافذة زمن وصول الطلب (ثوانٍ عند منتصف الليل).
  assert.equal(payload.dueDate, "2026-11-30");
  assert.equal(prior(a), prior(m));
});

test("Cx٨-٤ (مؤكد، صنف ١، خارج الجولة، فاشل عمدًا): طلب حجز يُؤكَّد بعد خروج الخيل، ثم رسوم عدم حضور 75 على فهد", () => {
  const { s, id } = booked(false, "2026-12-12");
  const out = applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));
  const createAfter = result(() => run(out, fahad, "booking.create", { serviceId: "cx8_svc_ride", horseId: H, date: "2026-12-13", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-11T09:00:00Z"));
  const confirm = tryRun(() => run(out, employee, "booking.review", { decision: "confirm" }, id, "2026-12-11T09:00:00Z"));
  const noShow = confirm.state && tryRun(() => run(confirm.state!, employee, "booking.attendance", { attended: false }, id, "2026-12-12T15:05:00Z"));
  const fee = noShow?.state ? claim(noShow.state, "fahad", "2026-12-12") : 0;
  seen("Cx٨-٤ [الحالة، إنشاء بعد الخروج، التأكيد بعد الخروج، عدم الحضور، فهد]", [horse(out).status, createAfter, confirm.error || "قُبل", noShow?.error || "قُبل", fee]);
  assert.equal(horse(out).status, "archived");
  assert.notEqual(createAfter, "قُبل", "الإنشاء لخيل خارج الإسطبل مرفوض");
  assert.ok(confirm.error, "التأكيد يعيد شرط الإنشاء: لا يُؤكَّد حجز لخيل خارج الإسطبل (كان: يُقبل، وعدم الحضور 75 على فهد)");
});

test("Cx٨-٥ (مرفوض، حقيقة: معرّف خدمة يبدأ بـcharge_ لا ينشأ من التطبيق): الخلط في المنطق حقيقي، والمعرّف المعتاد لا يُرفض", () => {
  const scenario = (serviceId: string) => {
    let s = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01");
    s = applyCommand(s, admin, { action: "service.save", requestId: serviceId, data: { kind: "horse", name: "مشي", price: 200, billing: "monthly", unit: "session" } }, at("2026-12-01"));
    s = applyCommand(s, admin, { action: "horse.services.save", id: H, requestId: rid("svcs"), data: { services: [{ serviceId, price: 200 }] } }, at("2026-12-01"));
    s = applyCommand(s, admin, { action: "expense.save", requestId: rid("vet"), data: { name: "بيطري", cost: 120, frequency: "once", allocationScope: "selected",
      horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2027-01-05" } }, at("2026-12-02"));
    return result(() => applyCommand(s, employee, { action: "horse.checkout", id: H, requestId: rid("out"), data: { exitDate: "2026-12-09", exitReason: "customer_request" } }, at("2026-12-10")));
  };
  const crafted = scenario("charge_walk"), usual = scenario("a1b2c3d4-0000-4000-8000-000000000001");
  const svc = readFileSync("src/service.ts", "utf8"), sample = readFileSync("functions/src/sample-journal.ts", "utf8");
  seen("Cx٨-٥ [معرّف charge_walk، معرّف UUID]", [crafted, usual]);
  assert.ok(crafted.includes("200.00"), crafted);
  assert.equal(usual, "قُبل");
  // التطبيق يرسل requestId من crypto.randomUUID()، والبيانات التجريبية «svc-…»؛ فلا معرّف خدمة يبدأ بـcharge_ إلا بطلب مصنوع من مالك الإسطبل نفسه.
  assert.ok(svc.includes("c.requestId || pendingCommands.get(retryKey) || crypto.randomUUID()"));
  assert.ok(sample.includes(`run("service.save","svc-"+key`));
});

test("Cx٨-٦ (مرفوض، غير واقعي، كـCx٧-٨): booking.review يقرأ الخيل؛ وحد 4,000 وثيقة قائم أصلًا في إنشاء الحجز نفسه وفي كل أمر يقرأ الخيل", () => {
  const readers = Object.entries(needs).filter(([, c]) => c.includes("horses")).map(([a]) => a);
  const index = readFileSync("functions/src/index.ts", "utf8");
  seen("Cx٨-٦ [أوامر تقرأ الخيل]", readers.length);
  assert.ok(needs["booking.review"].includes("horses"));
  assert.ok(needs["booking.create"].includes("horses"), "حجز الزائر نفسه يقرأ الخيل عند إنشائه، فإسطبل بـ4,001 خيل يتوقف قبل أن يوجد طلب يُراجع");
  assert.ok(index.includes("snapshot.size <= 4000"));
  assert.ok(readers.length > 20);
});
