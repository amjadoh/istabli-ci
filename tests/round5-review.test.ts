// إسطبلي (مراجعة دفعة الجولة الخامسة والصلاحيات، 22 ديسمبر 2026): أمثلة العيوب التي وجدتها المراجعتان، بأرقام محسوبة باليد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { migrateOwnerPeriods } from "../functions/src/owner-transfer";
import { noShowFeeWaiveProblem, FEE_WAIVE_PAID } from "../functions/src/service-commands";
import { financialSummary } from "../functions/src/finance";
import { visitorBalance } from "../functions/src/services";
import { statementRows } from "../src/statement-export";
import { horseSheet } from "../src/export-horses";
import { permissionServer, png, SID } from "./permission-server";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const H = "wisam_horse", d = (n: number) => "2026-12-" + String(n).padStart(2, "0");
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id: string | null = H, a = admin, requestId = "r5v_" + String(++seq).padStart(5, "0")) =>
  applyCommand(s, a, { action, ...(id ? { id } : {}), requestId, data }, day + "T09:00:00Z");
/** إيواء 3,100 وتمشية 620 بالأيام، مقدّم أول الشهر، ديسمبر 31 يومًا: 100 و20 في اليوم. */
function stable({ policy = "per_day", fee = 3100, walk = true, timing = "start" } = {}): State {
  let s: State = { ...emptyState(), owners: [{ id: "a", displayName: "فهد" }, { id: "b", displayName: "سعد" }, { id: "c", displayName: "ناصر" }] as any };
  s = run(s, "horse.save", { name: "وسام", ownerId: "a", status: "boarding", entryDate: d(1), dueDate: d(1), boardingFee: fee, billingPolicy: policy, paymentTiming: timing, feeding: [] }, d(1), null, admin, H);
  s = run(s, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 }, d(1), null, admin, "walk01");
  s = run(s, "service.save", { kind: "horse", name: "حذوة", billing: "per_use", unit: "time", price: 100 }, d(1), null, admin, "shoe01");
  return walk ? start(s, 1) : s;
}
const start = (s: State, day: number, price = 620) => run(s, "horse.services.save", { services: [{ serviceId: "walk01", price, startDate: d(day) }] }, d(day));
const stop = (s: State, day: number) => run(s, "horse.services.save", { services: [] }, d(day));
const move = (s: State, ownerId: string, day: number, ownerTransfer = "keep") => { const h = s.horses[0]; return run(s, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate,
  boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer }, d(day)); };
const pay = (s: State, amount: number, day: number, extra: any = {}) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: d(day), method: "cash", expectedRevision: accountRevision(s, s.horses[0]), ...extra }, d(day));
const correct = (s: State, amount: number, day: number, extra: any = {}) => { const r = s.income.at(-1)!; return run(s, "income.correct", { paymentType: "partial", periods: [], amount, paidAt: r.paidAt, method: "bank",
  reason: "طريقة الدفع", expectedRevision: accountRevision(s, s.horses[0]), ...extra }, d(day), r.id); };
const services = (s: State, day: number, owner?: string) => horseAccount(s, s.horses[0], d(day), undefined, owner).items.filter((x) => x.kind === "service").map((x) => [x.amount, x.dueDate, x.remaining]);
const twice = () => start(stop(stable({ fee: 0 }), 22), 25); // 420 موعدها 1/12 و140 موعدها 25/12

