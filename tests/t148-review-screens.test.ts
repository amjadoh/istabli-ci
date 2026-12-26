// إسطبلي (D-148، أحكام مراجعة الدفعة): ما تعرضه النماذج والملفات: السؤال من الحالة الحية، والتاريخ الأصلي في كل ورقة، والتجهيز لا يعيد سعرًا لم يُلمس، وشرائح الخيل، وأيام الخيل.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { matchesHorseFilter } from "../src/horse-filters";
import * as filters from "../src/horse-filters";
import { book } from "./independent-ledger/files";

const TODAY = "2026-12-24", H = "najma_horse";
mock.timers.setTime(Date.parse(TODAY + "T09:00:00.000Z"));
const { HorseServicesPanel } = await import("../src/services-ui");
const { StableSetupForm } = await import("../src/stable-setup");
const { HorseDaysField, daysEnough } = await import("../src/service-times");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: Record<string, any> = {}, id?: string, day = TODAY, requestId = "screens_" + ++seq) =>
  applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId, data } as any, day + "T09:00:00.000Z");
const horse = (extra: object = {}) => ({ name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-10-05", dueDate: "2026-10-05", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [], ...extra });
const owners = [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any;
function base(): State {
  let s: State = { ...emptyState(), owners, settings: [{ id: "main", accountingStartDate: "2026-10-01", inventoryPurchasesFromExpenses: true }] as any };
  s = run(s, "horse.save", horse(), undefined, "2026-10-05", H);
  s = run(s, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 100 }, undefined, "2026-10-06", "hoof_service");
  return run(run(s, "finance.rollover", {}, undefined, "2026-11-01"), "finance.rollover", {}, undefined, "2026-12-01");
}
test("7: نُقل الخيل ونموذج الخدمة مفتوح: الرفض يبقي المكتوب، والسؤال يظهر ببيانات اللحظة", async () => {
  let s = base(), arrived = false; const props: any = { state: s, horse: s.horses[0], actor: admin };
  props.act = async (action: string, id: string | undefined, data: any) => { try { s = run(s, action, data, id); return true; } catch { return false; } finally { arrived = true; } };
  const page = screen(HorseServicesPanel, props); await page.press("تسجيل خدمة حسب عدد المرات"); await page.fill(/^التاريخ/, "2026-11-10"); await page.fill(/^الكمية/, "3");
  s = run(s, "horse.save", horse({ ownerId: "saad", ownerTransfer: "keep" }), H, "2026-12-10"); // من جلسة ثانية
  await page.press("تسجيل"); assert.equal(arrived, true); assert.equal(s.horses[0].serviceCharges, undefined, "لم يُسجَّل على سعد");
  Object.assign(props, { state: s, horse: s.horses[0] }); await page.settle();
  assert.match(page.text(), /كان المالك فهد، والمالك الحالي سعد/); assert.equal(page.field(/^الكمية/).value, "3");
  // إسطبلي (T-157): لا يُحفظ بعد النقل إلا بتأكيد اسم من يُسجَّل عليه: بتاريخه فهد.
  assert.equal(page.button("احفظ على فهد").disabled, true); await page.press("تأكيد التسجيل على فهد"); await page.press("احفظ على فهد"); assert.deepEqual([s.horses[0]!.serviceCharges![0].amount, s.horses[0]!.serviceCharges![0].billedOwner], [300, "previous"]);
});
test("7: نماذج المصروف تقرأ الملاك من الحالة الحية لا من لحظة فتح النموذج", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /previousOwnersOf\(liveState\.current, v\)/); assert.match(app, /ownerOnDate\(liveState\.current, liveHorse\(h\), day\)/); assert.doesNotMatch(app, /ownerOnDate\(s, h, day\)/);
});
const setup = (s: State) => { let refused = ""; const calls: any[] = [], props: any = { state: s, onDone: () => calls.push("done"), act: async (action: string, id: string | undefined, data: any) => { try { assert.notEqual(action, refused, "رفض"); s = run(s, action, data, id); calls.push([action, data]); return true; } catch (e) { calls.push((e as Error).message); return false; } } };
  return { calls, refuse: (action: string) => { refused = action; }, now: () => s, change: (next: State) => { s = next; props.state = next; }, page: screen(StableSetupForm, props) }; };
