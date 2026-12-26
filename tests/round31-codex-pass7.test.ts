// إسطبلي (الجولة ٣١، المراجعة المستقلة): التحقق بالاختبار من ملاحظات Codex على الإصلاحين الثامن والتاسع (dl/r31g-codex-review.md، 5388f40..b09d514).
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// الفاشل عمدًا = ملاحظة مؤكدة (هدف للمنفّذ)، والناجح = مرفوضة أو تثبت السلوك الصحيح. Cx٧-٢ مكرر د٧-ع١ وCx٧-٦ مكرر د٧-ع٢ (round31-review-pass7)،
// ولكلٍّ هنا الوجه الجديد الذي ذكره Codex. القسم «تحقق ملاحظات Codex، الدورة السابعة» في dl/r31-review.md، والأرقام في سطور [r31-cx7].
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, HORSE_OWNER_LOCKED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { BOOKING_OWNER_CHANGED } from "../functions/src/service-commands";
import { financialSummary } from "../functions/src/finance";
import { privateConversionProblem } from "../functions/src/prior-boarding";
import { billingPreview, billingStartDate, closedMonthsCharge, defaultBillingMonth, horseFormPayload, liveBillingValues } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx7_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx7] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `cx7_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
const result = (fn: () => State) => tryRun(fn).error || "قُبل";
const ownerClaim = (s: State, ownerId: string, day: string, horizon = "2027-01-31") => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => n + horseAccount(s, h, day, horizon).items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
const expense = (data: Record<string, unknown> = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H],
  expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...data });
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyBeforeC39(s, a, { action, requestId: `cx7_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const booked = (confirm: boolean) => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "service.save", requestId: "cx7_svc_ride", data: ride }, at("2026-12-01"));
  s = run(s, fahad, "booking.create", { serviceId: "cx7_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  if (confirm) s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  return { s, id };
};

test("Cx٧-١ (مؤكد، صنف ١، فاشل عمدًا): مقارنة المجموع تقبل رفع ديسمبر 160 ← 310 مقابل خفض يناير وفبراير 310 ← 235", () => {
  const base = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-16");
  // مصروف على الإسطبل يذكر الخيل (لا يدخل كشف المالك) يمد الأفق إلى فبراير.
  const s = applyCommand(base, admin, { action: "expense.save", requestId: "cx7_stable_jan", data: expense({ chargedTo: "stable", incurredAt: "2027-01-05", cost: 90 }) }, at("2026-12-17"));
  const change = { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 235, feeFromMonth: "2027-01" };
  const r = tryRun(() => edit(s, change, "2026-12-20", employee));
  const dec = (st: State) => horseAccount(st, horse(st), "2026-12-20", "2027-02-28").items.filter((x) => x.kind === "boarding").map((x) => [String(x.cycleKey).slice(0, 7), x.amount, x.dueDate]);
  const noExpense = result(() => edit(base, change, "2026-12-20", employee));
  seen("Cx٧-١ [قبل؛ الموظف؛ بعد؛ بلا المصروف]", [dec(s), r.error || "قُبل", r.state && dec(r.state), noExpense]);
  assert.ok(noExpense !== "قُبل", "بلا المصروف تُرفض (الأفق ديسمبر وحده)");
  assert.ok(r.error, "الموظف لا يرفع مبلغ ديسمبر الذي حلّ موعده (160 ← 310) بخفض أشهر لاحقة بالمقدار نفسه");
});

// إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١ / Cx٧-٢، حكم المنسق ٥): كان يثبت الحالة المعيبة (فهد 0، سعد 150)، وأن booking.review لا يقرأ الخيل.
// صار: الطلب المعلّق برسوم يقفل المالك للموظف، والتأكيد يقرأ الخيل ويرفض طلب مالك سابق («كشف الخيل يتبع الخيل إلى مالكه الحالي»، ولا يُحمَّل
// مالك رسوم حجز لم يطلبه).
test("Cx٧-٢ (أُصلح): حجز فهد المعلّق: الموظف لا يغيّر المالك؛ وبعد تغيير مالك الإسطبل لا يؤكد الطلب أحد، والتأكيد يقرأ الخيل", () => {
  const { s, id } = booked(false);
  const moved = result(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee));
  const byAdmin = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10");
  const confirms = [result(() => run(byAdmin, employee, "booking.review", { decision: "confirm" }, id)), result(() => run(byAdmin, admin, "booking.review", { decision: "confirm" }, id))];
  const needs = readFileSync("functions/src/operate-needs.ts", "utf8");
  seen("Cx٧-٢ [الموظف يغيّر المالك؛ التأكيد بعد تغيير مالك الإسطبل: الموظف، مالك الإسطبل؛ فهد/سعد]", [moved, confirms, [ownerClaim(byAdmin, "fahad", "2027-01-02"), ownerClaim(byAdmin, "saad", "2027-01-02")]]);
  assert.equal(moved, HORSE_OWNER_LOCKED_STAFF);
  // إسطبلي (T-091، متابعة النقل ٢١ ديسمبر): الطلب المعلّق للمالك السابق يُلغى عند النقل نفسه ويُبلَّغ به، فتأكيده بعده «تمت مراجعة الحجز سابقًا».
  assert.deepEqual(confirms, ["تمت مراجعة الحجز سابقًا", "تمت مراجعة الحجز سابقًا"]);
  assert.equal(byAdmin.bookings.find((b) => b.id === id)!.status, "cancelled");
  assert.ok(needs.includes(`"booking.review": ["bookings", "bookingSlots", "horses"]`), "التأكيد يقرأ الخيل");
});

