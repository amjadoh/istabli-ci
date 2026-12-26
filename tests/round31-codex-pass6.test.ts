// إسطبلي (الجولة ٣١، المراجعة المستقلة): التحقق بالاختبار من ملاحظات Codex على الإصلاحين السادس والسابع (dl/r31f-codex-review.md، 39cb191..5388f40).
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// الفاشل عمدًا = ملاحظة مؤكدة أو خارج الجولة مؤثرة (هدف للمنفّذ)، والناجح = مرفوضة. Cx٦-٨ ثابت من قراءة الكود (مكوّن واجهة) فلا اختبار له.
// القسم في dl/r31-review.md: «تحقق ملاحظات Codex، الدورة السادسة». الأرقام في سطور [r31-cx6].
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, HORSE_OWNER_LOCKED_STAFF, REQUEST_ID_IN_USE, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { applyBeforeC39 } from "./round32-s-legacy-owner-booking";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { financialSummary } from "../functions/src/finance";
import { billingPreview, billingStartDate, closedMonthsCharge, defaultBillingMonth, horseFormCheck, horseFormPayload, liveBillingValues } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const visitor: Actor = { uid: "visitor_one", role: "visitor", displayName: "سارة" };
const visitor2: Actor = { uid: "visitor_two", role: "visitor", displayName: "خالد" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx6_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx6] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `cx6_${p}_${++seq}`;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("edit"), data: { ...h, ...data } }, at(day));
};
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
/** كل ما يطالب به كشف مالك حتى نهاية شهر (حلّ موعده أو لم يحل). */
const ownerClaim = (s: State, ownerId: string, day: string, horizon = day.slice(0, 7) + "-31") => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => n + horseAccount(s, h, day, horizon).items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;

test("Cx٦-١ (مؤكد، فاشل عمدًا): الموظف ينقل إيواء ديسمبر 600 من فهد إلى سعد بثلاثة تعديلات: البداية إلى مارس، ثم المالك، ثم البداية إلى ديسمبر", () => {
  const s = add(stable(), {}, "2026-12-01");
  const steps: string[] = [];
  let t: State | undefined = s;
  for (const [label, data] of [["البداية مارس", { dueDate: "2027-03-01" }], ["المالك سعد", { ownerId: "saad", ownerTransfer: "move" }], ["البداية ديسمبر", { dueDate: "2026-12-01" }]] as const) {
    const r = tryRun(() => edit(t!, data, "2026-12-10", employee));
    steps.push(`${label}: ${r.error || "قُبل"}`);
    if (!r.state) { t = undefined; break; }
    t = r.state;
  }
  seen("Cx٦-١ [الخطوات، فهد/سعد قبل، فهد/سعد بعد]", [steps, [ownerClaim(s, "fahad", "2026-12-10"), ownerClaim(s, "saad", "2026-12-10")],
    t && [ownerClaim(t, "fahad", "2026-12-10"), ownerClaim(t, "saad", "2026-12-10")]]);
  assert.ok(!t || ownerClaim(t, "saad", "2026-12-10") === 0, "الموظف لا يصل بتعديلات متتابعة إلى نقل مطالبة من مالك إلى آخر");
});

// ——— حجز مالك الخيل ———
let n = 0;
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا بعد الآن؛ طلباته في هذه الاختبارات حجوزات سابقة تُبنى كما كان يحفظها
// الخادم (applyBeforeC39 في round32-s-legacy-owner-booking.ts). بقية الأوامر كما هي.
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z", requestId = `cx6_b_${++n}`) =>
  applyBeforeC39(s, a, { action, requestId, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0),
      a.role === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };

