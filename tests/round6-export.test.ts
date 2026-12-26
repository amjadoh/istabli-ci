// إسطبلي (الجولة السادسة، الأعطال 25 و29 و56 وس-14، D-131): اسم كل ملف يفرّق بين الإسطبل والمالك والشهر ومكتوب داخله، ولا يُكتب فوق غيره بلا علم؛ و«كل خيل
// المالك» فيه الخيل المنتقل؛ وكشف المالك بلا تكلفة التغذية لمن يصدّره.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision } from "../functions/src/accounts";
import { deliverFile } from "../src/save-file";
import { exportName } from "../src/export-name";
import { ownerOutstanding } from "../src/owner-statement";
import { feedCostRows, statementRows } from "../src/statement-export";
import { ar } from "../src/i18n/ar";

const DAY = "2026-12-22", W = "wisam_horse", G = "ghaima_horse", cents = (n: unknown) => Math.round(Number(n) * 100);
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, id?: string, day = DAY) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "r6e_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
/** وسام 3,100 مقدّم انتقل من فهد إلى سعد 21/12 بخيار «يبقى»: على فهد 20 يومًا = 2,000.00، وعلى سعد 1,100.00. ولفهد غيمة 1,000. */
function stable(name = "إسطبل الجولة/السادسة"): State {
  let s: State = { ...emptyState(), settings: [{ id: "main", stableName: name }] as any, owners: [{ id: "fahd", displayName: "فهد الاختبار" }, { id: "saad", displayName: "سعد الاختبار" }] as any };
  for (const [id, horse, fee] of [[W, "وسام", 3100], [G, "غيمة", 1000]] as const)
    s = applyCommand(s, admin, { action: "horse.save", requestId: id, data: { name: horse, ownerId: "fahd", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: fee, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
  const h = s.horses.find((x) => x.id === W)!;
  return run(s, "horse.save", { name: h.name, ownerId: "saad", status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: "keep" }, W, "2026-12-21");
}
const due = (rows: (string | number)[][]) => rows.filter((r) => r[1] === "المتبقي على هذا الخيل").reduce((n, r) => n + cents(r[3]), 0);

test("25: «كل خيل المالك» لفهد فيه وسام المنتقل 2,000.00 ودفعته، عند الإدارة وعند فهد نفسه، ومجموعه = «سجل الملاك»", () => {
  let s = stable();
  const h = s.horses.find((x) => x.id === W)!;
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 500.5, paidAt: DAY, method: "cash", payerId: "fahd", expectedRevision: accountRevision(s, h) }, W);
  const mine = visibleState(s, { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" });
  for (const [who, state] of [["الإدارة", s], ["فهد", mine]] as const) {
    const rows = statementRows(state, "fahd", DAY), moved = rows.filter((r) => String(r[0]).startsWith("وسام"));
    assert.equal(moved[0]?.[0], "وسام (خيل منتقل)", who);
    assert.equal(moved[0][3], 1499.5, who);
    assert.ok(moved.some((r) => /^سند /.test(String(r[1])) && r[3] === 500.5), who);
    assert.equal(due(rows), cents(ownerOutstanding(s, "fahd", DAY).due), who);
    assert.equal(due(rows), 249950, "1,499.50 + 1,000.00");
  }
  // سعد: حصته وحدها، ولا سند لفهد.
  const saad = statementRows(s, "saad", DAY);
  assert.deepEqual([due(saad), JSON.stringify(saad).includes("500.5")], [110000, false]);
  // خيل واحد: الكشف المطلوب وحده.
  assert.ok(statementRows(s, "fahd", DAY, G).every((r) => r[0] === "غيمة"));
});
test("25: مقدّمة المالك السابق وحدها (بلا دين) تظهر في ملفه", () => {
  const s = stable();
  s.income.push({ id: "old", horseId: W, ownerId: "fahd", ownerName: "فهد", amount: 3200, accountVersion: 1, status: "collected", collectedAt: "2026-12-02T09:00:00Z", allocations: [] } as any);
  assert.ok(statementRows(s, "fahd", DAY).some((r) => r[0] === "وسام (خيل منتقل)" && r[1] === "دفعة مقدّمة" && r[3] === 1200));
});
test("29: الاسم يفرّق بين المالك والإسطبل والشهر والخيل، وبلا رموز يرفضها النظام", () => {
  const names = [exportName("إسطبل أ", "كشف", "فهد", "كل الخيل", DAY), exportName("إسطبل أ", "كشف", "سعد", "كل الخيل", DAY), exportName("إسطبل ب", "كشف", "فهد", "كل الخيل", DAY),
    exportName("إسطبل أ", "تقرير", "2026-12"), exportName("إسطبل ب", "تقرير", "2026-12"), exportName("إسطبل أ", "تقرير", "2026-11"), exportName("إسطبل أ", "تكلفة", "فهد", "كل الخيل", DAY)];
  assert.equal(new Set(names).size, names.length);
  const odd = exportName('../إسطبل: "الجولة"\u200f/*?', "x".repeat(200));
  assert.doesNotMatch(odd, /[\\/:*?"<>|\u200f]|\.\./);
  assert.ok(Buffer.byteLength(exportName("إ".repeat(60), "تكلفة التغذية للإسطبل", "م".repeat(60), "خ".repeat(60), DAY) + "-101500-4.xlsx") <= 255);
  assert.equal(exportName("", "تقرير", "2026-12"), "Stably-تقرير-2026-12");
});
test("29: ملف موجود لا يُكتب فوقه: يُحفظ باسم فيه الوقت والرسالة تذكره", async () => {
  const disk = new Map([["Stably/a.pdf", "ملف فهد"]]);
  const save = (body: string) => deliverFile("a.pdf", "Stably", { exists: async (p) => disk.has(p), keep: async (p) => { disk.set(p, body); }, share: async () => undefined }, () => "101500");
  const text = await save("ملف سعد");
  assert.equal(disk.get("Stably/a.pdf"), "ملف فهد");
  assert.equal(disk.get("Stably/a-101500.pdf"), "ملف سعد");
  assert.ok(text.endsWith("a-101500.pdf"));
  await save("ثالث");
  assert.deepEqual([...disk.values()], ["ملف فهد", "ملف سعد", "ثالث"]);
});
test("29 و56 وس-14: داخل الملف نفسه: الإسطبل والمالك، والرواتب، ومن دفع، والملغاة خارج المجموع، والتغذية في ملف الإسطبل وحده", async () => {
  const kept = (["window", "localStorage", "document"] as const).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), makeUrl = URL.createObjectURL;
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  let blob: Blob | undefined, file = "";
  try {
    fake("window", {}); fake("localStorage", { getItem: () => null });
    fake("document", { documentElement: {}, createElement: () => ({ set download(x: string) { file = x; }, click() {} }) });
    URL.createObjectURL = (b: any) => { blob = b; return "blob:x"; };
    const { exportExcel, exportStatement } = await import("../src/export");
    const open = async () => { const book = new ExcelJS.Workbook(); await book.xlsx.load(await blob!.arrayBuffer()); return book; };
    const values = (sheet: ExcelJS.Worksheet) => { const out: unknown[][] = []; sheet.eachRow((r) => out.push((r.values as unknown[]).slice(1))); return out; };
    const s = stable();
    s.mealTypes = [{ id: "m", name: "شعير", unit: "كيس", itemKind: "feed", currentStock: 0, pricePerUnit: 10 }] as any;
    s.inventoryTransactions = [{ id: "f", mealTypeId: "m", movementKind: "feeding", type: "remove", feedingDate: "2026-12-10", itemKind: "feed", breakdown: [{ horseId: G, batchCostCents: 40000 }] }] as any;
    const once = { frequency: "once", expenseKind: "operating", incurredAt: "2026-12-05", createdAt: "2026-12-05T08:00:00Z", horseIds: [], allocations: {}, chargedTo: "stable", allocationScope: "all_active" };
    s.expenses = [{ ...once, id: "e1", name: "راتب", cost: 4500, expenseCategory: "salary" }, { ...once, id: "e2", name: "كهرباء", cost: 300, expenseCategory: "other" },
      { ...once, id: "e3", name: "طبيب", cost: 0, expenseCategory: "other", paidBy: "owner_direct", allocationScope: "selected", horseIds: [G] }] as any;
    const row = (id: string, status: string, amount: number) => ({ id, horseId: G, horseName: "غيمة", ownerId: "fahd", ownerName: "فهد الاختبار", amount, accountVersion: 1, status, collectedAt: "2026-12-06T09:00:00Z", allocations: [], method: "cash", paymentType: "partial" });
    s.income = [row("ok", "collected", 100), row("gone", "void", 70), row("old", "replaced", 30)] as any;

    await exportStatement(s, "fahd", DAY, "Excel");
    assert.equal(file, "Stably-إسطبل_الجولة_السادسة-كشف-فهد_الاختبار-كل_الخيل-2026-12-22.xlsx");
    let rows = values((await open()).worksheets[0]);
    assert.deepEqual(rows.slice(1, 3), [["الإسطبل", "إسطبل الجولة/السادسة"], ["مالك الخيل", "فهد الاختبار"]]);
    assert.doesNotMatch(JSON.stringify(rows), /التغذية/);
    await exportStatement(s, "saad", DAY, "Excel");
    assert.match(file, /سعد_الاختبار/);
    await exportStatement(s, "fahd", DAY, "Excel", undefined, true);
    assert.match(file, /تكلفة_التغذية_للإسطبل-فهد_الاختبار/);
    rows = values((await open()).worksheets[0]);
    assert.equal(rows[0][0], "تكلفة التغذية والمستلزمات (للإسطبل فقط)");
    assert.equal(rows.at(-1)![3], 400);
    assert.deepEqual(feedCostRows(s, "fahd", DAY).map((r) => r[3]), [400]);

    await exportExcel(s, "2026-12");
    assert.equal(file, "Stably-إسطبل_الجولة_السادسة-تقرير-2026-12.xlsx");
    const book = await open();
    assert.deepEqual(values(book.worksheets[0])[1], ["الإسطبل", "إسطبل الجولة/السادسة"]);
    const table = (name: string) => { const [head, ...body] = values(book.getWorksheet(name)!); return (h: string) => body.map((r) => r[head.indexOf(h)]); };
    const received = table(ar.paymentsReceived);
    assert.deepEqual([received(ar.amount2), received(ar.amountBeforeChange), received(ar.status)], [[100, 0, 0], ["", 70, 30], [ar.recorded, ar.cancelled, ar.corrected]]);
    assert.deepEqual(table(ar.expenses)(ar.category), [ar.salariesIncludedInCosts, ar.operationsIncludedInCosts, ar.operationsIncludedInCosts]);
    assert.deepEqual(table(ar.paymentsByPeriod)(ar.billedTo), [ar.stable, ar.stable, ar.ownerPaidDirectly]);
  } finally {
    URL.createObjectURL = makeUrl;
    for (const [key, prop] of kept) if (prop) Object.defineProperty(globalThis, key, prop); else Reflect.deleteProperty(globalThis, key);
  }
});