test("Cx٧-٣ (مؤكد، صنف ١، فاشل عمدًا): مالك الإسطبل يحوّل إلى «ملك الإسطبل» خيلًا عليه مصروف على المالك بتاريخ 5 يناير: المطالبة 300 ← 0", () => {
  let s = add(stable(), { dueDate: "2027-01-01" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "cx7_vet_jan", data: expense({ incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  const problem = privateConversionProblem(s, horse(s), "2026-12-10");
  const r = tryRun(() => edit(s, { status: "private" }, "2026-12-10"));
  const claim = (st: State) => ownerClaim(st, "fahad", "2027-01-31");
  const jan = r.state ? financialSummary(r.state, "2027-01", "2027-01-31") : undefined;
  // إسطبلي (الجولة ٣١، الإصلاح العاشر): تحويل النوع وحده (`as unknown as Row`) كي ينجح tsc؛ القيمة المطبوعة والتأكيدات كما هي.
  seen("Cx٧-٣ [السبب، التحويل، فهد قبل/بعد، ملخص يناير بعد]", [problem || "لا سبب", r.error || "قُبل", claim(s), r.state && claim(r.state), jan && { revenue: jan.revenue, expected: (jan as unknown as Row).expected }]);
  assert.equal(claim(s), 900, "إيواء يناير 600 والبيطري 300");
  assert.ok(horseAccount(s, horse(s), "2026-12-10", "2027-01-31").items.some((x) => x.kind === "expense" && x.amount === 300));
  assert.ok(r.error, "لا يُحوَّل خيل عليه بند مسجّل بتاريخ لاحق (م٣: أي بند موجب)");
});

test("Cx٧-٤ (مؤكد، صنف ١، فاشل عمدًا): الموظف يحوّل إلى «ملك الإسطبل» خيلًا عليه حجز مؤكد 150، فيتعذر تسجيل الحضور وتبقى الرسوم 0", () => {
  const { s, id } = booked(true);
  const r = tryRun(() => edit(s, { status: "private" }, "2026-12-10", employee));
  const attend = r.state && tryRun(() => run(r.state!, employee, "booking.attendance", { attended: true }, id, "2027-01-02T14:05:00Z"));
  const noShow = r.state && tryRun(() => run(r.state!, employee, "booking.attendance", { attended: false }, id, "2027-01-02T14:05:00Z"));
  seen("Cx٧-٤ [التحويل، الحضور، عدم الحضور، فهد]", [r.error || "قُبل", attend?.error || "قُبل", noShow?.error || "قُبل", r.state && ownerClaim(r.state, "fahad", "2027-01-02")]);
  assert.ok(r.error, "حجز مؤكد برسوم يمنع تحويل الموظف للخيل إلى «ملك الإسطبل» كما يمنع تغيير المالك");
});

test("Cx٧-٥ (مؤكد، صنف ١ نادر، فاشل عمدًا): النموذج فُتح قبل أول فترة في الإسطبل، وسُجّلت عملية في نوفمبر، وحُفظ في 1 ديسمبر: المعاينة 0 والحفظ 600", () => {
  // إسطبل جديد بلا فترات عند فتح النموذج في 30 نوفمبر (submit في App.tsx يحمل s من لحظة الفتح).
  const opened = add(stable(), { name: "قديم", boardingFee: 0, status: "private", entryDate: "2026-11-01", dueDate: "" }, "2026-11-01", admin, "cx7_seed");
  const atOpen = { ...opened, financialPeriods: [] } as State;
  const values = { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-11-30", billingMonth: defaultBillingMonth(atOpen, "2026-11-30", "2026-11-30"),
    dueDate: billingStartDate("2026-11-30", defaultBillingMonth(atOpen, "2026-11-30", "2026-11-30")), boardingFee: 600, billingPolicy: "full_month",
    paymentTiming: "end", openingAmount: "", feeding: [] };
  // عضو آخر يسجل أول عملية مالية في 30 نوفمبر (تفتح فترة نوفمبر).
  const live = applyCommand(atOpen, admin, { action: "finance.rollover", requestId: "cx7_roll", data: {} }, at("2026-11-30"));
  const month = liveBillingValues(live, values, "2026-12-01").billingMonth;
  const shown = closedMonthsCharge(live, { ...values, dueDate: billingStartDate("2026-11-30", month) }, "2026-12-01");
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٥): الإرسال صار من الحالة الحية (liveState.current في App.tsx)، فالطلب يُبنى منها كما يبنيه النموذج
  // (الحكم م١٥: المعاينة = الحفظ). كان: من حالة الفتح (atOpen)، يثبت العيب. والمرسل من حالة الفتح يبقى ظاهرًا في السطر للمقارنة.
  const stalePayload = horseFormPayload(atOpen, undefined, values, "2026-12-01", "admin");
  const payload = horseFormPayload(live, undefined, values, "2026-12-01", "admin");
  const saved = applyCommand(live, admin, { action: "horse.save", requestId: H, data: payload }, at("2026-12-01"));
  const prior = ((horse(saved).priorBoarding || []) as Row[]).reduce((m, e) => m + Number(e.boarding || 0), 0);
  const src = readFileSync("src/App.tsx", "utf8");
  seen("Cx٧-٥ [فترات عند الفتح، بعد العملية، شهر المعاينة، المعاينة، المرسل، المثبت]", [atOpen.financialPeriods.map((p) => p.id),
    live.financialPeriods.map((p) => [p.id, p.closed]), month, shown?.amount ?? 0, payload.dueDate, prior, stalePayload.dueDate]);
  assert.ok(src.includes(`submit: (d, { requestId }) => execute({ action: "horse.save", id: h?.id, requestId, data: { ...horseFormPayload(withNewOwner(liveState.current, newOwnerId, d), h, d, today(), horseRole)`), "الإرسال بالحالة الحية");
  assert.ok(src.includes("liveState.current = s;"), "الحالة الحية تُحدَّث مع كل عرض");
  assert.equal(prior, shown?.amount ?? 0, "الحفظ = المعاينة: لا شهر سابق لم يختره المستخدم");
});

test("Cx٧-٦ (مكرر د٧-ع٢، صنف ٢، فاشل عمدًا): مصروف على الإسطبل يذكر الخيل بتاريخ 5 يناير يمد الأفق فيرفض رسوم 700 من يناير", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "cx7_stable_jan", data: expense({ chargedTo: "stable", incurredAt: "2027-01-05" }) }, at("2026-12-02"));
  const inStatement = horseAccount(s, horse(s), "2026-12-10", "2027-02-28").items.some((x) => x.kind === "expense");
  const r = result(() => edit(s, { boardingFee: 700, feeFromMonth: "2027-01" }, "2026-12-10", employee));
  seen("Cx٧-٦ [المصروف في كشف المالك، الموظف]", [inStatement, r]);
  assert.equal(inStatement, false, "المصروف على الإسطبل لا يدخل كشف المالك");
  assert.equal(r, "قُبل");
});