const boardingOf = (s: State) => { const x = s.services.find((y) => y.id === "boarding")!; return [x.price, x.breedingPrice ?? null, x.description]; };
const ready = (price: number, breedingPrice?: number) => run(run({ ...emptyState() } as State, "service.save", { kind: "horse", price, breedingPrice, description: "يشمل التغذية" }, "boarding"), "stable.setup", { boardingDueTiming: "start", boardingBasis: "full_month", accountingStartMonth: "2026-10" });
test("12: نموذج تجهيز مفتوح غُيّر فيه الموعد وحده لا يعيد أسعارًا ولا أساسًا غُيّرت من جلسة أخرى", async () => {
  const x = setup(ready(1200, 1400));
  x.change(run(run(x.now(), "service.save", { kind: "horse", price: 1600, breedingPrice: 1900, description: "يشمل التغذية" }, "boarding"), "stable.setup", { boardingDueTiming: "start", boardingBasis: "per_day", accountingStartMonth: "2026-09" }));
  await x.page.settle(); await x.page.check(/^آخر كل شهر/); await x.page.press("حفظ التجهيز");
  assert.deepEqual(boardingOf(x.now()), [1600, 1900, "يشمل التغذية"]); const saved = x.now().settings[0]; assert.deepEqual([saved.boardingDueTiming, saved.boardingBasis, saved.accountingStartDate], ["end", "per_day", "2026-09-01"]);
  assert.equal(x.calls.at(-1), "done");
});
test("12: رفض التجهيز لا يحفظ السعر وحده: معاملة واحدة", async () => {
  const x = setup(ready(1200)); x.refuse("stable.setup"); await x.page.fill("سعر الإيواء بالشهر", "1500"); await x.page.press("حفظ التجهيز");
  assert.deepEqual(boardingOf(x.now()), [1200, null, "يشمل التغذية"]); assert.equal(x.calls.includes("done"), false);
  assert.throws(() => run(x.now(), "stable.setup", { accountingStartMonth: "2027-05", boardingPrices: { price: 1500 } }), /شهر قادم/);
});
test("16: صفر الإيواء سعر مكتوب: يُحفظ في إسطبل بلا سعر، ويظهر 0 عند فتح النموذج، والفارغ يبقى فارغًا", async () => {
  const x = setup({ ...emptyState(), owners } as State); await x.page.check(/^أول كل شهر/); await x.page.check(/^الشهر كاملًا/); await x.page.fill("سعر الإيواء بالشهر", "0"); await x.page.press("حفظ التجهيز");
  assert.equal(x.now().services.find((y) => y.id === "boarding")?.price, 0);
  assert.equal(screen(StableSetupForm, { state: x.now(), act: async () => true, onDone: () => {} }).field("سعر الإيواء بالشهر").value, "0"); assert.equal(screen(StableSetupForm, { state: emptyState(), act: async () => true, onDone: () => {} }).field("سعر الإيواء بالشهر").value, "");
});
test("13: ملف ديسمبر يكتب التاريخ الأصلي في كل ورقة فيها البند", async () => {
  let s = run(base(), "service.record", { serviceId: "hoof_service", horseId: H, date: "2026-11-10", quantity: 2, expectedUnitPrice: 100, countedMonth: "2026-12" });
  const vet = { name: "بيطري", cost: 400, frequency: "once", expenseKind: "operating", expenseCategory: "other", allocationScope: "selected", horseIds: [H], incurredAt: "2026-11-12", countedMonth: "2026-12" };
  s = run(run(s, "expense.save", { ...vet, chargedTo: "stable", paidBy: "stable" }), "expense.save", { ...vet, name: "تطعيم", chargedTo: "owner", incurredAt: "2026-11-15" });
  const { accountRevision } = await import("../functions/src/accounts");
  // إيواء ثلاثة أشهر 3,000 + حدوة 200 + تطعيم 400 = 3,600.
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 3600, paidAt: TODAY, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, H);
  const sheets = await book(s, "2026-12"), cells = (sheet: string) => (sheets[sheet] || []).slice(1).flat().map(String);
  assert.ok(cells("سداد المصروفات").includes("بيطري (تاريخه الأصلي 12/11/2026)"), cells("سداد المصروفات").join("|"));
  const paid = Object.entries(sheets).find(([name]) => name.startsWith("توزيع الدفعات"))![1].slice(1);
  assert.deepEqual(paid.filter((r) => String(r[5]).includes("الأصلي")).map((r) => [r[5], r[6]]).sort(), [["تطعيم (تاريخه الأصلي 15/11/2026)", 400], ["حدوة (مرتان) (تاريخه الأصلي 10/11/2026)", 200]]);
  // لا بند منسي بلا تاريخه في أي ورقة.
  for (const [name, rows] of Object.entries(sheets)) for (const cell of rows.slice(1).flat().map(String)) if (/^(بيطري|تطعيم|حدوة)/.test(cell)) assert.match(cell, /تاريخه الأصلي/, name);
});
test("17: خيل كان ملك الإسطبل في نوفمبر وصار إيواءً وعليه متأخر: يظهر في «عليه مبلغ» و«متأخر» وأنت تعرض نوفمبر", () => {
  // نوفمبر ملك الإسطبل، ومن 1 ديسمبر إيواء 1,000 أول الشهر: متأخر 1,000 يوم 24.
  let s: State = { ...emptyState(), owners } as State;
  s = run(s, "horse.save", { name: "نجمة", status: "private", entryDate: "2026-11-02", feeding: [] }, undefined, "2026-11-02", H);
  s = run(s, "finance.rollover", {}, undefined, "2026-12-01"); s = run(s, "horse.save", horse({ entryDate: "2026-11-02", dueDate: "2026-12-01" }), H, "2026-12-01");
  const f = (filters as any).horseListFigures(s, s, s.horses[0], "2026-11", TODAY);
  assert.deepEqual([f.privateHorse, f.stableOwned, f.outstanding, f.late], [true, false, 0, 1000]);
  assert.deepEqual(["debt", "late", "settled", "loss"].map((x) => matchesHorseFilter(f, x, true)), [true, true, false, false]);
  // والعكس: صار ملك الإسطبل، فلا يُعد «تم السداد».
  const own = { ...f, privateHorse: false, stableOwned: true, late: 0 }; assert.deepEqual(["debt", "late", "settled"].map((x) => matchesHorseFilter(own, x, true)), [false, false, false]);
  assert.match(readFileSync("src/App.tsx", "utf8"), /horseListFigures\(s, ms, h, month, today\(\)\)/);
});
test("18: يوم من جدول سابق في تنبيه وحده يُحذف منه، ولا يُعدّ من الأيام الكافية", async () => {
  const schedule: any = { mode: "confirm", days: [0, 2], time: "08:00" }, props: any = { schedule, times: 5, value: [0, 1], onChange: (v: number[]) => { props.value = v; } };
  const page = screen(HorseDaysField, props);
  assert.deepEqual(page.buttons(), ["الأحد", "الثلاثاء", "حذف يوم الاثنين"]); assert.match(page.text(), /يوم الاثنين من جدول سابق/); assert.match(page.text(), /لا تكفي/, "الأحد وحده أربع مرات");
  await page.press("حذف يوم الاثنين"); assert.deepEqual(props.value, [0]); await page.press("الثلاثاء"); assert.deepEqual(props.value, [0, 2]); assert.doesNotMatch(page.text(), /لا تكفي|جدول سابق/);
  assert.doesNotMatch(screen(HorseDaysField, { ...props, value: [1], check: false } as any).text(), /اختر يومًا/, "خدمة لم تُلمس لا يُطلب إكمالها");
  assert.deepEqual([(daysEnough as any)([1], 1, [0, 2]), (daysEnough as any)([0, 1], 4, [0, 2])], [false, true]);
});