test("معرّف الجزء الثاني لا يصادم معرّف خدمة أخرى: 420 + 140 + خدمة «walk01~2» بـ100 = 660", () => {
  const s = twice();
  s.horses[0].services.push({ serviceId: "walk01~2", name: "سباحة", billing: "monthly", unit: "", history: [{ month: "2026-12", price: 100, startDate: d(1), startSetOn: d(1), served: [] }] } as unknown as Row);
  const items = horseAccount(s, s.horses[0], d(25)).items.filter((x) => x.kind === "service");
  assert.deepEqual(items.map((x) => x.amount).sort((x, y) => x - y), [100, 140, 420]);
  assert.equal(new Set(items.map((x) => x.id)).size, 3);
});
test("تصحيح طريقة الدفع وحدها يُبقي الـ140 على الفترة الثانية؛ وتغيير المبلغ يعيد التوزيع على الأقدم", () => {
  const s = twice(), second = horseAccount(s, s.horses[0], d(25)).items.find((x) => x.dueDate === d(25))!;
  const paid = pay(s, 140, 25, { itemIds: [second.id] });
  assert.deepEqual(services(paid, 25).map((x) => x[2]), [420, 0]);
  const same = correct(paid, 140, 26);
  assert.deepEqual([services(same, 26).map((x) => x[2]), same.income.at(-1)!.method, same.income.at(-1)!.allocations.length], [[420, 0], "bank", 1]);
  assert.deepEqual(services(correct(paid, 100, 26), 26).map((x) => x[2]), [320, 140]);
  // اندمج الجزآن (صار الموعد آخر الشهر): الدفعة تبقى على بندها، 560 - 140.
  const merged = structuredClone(paid); merged.horses[0].paymentTiming = "end";
  assert.deepEqual(services(correct(merged, 140, 26), 26), [[560, d(31), 420]]);
});
test("تصحيح يغيّر الشهر المقصود يُنفَّذ ولو بقي المبلغ", () => {
  // نوفمبر وديسمبر 3,100: دفعة 500 «سداد المتأخر» على ديسمبر تُصحَّح إلى نوفمبر.
  let s: State = { ...emptyState(), owners: [{ id: "a", displayName: "فهد" }] as any };
  s = run(s, "horse.save", { name: "وسام", ownerId: "a", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3100, billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, "2026-11-01", null, admin, H);
  s = pay(s, 500, 10, { paymentType: "arrears", periods: ["2026-12"] });
  const left = (x: State) => horseAccount(x, x.horses[0], d(10)).items.map((i) => i.remaining);
  assert.deepEqual(left(s), [3100, 2600]);
  assert.deepEqual(left(correct(s, 500, 10, { paymentType: "arrears", periods: ["2026-12"] })), [3100, 2600]);
  assert.deepEqual(left(correct(s, 500, 10, { paymentType: "arrears", periods: ["2026-11"] })), [2600, 3100]);
});
test("مقدّمة المالك السابق لا تُحسب سدادًا على بند الحالي: الموظف يلغي خدمة سعد التي سجّلها اليوم", () => {
  // فهد دفع 3,200 ثم نقل 22/12: عليه 2,100 وله مقدّمة 1,100. خدمة لسعد 100 غير مسددة.
  let s = move(pay(stable({ walk: false }), 3200, 20), "b", 22);
  s = run(s, "service.record", { horseId: H, serviceId: "shoe01", quantity: 1, date: d(23), expectedUnitPrice: 100 }, d(23), null, staff, "charge_01");
  assert.deepEqual([horseAccount(s, s.horses[0], d(23), "2027-01-31").items.find((x) => x.id === "service_charge_charge_01")!.paid, horseAccount(s, s.horses[0], d(23), undefined, "a").credit], [0, 1100]);
  assert.equal(run(s, "service.record.cancel", { chargeId: "charge_01", reason: "خطأ" }, d(23), H, staff).horses[0].serviceCharges[0].cancelled, true);
  // وما سدده سعد فعلًا يبقى مقفلًا على الموظف.
  const paid = pay(s, 1100, 23);
  assert.throws(() => run(paid, "service.record.cancel", { chargeId: "charge_01", reason: "خطأ" }, d(23), H, staff), /على هذا البند دفعة مسجّلة/);
});
test("رسوم عدم حضور بقيت على المالك السابق وسددها لا تُلغى (كان يُقرأ كشف الحالي وحده)", () => {
  let s = stable({ walk: false, fee: 0 });
  s.horses[0].serviceCharges = [{ id: "booking_no_show_bk1", source: "booking", bookingId: "bk1", serviceId: "ride", name: "رسوم عدم حضور: ركوب", quantity: 1, amount: 50, date: d(10), createdAt: d(10) + "T09:00:00Z" }] as any;
  s.bookings = [{ id: "bk1", who: "owner", horseId: H, ownerId: "a", ownerName: "فهد", status: "no_show", fee: 50, charged: 50, price: 100, date: d(10), time: "10:00" }] as any;
  s = move(s, "b", 12);
  assert.equal(noShowFeeWaiveProblem(s, s.bookings[0], d(12)), "", "غير مسددة: تُلغى");
  const paid = pay(s, 50, 12, { payerId: "a" });
  assert.equal(noShowFeeWaiveProblem(paid, paid.bookings[0], d(12)), FEE_WAIVE_PAID);
  assert.throws(() => run(paid, "booking.fee.waive", { reason: "اعتذر" }, d(12), "bk1", staff), new RegExp(FEE_WAIVE_PAID.slice(0, 20)));
});
test("كشف سعد المصدَّر لا يذكر إيصال فهد؛ وإيصال قديم بلا مالك يبقى", () => {
  let s = move(pay(stable({ walk: false }), 2100, 20), "b", 22);
  const receipts = (x: State) => statementRows(x, "b", d(23)).filter((r) => String(r[1]).includes("r5v_") || String(r[1]).includes("old_1")).map((r) => r[3]);
  assert.deepEqual(receipts(s), []);
  s = pay(s, 300, 23);
  assert.deepEqual(receipts(s), [300]);
  s.income.push({ id: "old_1", horseId: H, amount: 10, status: "collected", collectedAt: d(2) } as unknown as Row);
  assert.deepEqual(receipts(s).sort(), [10, 300]);
});
test("D-129: «الشهر كاملًا» رجعت بسعر أعلى: 620 بموعدها 1/12، والزيادة 310 موعدها يوم الرجوع 22/12", () => {
  assert.deepEqual(services(start(stop(stable({ fee: 0, policy: "full_month" }), 10), 22, 930), 22).map((x) => x.slice(0, 2)), [[620, d(1)], [310, d(22)]]);
});
test("أ ← ب 6/12 ← ج 18/12 ← ب 25/12 والخدمة وقفت 10 ورجعت 15: على ب 80 موعدها 6، و60 موعدها 15، و140 موعدها 25", () => {
  let s = move(stable({ fee: 0 }), "b", 6);
  s = move(start(stop(s, 10), 15), "c", 18);
  s = move(s, "b", 25);
  // أ 1–5 = 100، ب 6–9 = 80 و15–17 = 60، ج 18–24 = 140، ب 25–31 = 140. المجموع 520 = 26 يومًا.
  assert.deepEqual(services(s, 25).map((x) => x.slice(0, 2)), [[80, d(6)], [60, d(15)], [140, d(25)]]);
  assert.deepEqual([services(s, 25, "a"), services(s, 25, "c")].map((x) => x.map((y) => y[0])), [[100], [140]]);
  const mine = visibleState(s, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "b" });
  assert.deepEqual(services(mine, 25), services(s, 25), "ومالك الخيل يرى المواعيد نفسها");
  assert.equal(horseAccount(s, s.horses[0], d(25), undefined, ALL_OWNERS).items.reduce((n, x) => n + x.amount, 0), 520);
  const again = structuredClone(s); migrateOwnerPeriods(again); assert.deepEqual(again, s, "لا كتابة زائدة");
});
test("تعديل بداية الاحتساب بعد النقل لا ينقل دين السابق إلى الحالي: على فهد 100 يوم 1/12 وعلى سعد 3,000", () => {
  const s = move(stable({ walk: false, policy: "per_day" }), "b", 2), h = s.horses[0], amounts = (x: State, owner?: string) => horseAccount(x, x.horses[0], d(3), undefined, owner).items.map((i) => i.amount);
  assert.deepEqual([amounts(s, "a"), amounts(s)], [[100], [3000]]);
  const later = run(s, "horse.save", { ...h, dueDate: d(4) }, d(3), H, staff);
  assert.equal(later.horses[0].dueDate, d(4));
  assert.deepEqual([amounts(later, "a"), amounts(later)], [[100], [3000]]);
  const mine = visibleState(later, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "b" });
  assert.deepEqual(amounts(mine), [3000]);
});
test("جلسة قديمة بلا وقت مسددة بعد منتصف الليل لا تأخذ دفعتها رسوم سُجّلت 01:30 بالرياض في اليوم نفسه", () => {
  const b = visitorBalance({ charges: [{ id: "session_1", kind: "session", amount: 100, date: d(22) }, { id: "no_show_2", kind: "no_show", amount: 50, date: d(22), createdAt: "2026-12-21T22:30:00.000Z" }],
    payments: [{ id: "p", amount: 100 }] } as any);
  assert.deepEqual([b.lines.map((x) => [x.id, x.remaining]), b.blocked], [[["session_1", 0], ["no_show_2", 50]], true]);
});
test("ورقة الخيل لشهر مقفل حُفظ قبل حصص الملاك: المتبقي على السابق سطر باسمه، والمجموع كما في التقرير", () => {
  // نقل 10/12: على فهد 9 أيام = 900، وعلى سعد 22 يومًا = 2,200. أُقفل ديسمبر بتقرير قديم بلا previousOwners.
  const s = move(stable({ walk: false }), "b", 10), basis = structuredClone({ horses: s.horses, income: s.income, expenses: s.expenses, mealTypes: s.mealTypes, expensePayments: s.expensePayments });
  const { previousOwners: _, ...row } = financialSummary(s, "2026-12", d(31)).horses[0] as any, summary = { reportVersion: 2, outstanding: 3100, horses: [{ ...row, outstanding: 3100 }] };
  s.financialPeriods = [{ id: "2026-12", closed: true, basis, summary }] as any;
  const rows = (x: State) => { const [headers, all] = horseSheet(x, "2026-12"), i = headers.findIndex((h) => /المتبقي/.test(h)); return all.map((r) => [r[1], r[i]]); };
  assert.deepEqual(rows(s), [["سعد", 2200], ["فهد", 900]]);
  // نُقل بعد الإقفال إلى ناصر: لقطة ديسمبر نفسها، لا يُحسب أحد مرتين.
  const later = { ...s, horses: s.horses.map((h) => ({ ...h, ownerId: "c", ownerName: "ناصر" })), ownerPeriods: [{ id: H, periods: [...(s.ownerPeriods![0] as any).periods, { ownerId: "b", ownerName: "سعد", from: "2027-01-05", choice: "keep", items: [], bookingIds: [] }] }] } as unknown as State;
  assert.deepEqual(rows(later).map((x) => x[1]), [2200, 900]);
});
test("سداد خدمة «walk01_fast» لا يمنع خصم إيقاف «walk01»", () => {
  const s = stable({ fee: 0, timing: "end" });
  s.horses[0].services.push({ serviceId: "walk01_fast", name: "تمشية سريعة", billing: "monthly", unit: "", history: [{ month: "2026-12", price: 100, startDate: d(1), startSetOn: d(1) }] } as unknown as Row);
  const fast = horseAccount(s, s.horses[0], d(10)).items.find((x) => x.serviceId === "walk01_fast")!, paid = pay(s, 100, 10, { itemIds: [fast.id] });
  const pause = (x: State, serviceId: string) => run(x, "horse.service.pause", { serviceId, from: d(12), to: d(16), reason: "علاج", feeRule: "deduct" }, d(10));
  assert.equal(pause(paid, "walk01").horses[0].services[0].pauses.length, 1);
  assert.throws(() => pause(paid, "walk01_fast"), /توجد دفعة مسجلة/);
});