// إسطبلي (الجولة ٣١، مراجعة، الدورة الثامنة): عيب مؤكد من الصنف ٢، مؤجل إلى الجولة ٣٢ (البند N-03 في dl/r32-items-draft.md) بقاعدة الإيقاف
// عند قائد الجولة (الصنف ٢ لا يوقف الجولة). عُلّم `todo` فلا يُفشل الحزمة؛ التأكيدات كما هي بلا تخفيف، ويُزال `todo` عند إصلاحه.
// إسطبلي (الجولة ٣٢، N-03): أُصلح في billingPreview (البند الأول من الكشف ثم الرسم الشهري)، فرُفع عنه todo.
test("Cx٧-٧ (مؤكد، صنف ٢، فاشل عمدًا): خيل يبدأ 16 يناير «بعدد أيام الإقامة» 310: المعاينة «من يناير: 310»، وبند يناير في الكشف 160", () => {
  const values = horseData({ entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 310, billingPolicy: "per_day" });
  const lines = billingPreview(stable(), values, "2026-12-10")!.lines.join(" ");
  const saved = add(stable(), { entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 310, billingPolicy: "per_day" }, "2026-12-10");
  const jan = horseAccount(saved, horse(saved), "2026-12-10", "2027-01-31").items.filter((x) => x.kind === "boarding").map((x) => x.amount);
  seen("Cx٧-٧ [المعاينة، يناير في الكشف]", [lines, jan]);
  assert.deepEqual(jan, [160]);
  assert.ok(lines.includes("160"), "المعاينة تذكر مبلغ بند يناير في الكشف");
});

