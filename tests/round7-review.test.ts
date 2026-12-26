// إسطبلي (مراجعة الجولة السابعة، D-132): ملاحظات المراجع الخارجي 1 إلى 6 بأرقامه نفسها، وفحص الجوال في «حسابي» والأعضاء.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { operationalFollowUp } from "../functions/src/follow-up";
import { ownerChangeWarning } from "../src/billing-start";
import { permissionServer, SID } from "./permission-server";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const H = "review_horse", d = (n: number) => "2026-12-" + String(n).padStart(2, "0"), cents = (n: number) => Math.round(n * 100);
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id: string | null = H, who = admin) =>
  applyCommand(s, who, { action, ...(id ? { id } : {}), requestId: "r7r_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
function horse({ fee = 3100, policy = "per_day", timing = "start" } = {}): State {
  const s: State = { ...emptyState(), owners: [{ id: "a", displayName: "أحمد" }, { id: "b", displayName: "بدر" }, { id: "c", displayName: "جابر" }] as any };
  return applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "a", status: "boarding", entryDate: d(1), dueDate: d(1), boardingFee: fee, billingPolicy: policy, paymentTiming: timing, feeding: [] } }, d(1) + "T06:00:00Z");
}
const save = (s: State, day: string, data: any = {}) => {
  const h = s.horses[0];
  return run(s, "horse.save", { name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...data }, day);
};
const move = (s: State, ownerId: string, day: string, ownerTransfer: string) => save(s, day, { ownerId, ownerTransfer });
const pay = (s: State, amount: number, day: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) }, day);
const dues = (s: State, day: string, owner?: string) => horseAccount(s, s.horses[0], day, undefined, owner).items.map((x) => [x.amount, x.dueDate]);
const charged = (s: State, day: string, owner?: string) => horseAccount(s, s.horses[0], day, undefined, owner).charged;
const says = (s: State, values: any, day: string) => ownerChangeWarning(s, { ...s.horses[0], ...values }, day, "admin").replace(/[\u2066-\u2069]/g, "");
/** كما يراه المالك الحالي من وثيقة خيله، بلا فترات الملاك. */
const mine = (s: State, day: string) => dues(visibleState(s, { uid: "u", role: "owner", displayName: "م", ownerRecordId: String(s.horses[0].ownerId) }), day);

