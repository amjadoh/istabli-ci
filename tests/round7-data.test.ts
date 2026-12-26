// إسطبلي (الجولة السابعة، الدفعة أ، D-132): الأعطال 73 و76 و77 و81 إلى 85 و87 و90، والأحكام 1 و2 و3 و5. (79 والحكم 4 في round7-transfer.test.ts)
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ExcelJS from "exceljs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { inventoryNeeds } from "../functions/src/inventory-needs";
import { bookingPolicy } from "../functions/src/services";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فارغ، كما في round6-screens.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const { BillingStartQuestion, followArrival } = await import("../src/billing-start");
const { activityDetailText, activityLabel } = await import("../src/action-labels");
const { boardsWithoutFee, sameNamedOwner } = await import("../src/app-rules");
const { boardingOfferMonth, serviceOfferMonth } = await import("../src/offer-month");
const { deliverFile } = await import("../src/save-file");
const { feeRule, percentChoices } = await import("../src/services-ui");
const { ServiceRequestCard } = await import("../src/service-requests");
const { StockOverview } = await import("../src/stock-overview");
const { InventoryDashboard } = await import("../src/inventory-dashboard");
const { MonthResult } = await import("../src/home-finance");
const { ar } = await import("../src/i18n/ar");

const DAY = "2026-12-23", MONTH = "2026-12";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T10:47:43Z") }); // 13:47:43 في الرياض
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" };
const app = readFileSync("src/App.tsx", "utf8");
let seq = 0;
const run = (s: State, action: string, data: any = {}, id?: string, day = DAY, who = admin, requestId = "r7d_" + String(++seq).padStart(5, "0")) =>
  applyCommand(s, who, { action, ...(id ? { id } : {}), requestId, data }, day + "T09:00:00Z");
