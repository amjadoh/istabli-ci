// إسطبلي (الجولة الخامسة، البند 14، D-021): دين المالك السابق بعد نقل «يبقى»: له مكان في نموذج الدفعة، وفي «سجل الملاك» و«ملاك متأخرون» ورئيسيته، مرة واحدة.
// باليد (نقل 22/12، مقدّم أول الشهر، ديسمبر 31 يومًا): وسام 3,100 + تمشية 620: على فهد 21 يومًا = 2,520.00 وعلى سعد 10 أيام = 1,200.00.
// ولفهد خيل آخر عليه 4,740.00، فيصير عليه 4,740 + 2,520 = 7,260.00.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount, planPayment } from "../functions/src/accounts";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { PREVIOUS_OWNER_UNKNOWN, TRANSFERRED_ACCOUNT } from "../functions/src/owner-transfer";
import { balanceAfterPayment, collectionStatements, ownerMonthTotals, ownerOutstanding, transferredStatements } from "../src/owner-statement";
import { CollectionCard, OwnerDueCard, ownerMonthPaid } from "../src/owner-collection";
import { HorseAccount } from "../src/account-ui";
import { paymentBlockReason } from "../src/account-labels";

const DAY = "2026-12-22", W = "wisam_horse", G = "ghaima_horse", cents = (n: number) => Math.round(n * 100);
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner = (id: string): Actor => ({ uid: "u_" + id, role: "owner", displayName: id, ownerRecordId: id });
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, day: string, id?: string) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "r5p_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const horse = (s: State, id = W) => s.horses.find((h) => h.id === id)!;
function stable(from = "2026-12-01"): State {
  let s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }, { id: "nasser", displayName: "ناصر" }] as any };
  s = run(s, admin, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 }, from);
  for (const [id, name, fee] of [[W, "وسام", 3100], [G, "غيمة", 4740]] as const)
    s = applyCommand(s, admin, { action: "horse.save", requestId: id, data: { name, ownerId: "fahd", status: "boarding", entryDate: from, dueDate: from, boardingFee: fee, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, from + "T06:00:00Z");
  return run(s, admin, "horse.services.save", { services: [{ serviceId: s.services[0].id, price: 620, startDate: from }] }, from, W);
}
const move = (s: State, ownerId: string, day = DAY, choice = "keep") => { const h = horse(s); return run(s, admin, "horse.save", { name: h.name, ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate,
  boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: choice }, day, W); };
const pay = (s: State, a: Actor, amount: number, extra: any = {}, day = DAY, id = W) => run(s, a, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s, id)), ...extra }, day, id);
const owed = (s: State, who?: string, day = DAY) => horseAccount(s, horse(s), day, undefined, who).outstanding;
const form = (s: State, h = horse(s), extra: any = {}) => renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: h, canPay: true, initialView: "pay", onPay: async () => {}, ...extra }));

