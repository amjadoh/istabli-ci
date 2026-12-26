// إسطبلي (D-148، أحكام مراجعة الدفعة): مالك يوم الوقوع ولو نُقل الخيل بلا مبلغ، وسعر يوم التنفيذ، واختيار المالك وشهر الاحتساب يحكم فيهما الخادم. المبالغ محسوبة باليد.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount, ownerViews } from "../functions/src/accounts";
import { careEntries } from "../functions/src/care-log";
import { financialSummary } from "../functions/src/finance";
import { expenseHasTransferShare, ownerOnDate } from "../functions/src/owner-transfer";

const TODAY = "2026-12-24";
mock.timers.enable({ apis: ["Date"], now: new Date(TODAY + "T09:00:00.000Z") });
const { HorseServicesPanel } = await import("../src/services-ui");
const { HorseFinancialPanel } = await import("../src/finance-ui");
const { OwnerToday } = await import("../src/owner-collection");
const { horseMonthBalance } = await import("../src/owner-statement");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "groom", role: "employee", displayName: "موظف" };
const eye = (ownerRecordId: string, role: "owner" | "viewer" = "owner"): Actor => ({ uid: "u_" + ownerRecordId, role, displayName: ownerRecordId, ownerRecordId });
const H = "najma_horse", DEC = { countedMonth: "2026-12" };
const HOOF = (price: number) => ({ kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price });
let seq = 0;
const run = (s: State, action: string, data: Record<string, any> = {}, id?: string, actor = admin, day = TODAY) =>
  applyCommand(s, actor, { action, ...(id ? { id } : {}), requestId: "review_" + ++seq, data } as any, day + "T09:00:00.000Z");