const text = (node: any) => renderToStaticMarkup(node).replace(/<[^>]+>/g, " ").replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ");
const plain = (x: string) => x.replace(/[\u2066-\u2069]/g, "");
const HORSE = { name: "سيف", ownerId: "o1", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
const base = (): State => ({ ...emptyState(), settings: [{ id: "main", stableName: "إسطبل", accountingStartDate: "2026-12-01" }] as any, owners: [{ id: "o1", displayName: "فهد", phoneNumber: "0555000001" }] as any });
const withHorse = (data = {}, id = "horse_saif") => run(base(), "horse.save", { ...HORSE, ...data }, undefined, "2026-12-01", admin, id);

test("73: الوقت في اسم الملف المكرر بتوقيت الرياض (134743 لا 104743)", async () => {
  const saved: string[] = [];
  await deliverFile("كشف.pdf", "Stably", { exists: async (p) => p === "Stably/كشف.pdf", keep: async (p) => { saved.push(p); }, share: async () => undefined });
  assert.deepEqual(saved, ["Stably/كشف-134743.pdf"]);
});
test("76: جوال المالك «12ab» يُرفض في الخادم، والصحيح والفارغ يُحفظان، ورقم قديم لم يتغيّر لا يمنع تعديل الاسم", () => {
  for (const phoneNumber of ["12ab", "05abc55501", "1234567", "1234567890123456", "+", "0555000001 تحويلة"]) for (const who of [admin, staff])
    assert.throws(() => run(base(), "owner.save", { displayName: "راشد", phoneNumber }, undefined, DAY, who), /رقم الجوال غير صحيح/, phoneNumber);
  const saved = (phoneNumber: unknown) => run(base(), "owner.save", { displayName: "راشد", phoneNumber }).owners.at(-1)!.phoneNumber;
  assert.deepEqual([saved("0555000001"), saved("+966 55-500 0001"), saved("٠٥٥٥٠٠٠٠٠١"), saved(""), saved(undefined)], ["0555000001", "+966 55-500 0001", "0555000001", "", ""]);
  const old = base(); old.owners[0].phoneNumber = "12ab";
  assert.equal(run(old, "owner.save", { ...old.owners[0], displayName: "فهد الأحمد" }, "o1").owners[0].displayName, "فهد الأحمد");
  assert.throws(() => run(old, "owner.save", { displayName: "فهد", phoneNumber: "34cd" }, "o1"), /رقم الجوال غير صحيح/);
});
test("77: من «كاملة» إلى «نسبة»: القيمة المرسلة هي المعروضة (50%) والخادم يقبلها، ورسوم 150 تصير 75.00", () => {
  const ride = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "22:00", capacity: 5 };
  let s = run(base(), "service.save", { ...ride, policy: { freeHours: 12, noShow: "full", percent: 50 } });
  const service = s.services[0], stored = service.policy;
  assert.equal(stored.percent, 0, "ما يحفظه الخادم لغير النسبة");
  const chosen = feeRule(stored as { percent: number; freeHours: number }, "percent");
  assert.equal(chosen.percent, 50);
  assert.ok(percentChoices(chosen.percent).includes(chosen.percent), "المعروض خيار موجود");
  s = run(s, "service.save", { ...ride, policy: chosen }, service.id);
  const policy = bookingPolicy(s.services[0], 150, "visitor");
  assert.deepEqual([policy.noShow, policy.percent, 150 * policy.percent / 100], ["percent", 50, 75]);
  // نسبة محفوظة خارج الخيارات تُعرض كما هي، و«بلا رسوم» و«كاملة» لا يغيّرانها.
  assert.deepEqual([percentChoices(30), percentChoices(0), feeRule({ percent: 25 }, "percent").percent, feeRule({ percent: 25 }, "full").percent], [[25, 30, 50, 75], [25, 50, 75], 25, 25]);
  const ui = readFileSync("src/services-ui.tsx", "utf8");
  assert.equal(ui.match(/onChange=\{\(noShow\) => setPolicy\([^\n]*feeRule\(/g)?.length, 2, "عدم الحضور والإلغاء المتأخر");
});

const vet = (cost: number, extra = {}) => ({ name: "بيطري", cost, frequency: "once", allocationScope: "selected", horseIds: ["horse_saif"], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05", ...extra });
const bill = (name: string, cost: number, extra = {}) => ({ name, cost, frequency: "once", allocationScope: "all_active", horseIds: [], expenseKind: "operating", chargedTo: "stable", incurredAt: "2026-12-05", ...extra });
/** يشغّل التصدير خارج المتصفح ويعيد ملف Excel، أو نصوص PDF المرسومة. */
async function exported(call: (m: typeof import("../src/export")) => Promise<unknown>) {
  const names = ["window", "localStorage", "document"] as const, kept = names.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), makeUrl = URL.createObjectURL;
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  await import("jspdf"); // قبل النافذة الوهمية
  let blob: Blob | undefined; const drawn: string[] = [];
  const pixel = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
  try {
    fake("window", {}); fake("localStorage", { getItem: () => null });
    fake("document", { documentElement: {}, fonts: { ready: Promise.resolve() }, createElement: () => ({ click() {}, toDataURL: () => pixel, getContext: () => ({ fillRect() {}, measureText: (x: string) => ({ width: x.length * 8 }), fillText: (x: string) => drawn.push(x) }) }) });
    URL.createObjectURL = (b: any) => { blob = b; return "blob:x"; };
    await call(await import("../src/export"));
  } finally {
    URL.createObjectURL = makeUrl;
    for (const [key, prop] of kept) if (prop) Object.defineProperty(globalThis, key, prop); else Reflect.deleteProperty(globalThis, key);
  }
  return { drawn, table: async (name: string) => {
    const book = new ExcelJS.Workbook(); await book.xlsx.load(await blob!.arrayBuffer());
    const rows: any[][] = []; book.getWorksheet(name)?.eachRow((r) => rows.push((r.values as any[]).slice(1)));
    return (header: string) => rows.slice(1).map((r) => r[rows[0].indexOf(header)]);
  } };
}
test("81: فاتورة «على المالك» في Excel بتصنيفها، ومجموع «تشغيل» في الورقة = سطر التشغيل في الملخص (300.00)، والكل = التكاليف 4,900.00", async () => {
  let s = run(withHorse(), "expense.save", vet(100));
  s = run(run(s, "expense.save", bill("كهرباء", 300)), "expense.save", bill("راتب سالم", 4500, { expenseCategory: "salary" }));
  const { table } = await exported((m) => m.exportExcel(s, MONTH)), sheet = await table(ar.expenses), kinds = sheet(ar.category), amounts = sheet("ديسمبر 2026: التكلفة") as unknown[];
  assert.deepEqual(kinds, [(ar as any).ownerBilledIncludedInCosts, ar.operationsIncludedInCosts, ar.salariesIncludedInCosts]);
  const f = financialSummary(s, MONTH), sum = (kind?: string) => s.expenses.reduce((n, e, i) => n + (!kind || kinds[i] === kind ? Number(e.cost) : 0), 0);
  assert.equal(amounts.length, 3);
  assert.deepEqual([sum(ar.operationsIncludedInCosts), f.other - f.salary, sum(), monthMovement(s, MONTH, f).cost], [300, 300, 4900, 4900]);
});
test("85: «تاريخ التغيير» يوم لا نص برمجي، وورقة التوزيع تقول إنه وقت التسجيل", async () => {
  const s = withHorse();
  s.income = [{ id: "a", horseId: "horse_saif", horseName: "سيف", ownerId: "o1", ownerName: "فهد", amount: 10, accountVersion: 1, status: "void", collectedAt: "2026-12-20T09:00:00Z", changedAt: "2026-12-23T21:56:11.123Z", changeReason: "خطأ", allocations: [] },
    { id: "b", horseId: "horse_saif", horseName: "سيف", ownerId: "o1", ownerName: "فهد", amount: 10, accountVersion: 1, status: "collected", collectedAt: "2026-12-20T09:00:00Z", allocations: [{ id: "boarding_2026-12-01", kind: "boarding", dueDate: "2026-12-31", name: "إيواء 2026-12", amount: 10 }] }] as any;
  const { table } = await exported((m) => m.exportExcel(s, MONTH));
  assert.equal((await table(ar.paymentsReceived))(ar.changeDate)[0], "2026-12-24", "00:56 بعد منتصف الليل في الرياض");
  assert.deepEqual((await table("توزيع الدفعات وقت التسجيل"))(ar.amount2), [10]);
});
test("90: كل خانة في سطر PDF معزولة الاتجاه، ورقم السند والتاريخ والمبلغ السالب كما كُتبت", async () => {
  const id = "63729913-6fea-4b1c-9d2e-0a1b2c3d4e5f", s = withHorse();
  s.income = [{ id, horseId: "horse_saif", horseName: "سيف", ownerId: "o1", ownerName: "فهد", amount: 500, accountVersion: 1, status: "collected", collectedAt: "2026-12-22T09:00:00Z", allocations: [] }] as any;
  const { drawn } = await exported((m) => m.exportStatement(s, "o1", DAY, "PDF")), FSI = "\u2068", LRI = "\u2066", PDI = "\u2069", cell = (x: string) => FSI + x + PDI, ltr = (x: string) => LRI + x + PDI;
  // T-139: كل خانة في عمودها، لا سطر واحد.
  for (const x of [cell("سيف"), cell("سند " + ltr(id)), cell(ltr("2026-12-22")), cell(ltr("500.00")), cell("مسجلة")]) assert.ok(drawn.includes(x), x);
  for (const line of drawn) assert.equal(line.split(FSI).length + line.split(LRI).length, line.split(PDI).length + 1, line);
  // تقرير الشهر: الاسم والمبلغ معزولان.
  const report = await exported((m) => m.exportPdf(s, MONTH));
  for (const x of [cell("رسوم الإيواء"), cell(ltr("1,500.00") + "\u00a0ر.س")]) assert.ok(report.drawn.includes(x), x);
  const { isolated } = await import("../src/export");
  assert.equal(isolated("فرق الجرد −71.80"), cell("فرق الجرد " + ltr("−71.80")));
  assert.equal(isolated("Black Star 2 (خيل منتقل)"), cell(ltr("Black Star 2") + " (خيل منتقل)"));
});

test("82: «تحتاج إلى شراء» رقم واحد في الرئيسية وصفحة المخزون: شوفان بلغ حد التنبيه، وبرسيم ينقص عن الشهر، والشعير يكفي", () => {
  // برسيم: 5 كجم متوفرة، والخيل يأكل 1 يوميًا من 23 إلى 31 = 9، فينقص 4.
  const s = { ...withHorse(), mealTypes: [{ id: "oat", name: "شوفان", unit: "كجم", currentStock: 3, minThreshold: 5, pricePerUnit: 2 }, { id: "hay", name: "برسيم", unit: "كجم", currentStock: 5, minThreshold: 1, pricePerUnit: 2 },
    { id: "barley", name: "شعير", unit: "كجم", currentStock: 50, minThreshold: 5, pricePerUnit: 2 }] as Row[] } as State;
  s.horses[0].feeding = [{ mealTypeId: "hay", quantity: 1, frequency: "daily" }];
  const needs = inventoryNeeds(s, DAY);
  assert.deepEqual([needs.items.map((x) => x.shortage), needs.needCount], [[0, 4, 0], 2]);
  assert.match(text(createElement(StockOverview, { items: s.mealTypes, needs, onItem: () => {} })), /تحتاج إلى شراء · 2/);
  assert.match(text(createElement(InventoryDashboard, { needs })), /أصناف تحتاج شراء 2 من أصل 3/);
  assert.equal(inventoryNeeds({ ...s, mealTypes: s.mealTypes.map((m) => ({ ...m, archived: true, currentStock: 0 })) } as State, DAY).needCount, 0, "المؤرشف بلا متوفر (P-051)");
});
test("83: «بيانات تحتاج مراجعة» لا تطلب تغذية خيل خرج (يومه وبعده) ولا سعر صنف «بدون تكلفة»، وتبقى لغيرهما", () => {
  const review = (s: State, day = DAY) => operationalFollowUp(s, day, "admin").observations.map((x) => [x.name, x.code]);
  let s = withHorse();
  assert.deepEqual(review(s), [["سيف", "feeding_missing"]]);
  const out = run(s, "horse.checkout", { exitDate: DAY, exitReason: "customer_request" }, "horse_saif");
  for (const day of [DAY, "2026-12-24"]) assert.deepEqual(review(out, day), [], day);
  s = run(out, "meal.save", { name: "ملح لعق", unit: "قطعة", minThreshold: 0, itemKind: "supply" }, undefined, DAY, admin, "meal_salt");
  assert.deepEqual(review(s), [["ملح لعق", "feed_price_missing"]], "لم يدخله شيء بعد");
  const free = run(s, "stock.move", { type: "add", amount: 5, costMode: "none", reason: "هدية" }, "meal_salt");
  assert.deepEqual(review(free), []);
  // ولو نفد: لا يُطلب سعر لما عُرف أنه بلا تكلفة. وكمية قديمة بلا سعر يُطلب سعرها.
  assert.deepEqual(review(run(free, "stock.move", { type: "remove", amount: 5, reason: "صرف" }, "meal_salt")), []);
  const mixed = structuredClone(free); mixed.mealTypes[0].feedBatches.push({ id: "old", receivedAt: DAY, quantity: 1, remaining: 1, valueCents: 0, remainingCents: 0, unvalued: true }); mixed.mealTypes[0].currentStock = 6;
  assert.deepEqual(review(mixed), [["ملح لعق", "feed_price_missing"]]);
});
test("84: دخول 1/11 والحسابات من ديسمبر: خيار واحد مختار، والسطر والمرسل من ديسمبر، والكشف 1,550.00 لديسمبر", () => {
  const s = withHorse({ boardingFee: 1550, entryDate: "2026-12-20", dueDate: "2026-12-20" }), form = { ...s.horses[0], billingMonth: MONTH, billingManual: true };
  const sent = { ...form, entryDate: "2026-11-01", ...followArrival(s, form, "2026-11-01", DAY) } as any;
  assert.deepEqual([sent.billingMonth, sent.dueDate], [MONTH, "2026-12-01"]);
  const show = (values: any) => renderToStaticMarkup(createElement(BillingStartQuestion, { state: s, values, update: () => {}, today: DAY, opening: true, role: "admin" }));
  // «منذ تاريخ الدخول» المختار قبل التغيير، وبداية محفوظة في نوفمبر، والافتراضي.
  for (const values of [sent, { ...sent, billingChoice: "arrival" }, { ...sent, billingMonth: "2026-11", dueDate: "2026-11-01" }, { ...sent, billingManual: false }]) {
    const html = plain(show(values));
    assert.equal(html.match(/checked=""/g)?.length, 1);
    assert.match(html, /checked=""[^>]*\/> من هذا الشهر · ديسمبر 2026/);
    assert.match(html, /ستُحتسب رسوم الإيواء من ديسمبر 2026/); assert.doesNotMatch(html, /من نوفمبر/);
  }
  const after = run(s, "horse.save", { ...HORSE, boardingFee: 1550, entryDate: "2026-11-01", dueDate: sent.dueDate }, "horse_saif");
  assert.deepEqual(horseAccount(after, after.horses[0], DAY).items.map((x) => [x.amount, x.dueDate]), [[1550, "2026-12-31"]]);
  // بلا بداية حسابات: يتبع شهر الدخول كما كان.
  assert.equal(followArrival({ ...s, settings: [] } as any, { ...form, billingChoice: "arrival" }, "2026-11-01", DAY).billingMonth, "2026-11");
});
test("87: «فرق الجرد −71.80» بعلامته يسار الرقم", () => {
  const s = withHorse();
  s.mealTypes = [{ id: "m", name: "شعير", unit: "كيس", itemKind: "feed", currentStock: 0, pricePerUnit: 10, feedBatches: [] }] as any;
  s.inventoryTransactions = [{ id: "c", mealTypeId: "m", movementKind: "reconciliation", type: "remove", amount: 7.18, delta: -7.18, previousBalance: 7.18, balance: 0, countCostCents: 7180, stockDeltaCents: -7180, createdAt: DAY + "T08:00:00Z" }] as any;
  assert.match(plain(renderToStaticMarkup(createElement(MonthResult, { state: s, month: MONTH }))), /فرق الجرد <bdi dir="ltr">−71\.80<\/bdi>/);
});

test("حكم 1: إيواء برسوم 0 يُسأل عنه ولا يُمنع", () => {
  assert.deepEqual([boardsWithoutFee({ ...HORSE, boardingFee: "0" }), boardsWithoutFee({ ...HORSE, boardingFee: 0 }), boardsWithoutFee(HORSE), boardsWithoutFee({ ...HORSE, boardingFee: "" }), boardsWithoutFee({ ...HORSE, status: "private", boardingFee: 0 })], [true, true, false, false, false]);
  const free = { ...HORSE, boardingFee: 0 };
  assert.deepEqual([boardsWithoutFee(free, free as any), boardsWithoutFee(free, HORSE as any), boardsWithoutFee(free, { ...free, status: "private" } as any)], [false, true, true]);
  assert.equal(withHorse({ boardingFee: 0 }).horses[0].boardingFee, 0, "الخادم يقبله");
  assert.match(app, /boardsWithoutFee\(d, h\) \? message\("noBoardingFeeAsk"\)/);
});
test("حكم 2: مالك بنفس الاسم يُسأل عنه ولا يُمنع", () => {
  const owners = [{ id: "a", displayName: "فهد  العتيبي" }, { id: "b", displayName: "سعد", deleted: true }] as any;
  assert.deepEqual([sameNamedOwner(owners, { displayName: " فهد العتيبي " })?.id, sameNamedOwner(owners, { displayName: "سعد" }), sameNamedOwner(owners, { displayName: "" }), sameNamedOwner(owners, { displayName: "فهد العتيبي" }, "a")], ["a", undefined, undefined, undefined]);
  assert.equal(run(base(), "owner.save", { displayName: "فهد" }).owners.length, 2, "الخادم يقبله");
  assert.match(app, /const other = sameNamedOwner\(liveState\.current\.owners, d, o\?\.id\);/);
});
test("حكم 3: مصروف 500 سُدّد بالخطأ وأُلغي سداده: يُلغى، والصافي 700.00 ← 1,200.00، ويخرج من التقرير والتصدير، ويبقى أثره في السجل", async () => {
  let s = run(run(withHorse(), "expense.save", bill("كهرباء", 300)), "expense.save", bill("صيانة", 500), undefined, DAY, admin, "exp_fix");
  s = run(s, "expense.pay", { period: MONTH, amount: 500, expectedRemaining: 500, paidAt: "2026-12-06" }, "exp_fix", DAY, admin, "pay_fix");
  assert.throws(() => run(s, "expense.delete", {}, "exp_fix"), /مرتبط بسجلات سداد/, "سداد قائم");
  s = run(s, "expense.payment.void", { reason: "سُجّل بالخطأ" }, "pay_fix");
  const net = (x: State) => monthMovement(x, MONTH).net;
  assert.equal(net(s), 700); // 1,500 − 300 − 500
  assert.throws(() => run(s, "expense.delete", {}, "exp_fix", DAY, staff), /لمالك الإسطبل/, "P-045");
  const after = run(s, "expense.delete", {}, "exp_fix");
  assert.equal(net(after), 1200);
  assert.deepEqual(operationalFollowUp(after, DAY, "admin").forecast.payables.rows.map((x) => x.name), ["كهرباء"]);
  const { table } = await exported((m) => m.exportExcel(after, MONTH));
  assert.deepEqual([(await table(ar.expenses))(ar.expense), (await table(ar.paymentsByPeriod))(ar.expense), (await table(ar.expensePayments2))(ar.expense)], [["كهرباء"], ["كهرباء"], []]);
  // الأثر: سداده الملغى باسمه ومبلغه وسببه، وسطر السجل باسمه بلا مبلغ.
  const trace = after.expensePayments[0], log = after.activities.at(-1)!;
  assert.deepEqual([trace.expenseName, trace.amount, trace.status, trace.voidReason, trace.expenseCancelledBy], ["صيانة", 500, "void", "سُجّل بالخطأ", "admin"]);
  assert.deepEqual([activityLabel(log), activityDetailText(log)], ["إلغاء مصروف", "صيانة"]);
  // سداد ثانٍ قائم يمنع، وراتب لا يُذكر اسمه (الموظف يقرأ السجل).
  const twice = run(run(s, "expense.pay", { period: MONTH, amount: 100, expectedRemaining: 500, paidAt: DAY }, "exp_fix"), "horse.save", { ...HORSE, name: "ريم" });
  assert.throws(() => run(twice, "expense.delete", {}, "exp_fix"), /مرتبط بسجلات سداد/);
  const salary = structuredClone(s); salary.expenses.find((e) => e.id === "exp_fix")!.expenseCategory = "salary";
  assert.equal(activityDetailText(run(salary, "expense.delete", {}, "exp_fix").activities.at(-1)!), "");
});
test("حكم 3: «على المالك» يخرج من كشفه، وشهر مقفل (لمرة واحدة أو متكرر) يمنع", () => {
  let s = run(withHorse(), "expense.save", vet(400), undefined, DAY, admin, "exp_vet");
  s = run(run(s, "expense.pay", { period: MONTH, amount: 400, expectedRemaining: 400, paidAt: "2026-12-06" }, "exp_vet", DAY, admin, "pay_vet"), "expense.payment.void", { reason: "خطأ" }, "pay_vet");
  const owes = (x: State) => horseAccount(x, x.horses[0], DAY).outstanding;
  assert.deepEqual([owes(s), owes(run(s, "expense.delete", {}, "exp_vet"))], [1900, 1500]);
  assert.throws(() => run(s, "expense.delete", {}, "exp_vet", "2027-01-05"), /مقفل/);
  // إيجار شهري محسوب في ديسمبر المقفل: لا يُلغى في يناير، وفي ديسمبر المفتوح يُلغى.
  let rent = run(withHorse(), "expense.save", { name: "إيجار", cost: 1000, frequency: "monthly", startMonth: MONTH, horseIds: [], chargedTo: "stable" }, undefined, DAY, admin, "exp_rent");
  rent = run(rent, "expense.pay", { period: MONTH, amount: 1000, expectedRemaining: 1000, paidAt: DAY }, "exp_rent", DAY, admin, "pay_rent");
  rent = run(rent, "expense.payment.void", { reason: "خطأ" }, "pay_rent");
  assert.equal(run(rent, "expense.delete", {}, "exp_rent").expenses.length, 0);
  assert.throws(() => run(rent, "expense.delete", {}, "exp_rent", "2027-01-05"), /محسوب في شهر مقفل/);
});
test("حكم 5 ثم D-142: العرض يكتب أول مبلغ وموعده قبل الموافقة (الشهر كاملًا أو بالأيام)، وهو ما يُحتسب بعدها", () => {
  const request = (policy?: string, extra = {}) => ({ id: "ask_naseem", requestType: "boarding", horseName: "نسيم", ownerId: "o1", ownerName: "فهد", boardingFee: 1240, status: "awaiting_owner_approval", reviewedBy: "admin", reviewedAt: DAY, paymentTiming: "end", services: [], ...(policy ? { billingPolicy: policy } : {}), ...extra }) as unknown as Row;
  assert.equal(plain(boardingOfferMonth(request("full_month"), DAY)), "أول رسوم الإيواء والخدمات الشهرية: 1,240.00 ر.س عن ديسمبر 2026 كاملًا إن وافقت اليوم، وموعد استحقاقها 31/12/2026.");
  assert.equal(plain(boardingOfferMonth(request(), DAY)), plain(boardingOfferMonth(request("full_month"), DAY)), "بلا أساس = الشهر كاملًا");
  // D-142: 1,240 ÷ 31 × 9 أيام (23 إلى 31) = 360.00. وعرض يبدأ من يناير: شهره كاملًا وموعده آخره.
  assert.equal(plain(boardingOfferMonth(request("per_day"), DAY)), "أول رسوم الإيواء والخدمات الشهرية: 360.00 ر.س عن 9 أيام من ديسمبر 2026 إن وافقت اليوم، وموعد استحقاقها 31/12/2026.");
  assert.equal(plain(boardingOfferMonth(request("full_month", { billingStartMonth: "2027-01" }), DAY)), "أول رسوم الإيواء والخدمات الشهرية: 1,240.00 ر.س عن يناير 2027 كاملًا إن وافقت اليوم، وموعد استحقاقها 31/01/2027.");
  const walk = { services: [{ serviceId: "w", name: "تمشية", billing: "monthly", price: 465 }, { serviceId: "x", name: "حذوة", billing: "per_use", price: 90 }] };
  assert.equal(plain(boardingOfferMonth(request("full_month", walk), DAY)), "أول رسوم الإيواء والخدمات الشهرية: 1,705.00 ر.س (1,240.00 للإيواء و465.00 للخدمات) عن ديسمبر 2026 كاملًا إن وافقت اليوم، وموعد استحقاقها 31/12/2026. الخدمات حسب عدد المرات تُضاف بعد تنفيذها.");
  const owner: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
  const accepted = run({ ...base(), services: [{ id: "w", name: "تمشية", kind: "horse", billing: "monthly", price: 465, active: true }, { id: "x", name: "حذوة", kind: "horse", billing: "per_use", unit: "time", price: 90, active: true }] as any, registrationRequests: [request("full_month", walk)] } as State, "request.accept", { expectedOffer: 1, expectedDay: DAY }, "ask_naseem", DAY, owner);
  assert.equal(horseAccount(accepted, accepted.horses[0], DAY).charged, 1705, "1,240 + 465");
  assert.match(readFileSync("src/accept-offer.tsx", "utf8"), /\(" " \+ boardingOfferMonth\(r, day\)\)\.trimEnd\(\)/);
  // عرض خدمة شهرية معدّل السعر.
  const s = withHorse(), offer = { id: "s1", requestType: "service_add", serviceId: "w", serviceName: "جري", horseId: "horse_saif", horseName: "سيف", ownerId: "o1", billing: "monthly", requestedPrice: 500, offeredPrice: 465, offeredStartDate: DAY, status: "awaiting_owner_approval" } as unknown as Row;
  assert.equal(plain(serviceOfferMonth(offer, s.horses[0], DAY)), "ديسمبر 2026 كاملًا: 465.00 ر.س.");
  assert.equal(serviceOfferMonth(offer, { ...s.horses[0], boardingHistory: [], billingPolicy: "per_day" }, DAY), "");
  assert.equal(serviceOfferMonth({ ...offer, billing: "per_use" }, s.horses[0], DAY), "");
  const card = (actor: Actor) => text(createElement(ServiceRequestCard, { request: offer, actor, act: (async () => true) as any, ask: () => {}, horse: s.horses[0] }));
  assert.match(card(owner), /ديسمبر 2026 كاملًا: 465\.00 ر\.س\./);
});