test("1: تصحيح بداية الاحتساب بين نقلين: 1,000 + 900 + 1,100 = 3,000 (كانت 4,000)", () => {
  let s = move(horse(), "b", d(11), "keep");
  s = move(save(s, d(12), { entryDate: d(2), dueDate: d(2) }), "c", d(21), "keep");
  assert.equal(charged(s, d(21), ALL_OWNERS), 3000);
  assert.deepEqual(["a", "b", "c"].map((o) => charged(s, d(21), o)), [1000, 900, 1100]);
  assert.deepEqual(mine(s, d(21)), dues(s, d(21)));
});
test("1: ومثله برجوع الخيل لأول مالك، وبموضع المقدّم", () => {
  // أ 10 أيام = 1,000، ثم التصحيح إلى 2/12، ب 11–20 = 900، ورجع إلى أ 21–31 = 1,100.
  let s = move(save(move(horse(), "b", d(11), "keep"), d(12), { entryDate: d(2), dueDate: d(2) }), "a", d(21), "keep");
  assert.deepEqual([charged(s, d(21), "a"), charged(s, d(21), "b"), charged(s, d(21), ALL_OWNERS)], [2100, 900, 3000]);
  assert.deepEqual(mine(s, d(21)), dues(s, d(21)));
  // ثم إلى ج 26: لأ حصته المحفوظة 1,000 و5 أيام 500، ولج 600.
  s = move(s, "c", d(26), "keep");
  assert.deepEqual(["a", "b", "c"].map((o) => charged(s, d(26), o)), [1500, 900, 600]);
});
test("2: ب سدّد الـ100 الأقدم ثم نقل إلى ج: الـ900 كلها موعدها 22/12 (كانت 100 منها 1/12)", () => {
  let s = move(pay(horse(), 3000, d(2)), "b", d(22), "move");
  assert.deepEqual(dues(s, d(22)), [[100, d(1)], [900, d(22)]]);
  s = pay(s, 100, d(23));
  const text = says(s, { ownerId: "c", ownerTransfer: "move" }, d(25));
  s = move(s, "c", d(25), "move");
  assert.deepEqual([dues(s, d(25)), mine(s, d(25))], [[[900, d(22)]], [[900, d(22)]]]);
  assert.match(text, /ينتقل إلى جابر: المتبقي على هذا الخيل 900\.00 ر\.س/);
  // «يبقى»: لب أيامه الثلاثة 300 (الأقدم موعدًا أولًا)، ولج 700 من يومه.
  const kept = move(move(pay(horse(), 3000, d(2)), "b", d(22), "move"), "c", d(25), "keep");
  assert.deepEqual([dues(kept, d(25), "b"), dues(kept, d(25))], [[[100, d(1)], [200, d(22)]], [[700, d(25)]]]);
});
test("3: النقل مع رفع الرسوم من ديسمبر في الحفظ نفسه: يعرض 1,500.00 وهو ما يصير على الجديد (كان 1,000.00)", () => {
  const s = horse({ fee: 1000, policy: "full_month", timing: "end" }), edit = { ownerId: "b", ownerTransfer: "move", boardingFee: 1500, feeFromMonth: "2026-12" };
  assert.match(says(s, edit, d(20)), /المتبقي على هذا الخيل 1,500\.00 ر\.س/);
  assert.equal(charged(save(s, d(20), edit), d(20)), 1500);
  // الرسوم من الشهر القادم، ونموذج لا يُحفظ بعد (اسم فارغ): 1,000.
  assert.match(says(s, { ...edit, feeFromMonth: "2027-01" }, d(20)), /1,000\.00/);
  assert.match(says(s, { ...edit, boardingFee: 1000, name: "" }, d(20)), /1,000\.00/);
  // «يبقى» كذلك من الحفظ نفسه.
  assert.match(says(s, { ...edit, ownerTransfer: "keep" }, d(20)), new RegExp(`المتبقي ${horseAccount(save(s, d(20), { ...edit, ownerTransfer: "keep" }), save(s, d(20), { ...edit, ownerTransfer: "keep" }).horses[0], d(20), undefined, "a").outstanding === 1500 ? "1,500" : "1,000"}\\.00`));
});
test("4: رجوع الخيل لمالك له دفعة مقدّمة 1,000: السؤال يذكر ما تغطيه والمتبقي 0.00", () => {
  const s = move(pay(horse(), 3100, d(2)), "b", d(22), "move"), text = says(s, { ownerId: "a", ownerTransfer: "move" }, d(25));
  assert.match(text, /ينتقل إلى أحمد: المتبقي على هذا الخيل 1,000\.00 ر\.س/);
  assert.match(text, /وتغطي الدفعة المقدّمة لدى أحمد على هذا الخيل 1,000\.00 ر\.س من ذلك، والمتبقي عليه 0\.00 ر\.س/);
  const back = move(s, "a", d(25), "move"), a = horseAccount(back, back.horses[0], d(25));
  assert.deepEqual([a.outstanding, a.credit], [0, 0]);
  assert.doesNotMatch(says(s, { ownerId: "c", ownerTransfer: "move" }, d(25)), /وتغطي/);
});
test("5: خطة علف قديمة 500 لم تدخل تقرير الشهر المقفل: تُلغى، وإيجار دخله يُمنع", () => {
  const s: State = { ...emptyState(), settings: [{ id: "main", accountingStartDate: d(1), inventoryPurchasesFromExpenses: true }] as any };
  const plan = { id: "plan_feed", name: "برسيم", cost: 500, frequency: "monthly", startMonth: "2026-12", expenseKind: "feed_purchase", mealTypeId: "m", horseIds: [], allocations: {}, chargedTo: "stable", createdAt: d(1) + "T08:00:00Z" } as unknown as Row;
  const rent = { ...plan, id: "plan_rent", name: "إيجار", expenseKind: "operating", mealTypeId: undefined } as unknown as Row;
  s.expenses = [plan, rent]; s.mealTypes = [{ id: "m", name: "برسيم", unit: "كيس", currentStock: 0, pricePerUnit: 10 }] as any;
  s.expensePayments = [plan, rent].map((e) => ({ id: "pay_" + e.id, expenseId: e.id, expenseName: e.name, amount: 500, period: "2026-12", paidAt: d(5), status: "void", voidReason: "خطأ" })) as any;
  const closed = run(run(s, "finance.rollover", {}, d(20), null), "finance.rollover", {}, "2027-01-05", null);
  assert.ok(closed.financialPeriods.find((p) => p.id === "2026-12")?.closed, "ديسمبر مقفل");
  assert.deepEqual(run(closed, "expense.delete", {}, "2027-01-05", "plan_feed").expenses.map((e) => e.id), ["plan_rent"]);
  assert.throws(() => run(closed, "expense.delete", {}, "2027-01-05", "plan_rent"), /محسوب في شهر مقفل/);
});
test("6: صنف دخله 10 هدية و10 بسعر 5: ليس مجانيًا، فيبقى تنبيه سعره؛ وكله هدية لا يُطلب سعره", () => {
  let s = run(emptyState(), "meal.save", { name: "ملح لعق", unit: "قطعة", minThreshold: 0, itemKind: "supply" }, d(1), null);
  const id = s.mealTypes[0].id, asks = (x: State) => operationalFollowUp(x, d(2)).observations.some((o) => o.code === "feed_price_missing");
  s = run(s, "stock.move", { type: "add", amount: 10, costMode: "none", reason: "هدية" }, d(2), id);
  assert.equal(asks(s), false);
  assert.equal(asks(run(s, "stock.move", { type: "add", amount: 10, costMode: "price", unitPrice: 5, reason: "شراء" }, d(2), id)), true);
});
test("الجوال: «حسابي» يرفض «12ab» لكل فئة، ورقم قديم لم يتغيّر لا يمنع تعديل الاسم", () => {
  for (const role of ["admin", "employee", "owner", "viewer", "visitor"] as const) {
    const who = { uid: "u1", role, displayName: "سالم", ownerRecordId: role === "viewer" ? "a" : undefined } as Actor;
    const s: State = { ...emptyState(), owners: [{ id: "a", displayName: "أحمد" }] as any, users: [{ id: "u1", role, displayName: "سالم", phoneNumber: "34cd" }] as any };
    assert.throws(() => run(s, "profile.save", { displayName: "سالم", phoneNumber: "12ab" }, d(2), null, who), /رقم الجوال غير صحيح/, role);
    assert.equal(run(s, "profile.save", { displayName: "سالم علي", phoneNumber: "34cd" }, d(2), null, who).users[0].displayName, "سالم علي", role);
    assert.equal(run(s, "profile.save", { displayName: "سالم", phoneNumber: "٠٥٥٥٠٠٠٠٠١" }, d(2), null, who).users[0].phoneNumber, "0555000001", role);
  }
});
test("الجوال: تعديل العضو يرفض «12ab» في الخادم بلا كتابة، ورقمه القديم والغائب والفارغ يُقبل", async (t) => {
  const server = await permissionServer(t as any), member = `stables/${SID}/users/employee2`;
  const update = (data: any) => server.call("primary", "manageMember", { action: "update", id: "employee2", data: { role: "employee", displayName: "سالم", ...data } });
  server.load(emptyState());
  server.rows.set(member, { ...server.rows.get(member), phoneNumber: "34cd" });
  const before = server.dump();
  await assert.rejects(update({ phoneNumber: "12ab" }), /رقم الجوال غير صحيح/);
  assert.equal(server.dump(), before);
  await update({ phoneNumber: "34cd" }); await update({});
  assert.equal(server.rows.get(member)!.phoneNumber, "34cd");
  await update({ phoneNumber: "٠٥٥٥٠٠٠٠٠١" });
  assert.equal(server.rows.get(member)!.phoneNumber, "0555000001");
  await update({ phoneNumber: "" });
  assert.equal(server.rows.get(member)!.phoneNumber, "");
});