const horse = (extra: object = {}) => ({ name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-10-05", dueDate: "2026-10-05", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [], ...extra });
/** أكتوبر ونوفمبر مقفلان. خدمة «حدوة»: 85.75 من أكتوبر، و100.25 من 10 ديسمبر. */
function base(extra: object = {}, start = "2026-10-01"): State {
  let s: State = { ...emptyState(), owners: ["fahd:فهد", "saad:سعد", "omar:عمر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] })) as any,
    settings: [{ id: "main", accountingStartDate: start, inventoryPurchasesFromExpenses: true }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: horse(extra) } as any, "2026-10-05T09:00:00.000Z");
  s = applyCommand(s, admin, { action: "service.save", requestId: "hoof_service", data: HOOF(85.75) } as any, "2026-10-06T09:00:00.000Z");
  s = run(s, "finance.rollover", {}, undefined, admin, "2026-11-01");
  return run(s, "finance.rollover", {}, undefined, admin, "2026-12-01");
}
const vet = (extra: object = {}) => ({ name: "بيطري", cost: 400, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-11-10", ...extra });
const direct = (extra: object = {}) => vet({ name: "زيارة", chargedTo: "stable", paidBy: "owner_direct", cost: 0, ...extra });
const shoe = (extra: object = {}) => ({ serviceId: "hoof_service", horseId: H, date: "2026-11-10", quantity: 2, expectedUnitPrice: 85.75, ...extra });
const move = (s: State, ownerId: string, day: string, extra: object = {}) => run(s, "horse.save", horse({ boardingFee: s.horses[0].boardingFee, ownerId, ...extra }), H, admin, day);
const owed = (s: State, owner: string) => Math.round(horseAccount(s, s.horses[0], TODAY, "2026-12-31", owner).items.filter((x) => x.kind === "expense" || x.id.startsWith("service_charge_")).reduce((n, x) => n + x.amount, 0) * 100) / 100;
const log = (s: State) => (s.horses[0].careLog || []).map((x: any) => x.name);

test("2: نقل بلا مبلغ ثم نقل بهللة: 10 نوفمبر لفهد لا لسعد، والمنسي عليه، ورجوع الخيل لسعد لا يريه زيارة فهد", () => {
  let s = run(base({ boardingFee: 0 }), "expense.save", direct({ incurredAt: "2026-12-05" }), undefined, admin, "2026-12-05");
  s = move(s, "saad", "2026-12-10");
  s = run(s, "expense.save", vet({ name: "هللة", cost: 0.01, incurredAt: "2026-12-12" }), undefined, admin, "2026-12-12");
  s = move(s, "omar", "2026-12-16", { ownerTransfer: "keep" });
  assert.deepEqual(["2026-11-10", "2026-12-09", "2026-12-10", "2026-12-15", "2026-12-16"].map((d) => ownerOnDate(s, s.horses[0], d)?.id), ["fahd", "fahd", "saad", "saad", undefined]);
  // بلا مبلغ منسي: لا «مالك سابق عليه 0» لفهد، ولا أثر له عند عمر.
  assert.deepEqual(ownerViews(s, s.horses[0]).map((x) => x.id), ["omar", "saad"]);
  assert.doesNotMatch(JSON.stringify(visibleState(s, eye("omar"))), /فهد|"fahd"|سعد|"saad"/);
  const service = run(s, "service.record", shoe({ ...DEC, billedOwner: "previous" })), bill = run(s, "expense.save", vet({ ...DEC, billedOwner: "previous" }));
  assert.deepEqual(["fahd", "saad", "omar"].map((o) => owed(service, o)), [171.5, 0.01, 0]);
  assert.deepEqual(["fahd", "saad", "omar"].map((o) => owed(bill, o)), [400, 0.01, 0]);
  assert.doesNotMatch(JSON.stringify(visibleState(bill, eye("omar"))), /فهد|"fahd"/);
  // وفهد يقرأ ما عليه من سجل نشاطه.
  assert.equal((visibleState(bill, eye("fahd")).activities.find((x) => x.id === `${H}.transfer.fahd`) as any)?.outstanding, 400);
  const back = move(s, "saad", "2026-12-19", { ownerTransfer: "keep" });
  assert.deepEqual(log(back).filter((x: string) => x === "زيارة"), [], "زيارة 5 ديسمبر وقت فهد");
  assert.equal(careEntries(back, back.horses[0], false).some((x) => x.name === "زيارة"), true, "وتبقى للإدارة");
});
test("2: فترة تنفتح لمبلغ منسي لا تغيّر مواعيد المالك الحالي ولا مبالغه", () => {
  const s = move(base({ boardingFee: 0 }), "saad", "2026-12-10"), items = (x: State) => horseAccount(x, x.horses[0], TODAY).items.map((i) => [i.id, i.dueDate, i.amount]);
  const before = items(s), after = run(s, "service.record", shoe({ ...DEC, billedOwner: "previous" }));
  assert.deepEqual(items(after), before); assert.deepEqual([owed(after, "fahd"), owed(after, "saad")], [171.5, 0]);
});
test("4: الموظف لا ينقل مصروفًا مسجّلًا إلى شهر آخر بتاريخ أصلي، ولا يزيل تاريخه الأصلي (P-043)", () => {
  let s = run(base(), "expense.save", vet({ chargedTo: "stable", cost: 300, incurredAt: "2026-12-05" })); const id = s.expenses[0].id, same = (extra: object) => vet({ chargedTo: "stable", cost: 300, ...extra });
  assert.throws(() => run(s, "expense.save", same({ ...DEC, incurredAt: "2026-11-10" }), id, staff), /مبلغ|المصروف|الإسطبل/);
  assert.equal(run(s, "expense.save", same({ incurredAt: "2026-12-07" }), id, staff).expenses[0].incurredAt, "2026-12-07", "يوم آخر في شهره كما كان");
  s = run(base(), "expense.save", direct(DEC)); const visit = s.expenses[0];
  assert.throws(() => run(s, "expense.save", direct({ incurredAt: "2026-12-15" }), visit.id, staff), "من نوفمبر إلى ديسمبر");
  const renamed = run(s, "expense.save", direct({ name: "كشف", incurredAt: visit.incurredAt }), visit.id, staff).expenses[0];
  assert.deepEqual([renamed.name, renamed.originalDate], ["كشف", "2026-11-10"]);
  // P-044: فاتورته هو في يومها يعدّلها كلها.
  s = run(base(), "expense.save", vet({ incurredAt: "2026-12-05" }), undefined, staff);
  assert.equal(run(s, "expense.save", vet({ ...DEC }), s.expenses[0].id, staff).expenses[0].originalDate, "2026-11-10");
});
test("6: خدمة منسية بسعر الدليل يوم تنفيذها: 85.75 × 2 = 171.50 لا 200.50، والمعاينة هي المحفوظ", async () => {
  let s = run(base(), "service.save", HOOF(100.25), "hoof_service", admin, "2026-12-10");
  assert.throws(() => run(s, "service.record", shoe({ ...DEC, expectedUnitPrice: 100.25 })), /تغيّر سعر الخدمة/);
  const sums = (x: State) => ["2026-10", "2026-11", "2026-12"].map((m) => financialSummary(x, m, TODAY).services);
  assert.deepEqual(sums(run(s, "service.record", shoe(DEC))), [0, 0, 171.5]);
  // شهر مفتوح كذلك: 9 ديسمبر بالقديم، و10 ديسمبر بالجديد. وقبل أول سعر: أول سعر.
  for (const [date, price] of [["2026-12-09", 85.75], ["2026-12-10", 100.25], ["2026-12-24", 100.25]] as const) assert.equal(run(s, "service.record", shoe({ date, quantity: 1, expectedUnitPrice: price })).horses[0].serviceCharges[0].amount, price);
  assert.equal(run(s, "service.record", shoe({ ...DEC, date: "2026-10-05", quantity: 1 })).horses[0].serviceCharges[0].amount, 85.75);
  // بيوم الرياض: 21:30 بالتوقيت العالمي ليلة 14 هي 15 ديسمبر.
  const night = applyCommand(s, admin, { action: "service.save", id: "hoof_service", requestId: "review_night", data: HOOF(0) } as any, "2026-12-14T21:30:00.000Z");
  assert.equal(run(night, "service.record", shoe({ date: "2026-12-14", quantity: 1, expectedUnitPrice: 100.25 })).horses[0].serviceCharges[0].amount, 100.25);
  assert.equal(run(night, "service.record", shoe({ date: "2026-12-15", quantity: 1, expectedUnitPrice: 0 })).horses[0].serviceCharges[0].amount, 0, "الصفر سعر");
  // سعر الخيل الخاص أول.
  const own = structuredClone(s); own.horses[0].services = [{ serviceId: "hoof_service", name: "حدوة", billing: "per_use", unit: "time", history: [{ month: "2026-11", price: 90 }] }] as any;
  assert.equal(run(own, "service.record", shoe({ ...DEC, expectedUnitPrice: 90 })).horses[0].serviceCharges[0].amount, 180);
  const props: any = { state: s, horse: s.horses[0], actor: admin, act: async (action: string, id: string | undefined, data: any) => { s = run(s, action, data, id); props.state = s; props.horse = s.horses[0]; return true; } };
  const page = screen(HorseServicesPanel, props); await page.press("تسجيل خدمة حسب عدد المرات"); await page.fill(/^التاريخ/, "2026-11-10"); await page.fill(/^الكمية/, "2");
  assert.match(page.text(), /171\.50/); await page.press("تسجيل"); assert.equal(s.horses[0].serviceCharges[0].amount, 171.5);
});
const ASK = /يُختار المالك|اختر المالك/;
test("7: نُقل الخيل والنموذج مفتوح: بلا اختيار يُرفض برسالة تطلبه، وتعديل قديم لم يتغيّر تاريخه يبقى", () => {
  const plain = base(), s = move(plain, "saad", "2026-12-10", { ownerTransfer: "keep" });
  for (const [action, data] of [["expense.save", vet(DEC)], ["expense.save", vet({ ...DEC, billedOwner: "" })], ["expense.save", vet({ incurredAt: "2026-12-04" })], ["service.record", shoe(DEC)], ["service.record", shoe({ date: "2026-12-04" })]] as const) assert.throws(() => run(s, action, data), ASK);
  // مصروف الإسطبل، وما دفعه المالك مباشرة، وتاريخ بعد النقل: بلا سؤال.
  for (const data of [vet({ ...DEC, chargedTo: "stable" }), direct(DEC), vet({ incurredAt: "2026-12-10" })]) assert.equal(run(s, "expense.save", data).expenses.length, 1);
  // سجل سابق بلا اختيار: تعديل الاسم يبقى، وتغيير التاريخ أو إضافة خيل يُسأل عنه.
  let old = run(s, "expense.save", { ...vet(DEC), billedOwner: "current" }); const e = old.expenses[0];
  assert.equal(run(old, "expense.save", vet({ name: "كشف", incurredAt: e.incurredAt }), e.id).expenses[0].name, "كشف");
  assert.throws(() => run(old, "expense.save", vet({ ...DEC, incurredAt: "2026-11-11" }), e.id), ASK);
  // مصروف له حصة نقل محفوظة لا يُسأل عنه (G-10): تغيير تاريخه كما كان.
  const shared = move(run(plain, "expense.save", vet({ incurredAt: "2026-12-03" }), undefined, admin, "2026-12-03"), "saad", "2026-12-10", { ownerTransfer: "keep" });
  assert.equal(expenseHasTransferShare(shared, shared.expenses[0].id), true);
  assert.equal(run(shared, "expense.save", vet({ incurredAt: "2026-12-04" }), shared.expenses[0].id).expenses[0].incurredAt, "2026-12-04");
});
test("8: شهر الاحتساب المعروض يُقارن دائمًا، ولو فُتح الشهر من جلسة ثانية", () => {
  const s = run(base(), "finance.reopen", { month: "2026-11", reason: "تصحيح" });
  for (const [action, data] of [["expense.save", vet(DEC)], ["service.record", shoe(DEC)]] as const) {
    assert.throws(() => run(s, action, data), /تغيّر شهر الاحتساب/);
    assert.equal(run(s, action, { ...data, countedMonth: "2026-11" }).horses.length, 1); assert.equal(run(s, action, { ...data, countedMonth: undefined }).horses.length, 1);
  }
});
test("10: مصروف لمرة واحدة قبل بداية الحسابات مرفوض ولو كان شهره مفتوحًا، وسجل قديم لم يتغيّر تاريخه يتعدّل", () => {
  let s = base({}, "2026-11-01"); s = run(s, "finance.reopen", { month: "2026-10", reason: "تصحيح" });
  for (const data of [vet({ incurredAt: "2026-10-25" }), direct({ incurredAt: "2026-10-25" }), vet({ chargedTo: "stable", incurredAt: "2026-09-20" })]) assert.throws(() => run(s, "expense.save", data), /التاريخ قبل بداية الحسابات/);
  const saved = run(s, "expense.save", vet({ incurredAt: "2026-12-03" })), id = saved.expenses[0].id;
  assert.throws(() => run(saved, "expense.save", vet({ incurredAt: "2026-10-25" }), id), /التاريخ قبل بداية الحسابات/);
  const legacy = structuredClone(saved); legacy.expenses[0].incurredAt = "2026-10-25";
  assert.equal(run(legacy, "expense.save", vet({ name: "كشف", incurredAt: "2026-10-25" }), id).expenses[0].name, "كشف");
});
test("1: مالك الخيل ووكيله يريان في بطاقة الخدمات بنودهما وحدها، والإدارة كل شيء", async () => {
  // خدمة 20 نوفمبر على فهد (بقيت عليه)، ومنسية على السابق، ومنسية على الحالي، وخدمة سعد.
  let s = run(base(), "service.record", shoe({ date: "2026-12-02", quantity: 1, notes: "ملاحظة فهد" }), undefined, admin, "2026-12-02");
  s = run(s, "service.record", shoe({ date: "2026-12-03", quantity: 3 }), undefined, admin, "2026-12-03"); s = run(s, "service.record.cancel", { chargeId: s.horses[0].serviceCharges.at(-1).id, reason: "سبب قديم" }, H, admin, "2026-12-03");
  s = move(s, "saad", "2026-12-10", { ownerTransfer: "keep" });
  s = run(s, "service.record", shoe({ ...DEC, quantity: 2, billedOwner: "previous" })); s = run(s, "service.record", shoe({ date: "2026-12-20", quantity: 4 }));
  const text = (actor: Actor) => screen(HorseServicesPanel, { state: visibleState(s, actor), horse: visibleState(s, actor).horses[0], actor, act: async () => true }).text();
  for (const actor of [eye("saad"), eye("saad", "viewer")]) { assert.match(text(actor), /343\.00/); assert.doesNotMatch(text(actor), /85\.75|171\.50|257\.25|10\/11|سبب قديم/); }
  assert.match(text(admin), /85\.75.*|171\.50/); for (const x of [/171\.50/, /سبب قديم/, /10\/11/]) assert.match(text(admin), x);
  // «خدمات اليوم» عند المالك: ما سُجّل اليوم على السابق ليس خدمة اليوم.
  assert.doesNotMatch(screen(OwnerToday, { state: visibleState(s, eye("saad")), ownerId: "saad", day: TODAY, onServices: () => {} }).text(), /حدوة/);
  // نقل «ينتقل»: ما لم يُسدد صار على سعد، فيراه.
  const taken = move(run(base(), "service.record", shoe({ date: "2026-12-02", quantity: 1 }), undefined, admin, "2026-12-02"), "saad", "2026-12-10", { ownerTransfer: "move" });
  assert.match(screen(HorseServicesPanel, { state: visibleState(taken, eye("saad")), horse: taken.horses[0], actor: eye("saad"), act: async () => true }).text(), /85\.75/);
});
test("العطل 104: بطاقة الخيل عند مالكه الجديد بأرقام كشفه هو، وعند الإدارة دخل الخيل كله", () => {
  // نوفمبر وديسمبر 1,000 لكل شهر. ديسمبر حتى النقل (9 من 31 يومًا) على فهد: 290.32، والباقي 709.68 على سعد. ومنسي على فهد: خدمة 171.50 وعلاج 400. وخدمة سعد 85.75 × 4 = 343.
  let s = move(base({ billingPolicy: "per_day" }), "saad", "2026-12-10", { ownerTransfer: "keep", billingPolicy: "per_day" });
  s = run(s, "service.record", shoe({ ...DEC, billedOwner: "previous" })); s = run(s, "expense.save", vet({ ...DEC, billedOwner: "previous" }));
  s = run(s, "service.record", shoe({ date: "2026-12-20", quantity: 4 }));
  const card = (actor: Actor, staff: boolean) => { const v = visibleState(s, actor); return screen(HorseFinancialPanel, { state: v, horse: v.horses[0], month: "2026-12", staff, mine: true }).text(); };
  for (const actor of [eye("saad"), eye("saad", "viewer")]) {
    assert.match(card(actor, false), /709\.68/); assert.match(card(actor, false), /343\.00/); assert.doesNotMatch(card(actor, false), /1,000\.00|514\.50|171\.50|400\.00/);
  }
  assert.match(card(admin, true), /1,000\.00/); assert.match(card(admin, true), /514\.50/);
});
test("19: آخر ستين زيارة بتاريخها ثم وقت تسجيلها، ولا يُكتب وقت التسجيل في السجل", () => {
  const visit = (id: string, createdAt: string) => ({ id, name: id, frequency: "once", allocationScope: "selected", horseIds: ["h"], expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", incurredAt: "2026-12-10", createdAt });
  const s: any = { ownerPeriods: [], expenses: [...Array.from({ length: 60 }, (_, i) => visit("z" + String(i).padStart(2, "0"), `2026-12-10T09:${String(i).padStart(2, "0")}:00.000Z`)), visit("a_last", "2026-12-10T12:00:00.000Z")] };
  const seen = careEntries(s, { id: "h", ownerId: "fahd" }, true);
  assert.deepEqual([seen.length, seen[0].id, seen.some((x) => x.id === "z00")], [60, "a_last", false]); assert.deepEqual(Object.keys(seen[0]).sort(), ["by", "date", "id", "name"]);
});
test("مقدّمة المالك السابق في بطاقة الشهر حتى نهايته: 2,200 − 2,000 = 200 في نوفمبر المعاد فتحه، و140 بعد علاج ديسمبر", () => {
  const books = { ...emptyState(), owners: ["fahd:فهد", "saad:سعد"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] })) as any,
    settings: [{ id: "main", accountingStartDate: "2026-10-01", inventoryPurchasesFromExpenses: true }] as any } as State;
  let s = applyCommand(books, admin, { action: "horse.save", requestId: H, data: horse() } as any, "2026-10-05T09:00:00.000Z");
  s = run(s, "finance.rollover", {}, undefined, admin, "2026-11-01");
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 2200, paidAt: "2026-11-10", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, H, admin, "2026-11-10");
  s = move(s, "saad", "2026-11-20", { ownerTransfer: "keep", dueDate: s.horses[0].dueDate });
  s = run(s, "finance.rollover", {}, undefined, admin, "2026-12-01");
  s = run(s, "expense.save", vet({ ...DEC, cost: 60, billedOwner: "previous" }));
  const credit = (x: State, month: string) => { const c = horseMonthBalance(x, x.horses[0], month, TODAY, "fahd"); return [c.total, c.later, c.credit]; };
  const closed = credit(s, "2026-11"), open = run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" });
  assert.deepEqual([closed, credit(open, "2026-11"), credit(open, "2026-12")], [[0, 0, 200], [0, 0, 200], [0, 0, 140]]);
  assert.equal(horseAccount(open, open.horses[0], TODAY, undefined, "fahd").credit, 140, "وكشفه كله حتى اليوم");
});