test("Cx٧-٨ (مرفوض: غير واقعي، والحد القائم نفسه في كل قراءة): 4,001 حجز مؤكد على خيل واحد", () => {
  const index = readFileSync("functions/src/index.ts", "utf8");
  // الحجز المؤكد يخرج من «مؤكد» بالحضور أو عدمه أو الإلغاء، والحجز في نافذة BOOKING_WINDOW_DAYS، والمواعيد لخيل واحد لا تتداخل.
  const services = readFileSync("functions/src/service-commands.ts", "utf8");
  // إسطبلي (الجولة ٣٣، مراجعة ٦): الاستعلام المكتوب بـ"confirmed" نصًّا كان للإخراج؛ صار الإخراج (كحفظ الخيل) استعلامًا لكل حالة
  // (EXIT_CANCELS_BOOKING) بالحد نفسه 4001 ورفض ما فوق 4000.
  seen("Cx٧-٨ [الاستعلام]", index.includes(`.where("status", "==", status).limit(4001)`));
  assert.ok(index.includes(`.where("status", "==", status).limit(4001)`));
  assert.ok(index.includes(`ensure(snaps.every((snap) => snap.size <= 4000)`));
  assert.ok(services.includes("للخيل حجز آخر يتداخل مع هذا الموعد"), "لا حجزان متداخلان للخيل نفسه");
});