test("14: النموذج يسأل «من الدافع؟» بالاسم والمتبقي، ولا يُحفظ قبل الاختيار؛ وخيل بلا دين قديم نموذجه كما هو", () => {
  const s = move(stable(), "saad"), html = form(s), shown = text(html);
  assert.match(shown, /من الدافع؟/);
  assert.match(shown, /المالك الحالي سعد · المتبقي 1,200\.00 ر\.س/);
  assert.match(shown, /المالك السابق فهد · المتبقي 2,520\.00 ر\.س/);
  assert.doesNotMatch(html, /name="payment-payer"[^>]*checked=""/, "لا اختيار مسبق: دفعة على غير صاحبها خطأ مالي");
  assert.equal(paymentBlockReason({ payerMissing: true, validDate: true, paidAt: DAY, today: DAY, amount: 100, editing: false, reason: "", paymentType: "partial", selectedMonths: 0, selectedBalance: 0 }), "اختر من الدافع: المالك الحالي أو المالك السابق");
  assert.match(html, /<button class="button gold" disabled=""/);
  for (const other of [form(s, horse(s, G)), form(stable()), form(pay(s, admin, 2520, { payerId: "fahd" }))]) assert.doesNotMatch(text(other), /من الدافع؟|المالك السابق/);
  // الكشف نفسه يذكر الدين وزر تسجيله.
  assert.match(text(form(s, horse(s), { initialView: "statement" })), /على فهد من هذا الخيل 2,520\.00 ر\.س بقيت باسمه عند نقل الملكية\. تسجيل دفعة/);
});
test("14: الدافع يمر في المعاينة والتوزيع والحفظ والتصحيح: دفعة فهد لبنوده، ولا يتغير ما على سعد", () => {
  const source = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(source, /horseAccount\(paymentState, paymentHorse, today, undefined, payerKey\)/);
  assert.equal(source.split("today, payerKey)").length - 1 + (source.match(/today,\s*payerKey,\s*editing,?\s*\)/g) || []).length, 3, "الخطة الأولى والنهائية والمعاينة");
  assert.match(source, /\.\.\.\(payerKey && !editing \? \{ payerId: payerKey \} : \{\}\)/);
  const s = move(stable(), "saad"), data = { paymentType: "partial", periods: [], amount: 520, paidAt: DAY };
  const plan = planPayment(s, horse(s), data, DAY, "fahd");
  assert.deepEqual([plan.allocations.map((x) => [x.kind, x.amount]), plan.remaining], [[["boarding", 520]], 2000]);
  assert.equal(balanceAfterPayment(s, horse(s), { amount: 520, allocations: plan.allocations, paidAt: DAY }, DAY, "fahd"), 2000);
  const paid = pay(s, staff, 520, { payerId: "fahd" }), receipt = paid.income.at(-1)!;
  assert.deepEqual([receipt.ownerId, receipt.ownerName, receipt.allocations.map((x: any) => x.amount)], ["fahd", "فهد", [520]]);
  assert.deepEqual([owed(paid, "fahd"), owed(paid)], [2000, 1200], "المعاينة = الحفظ");
  // التصحيح 520 ← 700 يبقى باسم فهد وعلى بنوده.
  const fixed = run(paid, admin, "income.correct", { paymentType: "partial", periods: [], amount: 700, paidAt: DAY, method: "cash", reason: "خطأ في المبلغ", expectedRevision: accountRevision(paid, horse(paid)) }, DAY, receipt.id);
  assert.deepEqual([fixed.income.at(-1)!.ownerId, owed(fixed, "fahd"), owed(fixed)], ["fahd", 1820, 1200]);
  // «سداد المتأخر» بكشف فهد وحده، والخادم يرفض دافعًا ليس مالكًا سابقًا أو مبلغًا فوق المتأخر.
  assert.equal(owed(pay(s, staff, 2520, { payerId: "fahd", paymentType: "arrears", periods: ["2026-12"] }), "fahd"), 0);
  assert.throws(() => pay(s, staff, 2521, { payerId: "fahd", paymentType: "arrears", periods: ["2026-12"] }), /يتجاوز/);
  assert.throws(() => pay(s, staff, 100, { payerId: "nasser" }), new RegExp(PREVIOUS_OWNER_UNKNOWN));
});
test("14: على فهد 7,260.00 في «سجل الملاك» و«ملاك متأخرون» ورئيسية الإسطبل ورئيسيته هو، مرة واحدة في كل مكان", () => {
  const s = move(stable(), "saad");
  assert.deepEqual(ownerOutstanding(s, "fahd", DAY), { due: 7260, late: 7260 });
  assert.deepEqual(ownerOutstanding(s, "saad", DAY), { due: 1200, late: 0 }, "حصة الجديد تستحق يوم النقل (D-129)");
  const rows = collectionStatements(s, DAY);
  assert.deepEqual(rows.filter((x) => x.late > 0).map((x) => [x.horse.name, x.ownerName, x.previous, x.late]), [["وسام", "فهد", true, 2520], ["غيمة", "فهد", false, 4740]]);
  const home = ownerReceivablesToDate(s, DAY);
  assert.deepEqual(home.lateOwners, [{ name: "فهد", amount: 7260 }]);
  assert.equal(cents(rows.reduce((n, x) => n + x.due, 0)), cents(home.outstanding), "مجموع القائمة = «المتبقي على الملاك»");
  assert.match(text(renderToStaticMarkup(createElement(CollectionCard, { row: rows.find((x) => x.previous)!, owner: false, open: () => {}, day: DAY }))), /وسام فهد · المالك السابق متأخر 2,520\.00/);
  // رئيسية فهد: من خيله ومن كشفه المحفوظ، بلا وثيقة وسام.
  const mine = visibleState(s, owner("fahd"));
  assert.deepEqual(mine.horses.map((h) => h.id), [G]);
  const cards = [...collectionStatements(mine, DAY), ...transferredStatements(mine, "fahd", DAY)], totals = ownerMonthTotals(cards, DAY);
  assert.deepEqual([totals.total, totals.late], [7260, 7260]);
  const card = text(renderToStaticMarkup(createElement(OwnerDueCard, { rows: cards, onStatement: () => {}, day: DAY })));
  assert.match(card, /7,260\.00/); assert.match(card, /وسام · 2,520\.00 ر\.س/); assert.doesNotMatch(card, /سعد/);
  assert.match(readFileSync("src/App.tsx", "utf8"), /<OwnerDueCard rows=\{\[\.\.\.statements, \.\.\.transferredDues\]\}/);
});
test("14 (D-143): «سجل العمليات» متوقف عن فهد: دينه الباقي على الخيل المنقول يبقى في رئيسيته بنفس الرقم", () => {
  const mine = visibleState(move(stable(), "saad"), owner("fahd")), cut = { ...mine, activities: mine.activities.filter((x) => x.action === TRANSFERRED_ACCOUNT) };
  assert.ok(cut.activities.length > 0);
  assert.deepEqual(transferredStatements(cut, "fahd", DAY), transferredStatements(mine, "fahd", DAY));
  assert.deepEqual(ownerMonthTotals([...collectionStatements(cut, DAY), ...transferredStatements(cut, "fahd", DAY)], DAY).total, 7260);
});
test("14: بعد سداد فهد دينه يختفي من كل مكان، و«تم السداد هذا الشهر» عنده يشمله", () => {
  const s = pay(move(stable(), "saad"), staff, 2520, { payerId: "fahd" }), mine = visibleState(s, owner("fahd"));
  assert.deepEqual(ownerOutstanding(s, "fahd", DAY), { due: 4740, late: 4740 });
  assert.equal(collectionStatements(s, DAY).some((x) => x.previous), false);
  assert.deepEqual(transferredStatements(mine, "fahd", DAY), []);
  assert.equal(ownerMonthPaid(mine, mine.horses, "2026-12", "fahd"), 2520);
});
test("14: فهد ← سعد 10/12 ← فهد 22/12: كشف فهد في الخيل نفسه مرة واحدة، والسابق سعد وحده", () => {
  const s = move(move(stable(), "saad", "2026-12-10"), "fahd");
  // فهد 9 + 10 أيام = 19 × 120 = 2,280، وسعد 12 يومًا = 1,440. المجموع 3,720.
  assert.deepEqual([owed(s), owed(s, "saad"), owed(s, ALL_OWNERS)], [2280, 1440, 3720]);
  assert.equal(ownerOutstanding(s, "fahd", DAY).due, 4740 + 2280);
  assert.equal(ownerOutstanding(s, "saad", DAY).due, 1440);
  assert.deepEqual(collectionStatements(s, DAY).filter((x) => x.horse.id === W).map((x) => [x.ownerName, x.due]), [["فهد", 2280], ["سعد", 1440]]);
  const mine = visibleState(s, owner("fahd"));
  assert.deepEqual(transferredStatements(mine, "fahd", DAY), [], "لا «خيل منتقل» لخيل رجع إليه");
  assert.equal(ownerMonthTotals(collectionStatements(mine, DAY), DAY).total, 7020);
  assert.match(text(form(s)), /المالك الحالي فهد · المتبقي 2,280\.00 ر\.س المالك السابق سعد · المتبقي 1,440\.00 ر\.س/);
  const paid = pay(s, staff, 1440, { payerId: "saad" });
  assert.deepEqual([owed(paid), owed(paid, "saad")], [2280, 0]);
});
test("14 (خصوصية): المالك الجديد لا يرى أي شيء عن السابق: لا في بياناته ولا في كشفه ولا قوائمه", () => {
  const s = pay(move(stable(), "saad"), staff, 520, { payerId: "fahd" }), mine = visibleState(s, owner("saad"));
  assert.doesNotMatch(JSON.stringify(mine), /fahd|فهد/);
  const html = text(renderToStaticMarkup(createElement(HorseAccount, { state: mine, horse: horse(mine), canPay: false, onPay: async () => {} })));
  assert.doesNotMatch(html, /فهد|المالك السابق|من الدافع|2,000\.00|2,520\.00/);
  assert.deepEqual(collectionStatements(mine, DAY).map((x) => [x.ownerName, x.due]), [["سعد", 1200]]);
  assert.equal(ownerOutstanding(mine, "saad", DAY).due, 1200);
});
test("14: مطابقة ثلاثة أشهر (نوفمبر–يناير): مجموع «سجل الملاك» = «المتبقي على الملاك» = كشوف الخيل بالهللة", () => {
  const s = pay(move(stable("2026-11-10"), "saad"), staff, 1000.25, { payerId: "fahd" });
  for (const day of ["2026-11-30", "2026-12-31", "2027-01-31"]) {
    const list = ["fahd", "saad", "nasser"].reduce((n, id) => n + cents(ownerOutstanding(s, id, day).due), 0);
    assert.equal(list, cents(ownerReceivablesToDate(s, day).outstanding), day);
    assert.equal(list, collectionStatements(s, day).reduce((n, x) => n + cents(x.due), 0), day);
  }
  // باليد في 31/12: وسام نوفمبر 21/30 = 2,170 + 434، وديسمبر 3,720؛ وغيمة 3,318 + 4,740؛ ناقص 1,000.25.
  assert.equal(ownerReceivablesToDate(s, "2026-12-31").outstanding, 2604 + 3720 + 3318 + 4740 - 1000.25);
});