// إسطبلي (الجولة ٣١، الإصلاح التاسع، حكم المدير على البند ٥): «سُحب البند ٥: كشف الخيل كله يتبع الخيل إلى مالكه الحالي، فتحميل مالك سابق
// رسوم حجز واحد يناقض التصميم». كان الاختبار يطلب ألا تقع رسوم حجز فهد على سعد؛ صار «حسب التصميم»: بعد تغيير المالك بيد مالك الإسطبل
// يقع الحضور على المالك الحالي (سعد 150، فهد 0)، ومجموع مالك الإسطبل يساوي مجموع ما يراه الملاك. وتغيير الموظف للمالك نفسه يُرفض الآن
// (حجز مؤكد برسوم يقفل المالك للموظف، الإصلاح التاسع ج).
test("Cx٦-٢ (حسب التصميم بعد حكم المدير): حجز فهد المؤكد 150، ثم يغيّر مالك الإسطبل المالك: الحضور على سعد، ومجموع الإسطبل = مجموع الملاك؛ والموظف يُرفض", () => {
  let s = add(stable(), { boardingFee: 0, dueDate: "2027-01-01" }, "2026-12-01");
  s = run(s, admin, "service.save", ride, undefined, "2026-12-01T09:00:00Z", "svc_ride");
  s = run(s, fahad, "booking.create", { serviceId: "svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const b = s.bookings[s.bookings.length - 1];
  s = run(s, admin, "booking.review", { decision: "confirm" }, b.id);
  const byEmployee = tryRun(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", employee));
  const moved = tryRun(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-10", admin));
  const attended = moved.state && tryRun(() => run(moved.state!, admin, "booking.attendance", { attended: true }, b.id, "2027-01-02T14:05:00Z"));
  const st = attended?.state;
  assert.ok(st, attended?.error || moved.error);
  const owners = [ownerClaim(st, "fahad", "2027-01-02"), ownerClaim(st, "saad", "2027-01-02")];
  const summary = financialSummary(st, "2027-01", "2027-01-02");
  seen("Cx٦-٢ [الموظف، مالك الإسطبل، الحضور، فهد/سعد في يناير، إيراد الإسطبل لشهر يناير]", [byEmployee.error || "قُبل", moved.error || "قُبل",
    attended?.error || "قُبل", owners, summary.revenue]);
  assert.equal(byEmployee.error, HORSE_OWNER_LOCKED_STAFF, "الموظف لا يغيّر مالك خيل عليه حجز مؤكد برسوم");
  assert.deepEqual(owners, [0, 150], "كشف الخيل يتبع مالكه الحالي");
  assert.equal(summary.revenue, owners[0] + owners[1], "ما يراه مالك الإسطبل = مجموع ما يراه الملاك");
  assert.equal(summary.services, 150);
});

// إسطبلي (الجولة ٣١، المراجعة المستقلة، الدورة السابعة، العلم B): أُعيدت كتابة Cx٦-٣ لتمر بمسار النموذج. الصيغة الأولى كانت ترسل إلى الخادم
// مباشرة dueDate المجمّد (2026-11-30)، وهذا الطلب لا يختلف عن نوفمبر يختاره مالك الإسطبل بيده، وهو مسموح بالحكم ق-1؛ فلم تكن تختبر العيب
// (تجميد الشهر التلقائي في النموذج) بل تمنع اختيارًا مشروعًا. صار الاختبار يبني قيم نموذج «إضافة خيل» كما يبنيها App.tsx عند الفتح في
// 30 نوفمبر (billingMonth وdueDate من defaultBillingMonth، بلا billingManual)، ثم يحفظ في 1 ديسمبر بما يرسله النموذج فعلًا
// (horseFormPayload، وفيه liveBillingValues)، ويعاين بما يعاين به BillingStartQuestion (الشهر من liveBillingValues). المعنى نفسه: الشهر
// التلقائي لا يُثبت نوفمبر (عند مالك الإسطبل وعند الموظف)، والمعاينة = الحفظ؛ والشهر المختار باليد (choose: billingManual) يبقى ويُثبت 600.
test("Cx٦-٣ (مسار النموذج): نموذج فُتح في 30 نوفمبر وحُفظ في 1 ديسمبر بالبداية التلقائية: لا شيء عن نوفمبر، والمعاينة = الحفظ؛ ونوفمبر المختار باليد يبقى", () => {
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "cx6_old");
  const opened = defaultBillingMonth(s, "2026-11-30", "2026-11-30");
  // قيم «إضافة خيل» كما يبنيها App.tsx عند الفتح (today() = 30 نوفمبر).
  const formValues = (state: State) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-11-30",
    billingMonth: defaultBillingMonth(state, "2026-11-30", "2026-11-30"),
    dueDate: billingStartDate("2026-11-30", defaultBillingMonth(state, "2026-11-30", "2026-11-30")),
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", openingAmount: "", feeding: [] as unknown[] });
  // ما يعاينه BillingStartQuestion في 1 ديسمبر (الشهر من liveBillingValues، ثم closedMonthsCharge بالتاريخ المبني منه).
  const shownAt = (state: State, values: Record<string, any>, today: string) => {
    const month = liveBillingValues(state, values, today).billingMonth;
    return closedMonthsCharge(state, { ...values, dueDate: billingStartDate(values.entryDate, month) }, today);
  };
  const saveAt = (state: State, actor: Actor, values: Record<string, any>, role: string) =>
    applyCommand(s, actor, { action: "horse.save", requestId: H, data: horseFormPayload(state, undefined, values, "2026-12-01", role) }, at("2026-12-01"));
  const priorOf = (st: State) => ((horse(st).priorBoarding || []) as Row[]).reduce((m, e) => m + Number(e.boarding || 0), 0);
  const novItem = (st: State) => horseAccount(st, horse(st), "2026-12-01").items.filter((x) => String(x.cycleKey || "").startsWith("2026-11")).length;
  const auto = formValues(s);
  const savedAdmin = saveAt(s, admin, auto, "admin");
  const empState = visibleState(s, employee);
  const savedEmployee = saveAt(empState, employee, formValues(empState), "employee");
  // نوفمبر باليد في 30 نوفمبر: choose("current", "2026-11") يضع billingManual.
  const manual = { ...auto, billingChoice: "current", billingMonth: "2026-11", billingManual: true, dueDate: billingStartDate("2026-11-30", "2026-11") };
  const savedManual = saveAt(s, admin, manual, "admin");
  const rows = {
    opened,
    admin: [horse(savedAdmin).dueDate, priorOf(savedAdmin), novItem(savedAdmin), shownAt(s, auto, "2026-12-01")?.amount ?? 0],
    employee: [horse(savedEmployee).dueDate, priorOf(savedEmployee), novItem(savedEmployee), shownAt(empState, formValues(empState), "2026-12-01")?.amount ?? 0],
    manual: [horse(savedManual).dueDate, priorOf(savedManual), shownAt(s, manual, "2026-12-01")?.amount ?? 0],
  };
  seen("Cx٦-٣ [الافتراضي عند الفتح؛ مالك الإسطبل والموظف: البداية المحفوظة، المثبت عن نوفمبر، بنود نوفمبر، المعاينة؛ نوفمبر باليد]", rows);
  assert.equal(opened, "2026-11", "الافتراضي عند الفتح في 30 نوفمبر هو نوفمبر");
  assert.deepEqual(rows.admin, ["2026-12-01", 0, 0, 0], "الشهر التلقائي يتبع اليوم: لا شيء عن نوفمبر، والمعاينة صفر = الحفظ");
  assert.deepEqual(rows.employee, ["2026-12-01", 0, 0, 0], "وعند الموظف كذلك");
  assert.deepEqual(rows.manual, ["2026-11-30", 600, 600], "نوفمبر المختار باليد يبقى (ق-1)، والمعاينة 600 = الحفظ 600");
});

test("Cx٦-٤ (مؤكد، فاشل عمدًا): تغيير الأساس من «بعدد أيام الإقامة» إلى «شهر كامل» من يناير: المعاينة 310 لديسمبر، والكشف 160", () => {
  const s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day" }, "2026-12-16");
  const lines = billingPreview(s, { ...horse(s), billingPolicy: "full_month", feeFromMonth: "2027-01" }, "2026-12-20")!.lines.join(" ");
  const saved = edit(s, { billingPolicy: "full_month", feeFromMonth: "2027-01" }, "2026-12-20");
  const dec = horseAccount(saved, horse(saved), "2026-12-20").items.find((x) => x.kind === "boarding")!.amount;
  seen("Cx٦-٤ [المعاينة، إيواء ديسمبر]", [lines, dec]);
  assert.equal(dec, 160);
  assert.ok(lines.includes("160"), "المعاينة تذكر مبلغ ديسمبر في الكشف");
});

test("Cx٦-٥ (مؤكد منخفض، فاشل عمدًا): زائر يعرف بحارس المعرّف هل لزائر آخر حساب في الإسطبل", () => {
  let s = run(stable(), admin, "service.save", ride, undefined, "2026-12-01T09:00:00Z", "svc_ride");
  s = run(s, visitor2, "booking.create", { serviceId: "svc_ride", date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const account = s.visitorAccounts.map((x) => x.id);
  const probe = (requestId: string) => tryRun(() => run(s, visitor, "booking.create", { serviceId: "svc_ride", date: "2026-12-12", time: "18:00",
    acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-10T09:00:00Z", requestId)).error || "قُبل";
  const [exists, missing] = [probe(account[0]), probe("nobody_here")];
  seen("Cx٦-٥ [حسابات الزوار، معرّف حساب قائم، معرّف غير موجود]", [account, exists, missing]);
  assert.equal(exists, missing, "الرد لا يختلف بوجود وثيقة لا يراها العضو");
});

test("Cx٦-٦ (مؤكد منخفض، فاشل عمدًا): إلغاء دفعة صحيحة يُرفض لأن معرّف العملية يساوي معرّف فترة مالية (2026-12)", () => {
  let s = add(stable(), { paymentTiming: "start" }, "2026-12-01");
  s = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "cx6_pay", data: { paymentType: "monthly", periods: ["2026-12"], amount: 600,
    paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  const voided = tryRun(() => applyCommand(s, admin, { action: "income.void", id: "cx6_pay", requestId: "2026-12",
    data: { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-03")));
  const other = tryRun(() => applyCommand(s, admin, { action: "income.void", id: "cx6_pay", requestId: "cx6_void",
    data: { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-03")));
  seen("Cx٦-٦ [فترات، الإلغاء بمعرّف 2026-12، بمعرّف آخر]", [s.financialPeriods.map((p) => p.id), voided.error || "قُبل", other.error || "قُبل"]);
  assert.notEqual(voided.error, REQUEST_ID_IN_USE, "أمر لا ينشئ وثيقة لا يمر بحارس الإنشاء");
});

test("Cx٦-٧ (مؤكد، واجهة؛ ينجح لأنه يثبت الحالة المعيبة، والعيب في شرط العرض stale وحده): الموظف يرفع الدخول إلى 1 ديسمبر: الفحص يرفض (160 ← 310)، والمعاينة تعرض 310 (تُعرض لأن الحجب على رفض البصمة وحده)", () => {
  const s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 310, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-16");
  const values = { ...horse(s), entryDate: "2026-12-01", dueDate: "2026-12-01" };
  const check = horseFormCheck(s, values, "2026-12-20", "employee");
  const lines = billingPreview(s, values, "2026-12-20")!.lines.join(" ");
  seen("Cx٦-٧ [الفحص، المعاينة]", [check.problem, lines]);
  assert.ok(check.problem, "الفحص يرفض");
  assert.ok(lines.includes("310"));
});
