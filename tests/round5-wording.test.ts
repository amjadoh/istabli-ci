// إسطبلي (الجولة الخامسة): البند 17 (فرق الجرد)، و20 (عدّ الخيل)، و23 (الصغيرة).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { incomeStatement } from "../functions/src/home-summary";
import { activeHorsesText } from "../src/format";
import { activityLabel } from "../src/action-labels";
import { reportData } from "../src/report-data";
import { ownerTransferInfo, ownerTransferQuestion } from "../src/billing-start";
import { businessDay } from "../functions/src/dates";
import { accountRevision } from "../functions/src/accounts";

registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { countDifferenceText, IncomeStatement } = await import("../src/home-finance");
const plain = (s: string) => s.replace(/[⁦-⁩‎‏]/g, "");
const clean = (s: string) => plain(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const revision = (s: State) => accountRevision(s, s.horses[0]);
const TODAY = businessDay(new Date().toISOString()), MONTH = TODAY.slice(0, 7);
/** صنف: شراء 100 بـ100.00 ر.س، ثم جرد وجد `found`. */
function counted(found: number): State {
  let s = emptyState(), n = 0;
  const run = (action: string, data: any, id?: string) => { s = applyCommand(s, admin, { action, data, ...(id ? { id } : {}), requestId: "r5w_" + String(++n).padStart(4, "0") }, new Date().toISOString()); };
  run("meal.save", { name: "نشارة", unit: "كيس", feedingUnit: "كيس", feedingUnitsPerPurchaseUnit: 1, minThreshold: 0, itemKind: "supply" });
  const id = s.mealTypes[0].id;
  run("stock.purchase", { amount: 100, total: 100, paidAt: TODAY, method: "cash" }, id);
  run("stock.reconcile", { activate: true, actualQuantity: found, reason: "جرد", ...(found > 100 ? { costMode: "last" } : {}) }, id);
  return s;
}
test("17: نقص 15.00 تكلفة بأقواس «(15.00)» كبقية التكاليف، وزيادة 15.00 «+15.00»، والصافي كما هو", () => {
  assert.deepEqual([15, -15, 0].map((n) => plain(countDifferenceText(n))), ["(15.00)", "+15.00", "(0.00)"]);
  for (const [found, diff, shown] of [[85, 15, "( 15.00 )"], [115, -15, "+15.00"]] as const) {
    const s = counted(found), r = incomeStatement(s, MONTH, MONTH);
    assert.deepEqual([r.countDifference, r.net], [diff, -diff], "الصافي = −فرق الجرد");
    const html = clean(renderToStaticMarkup(createElement(IncomeStatement, { state: s })));
    assert.ok(html.replace(/\s/g, "").includes(("فرقالجرد" + shown).replace(/\s/g, "")), html);
    // التقرير وExcel وPDF من الأسطر نفسها: النقص تكلفة موجبة، والزيادة سالبة ويقول اسمها إنها زيادة.
    const line = reportData(s, MONTH).lines.find(([label]) => label.startsWith("فرق الجرد"))!;
    assert.deepEqual(line, [diff > 0 ? "فرق الجرد" : "فرق الجرد (زيادة تُنقص التكلفة)", diff]);
    assert.deepEqual(reportData(s, MONTH).lines.find(([label]) => label === "التكاليف")?.[1], diff);
  }
});
test("20: «3 خيول نشطة» بقاعدة العدد، وسجل الملاك يستعملها", () => {
  assert.deepEqual([0, 1, 2, 3, 10, 11, 100, 103].map((n) => plain(activeHorsesText(n))),
    ["0 خيل نشط", "خيل واحد نشط", "خيلان نشطان", "3 خيول نشطة", "10 خيول نشطة", "11 خيلًا نشطًا", "100 خيل نشط", "103 خيول نشطة"]);
  const app = readFileSync("src/App.tsx", "utf8"), owners = app.slice(app.indexOf('{tab === "owners" && isStaff'), app.indexOf('message("outstandingForHorses")'));
  assert.match(owners, /activeHorsesText\(/);
});
const H = "r5w_horse";
function horse(fee: number, start: string, bookings: any[] = []): State {
  let s: State = { ...emptyState(), owners: [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "وسام", ownerId: "o1", status: "boarding", entryDate: start, dueDate: start, boardingFee: fee,
    billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, start + "T09:00:00Z");
  return { ...s, bookings };
}
const booking = { id: "b", who: "owner", horseId: H, ownerId: "o1", status: "confirmed", price: 200, date: "2026-12-26", time: "10:00", serviceId: "x" };
const question = (s: State) => { const info = ownerTransferInfo(s, { ...s.horses[0], ownerId: "o2" }, "2026-12-22", "admin"); return info && ownerTransferQuestion(info); };
test("23: سؤال النقل لا يذكر «0 من الحجوزات» ولا «0.00»", () => {
  assert.equal(question(horse(3100, "2026-12-01")), "على «وسام» متبقٍّ 3,100.00 ر.س. ماذا يحدث للمبلغ عند نقل الخيل إلى سعد؟");
  assert.equal(question(horse(3100, "2026-12-01", [booking])), "على «وسام» متبقٍّ 3,100.00 ر.س، و1 من الحجوزات القادمة برسوم. ماذا يحدث للمبلغ عند نقل الخيل إلى سعد؟");
  assert.equal(question(horse(0, "2026-12-01", [booking])), "لـ«وسام» 1 من الحجوزات القادمة برسوم. ماذا يحدث لها عند نقل الخيل إلى سعد؟");
});
test("23: نقل الملكية في سجل العمليات باسمه وبلا اسم أي مالك، والتعديل العادي كما هو", () => {
  const s = horse(3100, "2026-12-01"), h = s.horses[0];
  const save = (ownerId: string, extra = {}) => applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r5w_save_1", data: { name: h.name, ownerId, status: h.status, entryDate: h.entryDate,
    dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...extra } }, "2026-12-22T09:00:00Z").activities.find((x) => x.id === "r5w_save_1")!;
  const moved = save("o2", { ownerTransfer: "keep" });
  assert.equal(activityLabel(moved), "نقل ملكية خيل");
  assert.doesNotMatch(JSON.stringify(moved), /فهد|o1/);
  assert.equal(activityLabel(save("o1")), "تسجيل أو تحديث خيل");
  assert.match(readFileSync("src/App.tsx", "utf8"), /<b>\{activityLabel\(l\)\}<\/b>/);
});
test("23 (P-010): إخراج خيل مدفوع شهره: الموظف يرى أنها لمالك الإسطبل أو نائبه ولا يُفتح له الحفظ، والخادم يرفضه", () => {
  const app = readFileSync("src/App.tsx", "utf8"), form = app.slice(app.indexOf('title: message("checkHorseOut")'), app.indexOf('action: "horse.checkout"'));
  assert.match(form, /can\("horsesWithBalance"\) \? message\("chooseOption"\) : message\("prepaidExitAdminOnly"\)/);
  assert.match(form, /readOnly: !can\("horsesWithBalance"\)/);
  assert.match(form, /blocked: \(v\) => !can\("horsesWithBalance"\) && !!prepaidExit\(/);
  assert.match(app, /disabled=\{busy \|\| photoBusy \|\| stop \|\| !!form\.blocked\?\./);
  let s = horse(3100, "2026-12-01");
  s = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r5w_pay_1", data: { paymentType: "partial", amount: 3100, paidAt: "2026-12-02", method: "cash", periods: [], expectedRevision: revision(s) } }, "2026-12-02T09:00:00Z");
  assert.throws(() => applyCommand(s, staff, { action: "horse.checkout", id: H, requestId: "r5w_out_1", data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, "2026-12-10T09:00:00Z"), /مالك الإسطبل أو نائبه/);
});