const seed = () => Object.assign(emptyState(), { settings: [{ id: "main", stableName: "إسطبل ألفا", city: "الرياض" }], services: [{ id: "ride", kind: "booking", name: "ركوب", description: "", duration: 60, breakMinutes: 0, visitorPrice: 150, ownerPrice: 0, ownerFree: true,
  days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "none", percent: 0 }, active: true }] }) as State;
test("النشر المباشر: مسودة النائب أو غلافه بين حفظ المالك ونشره لا يُنشر معه", async (t) => {
  const s = await permissionServer(t as any); s.load(seed());
  const page = (who: string, action: string, data = {}) => s.call(who, "stablePage", { action, ...data }), live = () => s.rows.get(`publicStables/${SID}`);
  const mine = await page("primary", "save", { description: "إيواء فقط" });
  await page("deputy", "save", { description: "إيواء وتدريب" });
  await assert.rejects(page("primary", "submit", { expected: mine.options }), /تغيّرت مسودة الصفحة/);
  assert.equal(live(), undefined);
  const again = await page("primary", "save", { description: "إيواء فقط" });
  await s.call("deputy", "stableImage", { kind: "cover", image: png(3) });
  await assert.rejects(page("primary", "submit", { expected: again.options }), /تغيّرت مسودة الصفحة/);
  const last = await page("primary", "save", { description: "إيواء فقط" });
  assert.equal((await page("primary", "submit", { expected: last.options })).published, true);
  assert.equal(live()!.description, "إيواء فقط");
});
test("P-077: خدمة جديدة في الصفحة المنشورة أو اسم جديد يصل مدير المنصة مرة واحدة؛ والسعر بلا إشعار", async (t) => {
  const s = await permissionServer(t as any); s.load(seed());
  await s.call("primary", "stablePage", { action: "save", description: "إيواء" }); await s.call("primary", "stablePage", { action: "submit" });
  const inbox = () => [...s.rows].filter(([p]) => p.startsWith("platformInbox/page_")).map(([, x]) => [x.version, x.change]), live = () => s.rows.get(`publicStables/${SID}`)!;
  const ride = seed().services[0] as any, save = (extra: object, id = "ride") => s.operate("employee", "service.save", { ...ride, id: undefined, ...extra }, id);
  await save({ visitorPrice: 200 });
  assert.deepEqual([live().services[0].visitorPrice, live().version, inbox()], [200, 1, [[1, "new"]]]);
  await save({ visitorPrice: 200, name: "ركوب ليلي" });
  assert.deepEqual([live().services[0].name, live().version, inbox()], ["ركوب ليلي", 2, [[1, "new"], [2, "edit"]]]);
  await save({ name: "جولة" }, "tour01");
  assert.deepEqual([live().services.length, live().version, s.rows.get(`stables/${SID}/page/state`)!.live], [2, 3, { version: 3 }]);
  await save({ name: "جولة", active: false }, "tour01");
  assert.deepEqual([live().services.length, inbox().length], [1, 3], "الإيقاف بلا إشعار");
});
