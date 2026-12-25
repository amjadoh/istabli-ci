// إسطبلي (الجولة ٢٧، الإصلاحات بعد المراجعة المستقلة، الخادم): البنود المفتوحة ١ و٥ و٩ في dl/r27-review.md.
// كل رقم بالهللة، واليوم ٣٠ نوفمبر ٢٠٢٦.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { accountingStart } from "../functions/src/accounting-boundary";
import { needs } from "../functions/src/operate-needs";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const owner: Actor = { uid: "u_owner", role: "owner", displayName: "مالك", ownerRecordId: "o" };
const TODAY = "2026-11-30", NOW = "2026-11-30T09:00:00Z";
let seq = 0;
const rid = () => "r27f_" + String(++seq).padStart(4, "0");
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id?: string, now = NOW) =>
  applyCommand(s, a, { action, id, data, requestId: rid() }, now);
const setup = { boardingDueTiming: "end", boardingBasis: "full_month" };

function addHorse(s: State, entryDate: string, dueDate: string, extra: Record<string, unknown> = {}, now = NOW) {
  if (!s.owners.length) s.owners = [{ id: "o", displayName: "مالك" }];
  const id = "r27f_h" + ++seq;
  const next = applyCommand(s, admin, { action: "horse.save", requestId: id, data: {
    name: "خيل " + seq, ownerId: "o", status: "boarding", entryDate, dueDate, boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra } }, now);
  return { s: next, h: next.horses.find((x) => x.id === id)! };
}
const boardingTotal = (s: State) => Math.round(s.horses.flatMap((h) => horseAccount(s, h, TODAY).items)
  .filter((x) => x.kind === "boarding").reduce((n, x) => n + x.amount * 100, 0)) / 100;

// ── البند ١: تقديم «بداية الحسابات» لا يُسقط شهر إيواء محسوبًا (إلى أن يقرر أمجد ق-5) ──────────────

test("البند ١: تقديم بداية الحسابات بعد أشهر إيواء محسوبة يُرفض حتى بلا دفعات ولا أشهر مقفلة، والإرجاع حر", () => {
  let s = run(emptyState(), admin, "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  ({ s } = addHorse(s, "2026-09-01", "2026-09-01", { openingAmount: "" }));
  // الكشف قبل: سبتمبر وأكتوبر ونوفمبر = 3,000.
  assert.equal(boardingTotal(s), 3000);
  // قبل الإصلاح كان التقديم إلى نوفمبر يُقبل، فيسقط إيواء سبتمبر وأكتوبر (2,000) من الكشف بصمت.
  // إسطبلي (الجولة ٣١، Cx٩، حكم المدير): حين يجتمع إيواء محسوب ومتبقٍ يُسقطه التقديم، الرسالة تذكر الخيل والمبلغ المتبقي كاملًا
  // (كانت الرسالة العامة «حُسبت رسوم إيواء…»). الرفض نفسه باقٍ، والرسالة العامة تبقى لإيواء مسدد (اختبار الرسالة أدناه).
  assert.throws(() => run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-11" }),
    // إسطبلي (الجولة ٣٢، N-11): المبلغ في رسالة الخادم بفاصل الآلاف (كان: 2000.00).
    /تقديم بداية الحسابات إلى هذا الشهر يُسقط من كشف «.+» مبلغًا متبقيًا 2,000\.00 ر\.س؛ اختر شهرًا أبكر$/);
  // إسطبلي (الجولة ٣٢، N-11): المبلغ في رسالة الخادم بفاصل الآلاف (كان: 2000.00).
  assert.throws(() => run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-10" }), /مبلغًا متبقيًا 1,000\.00 ر\.س/);
  assert.equal(accountingStart(s), "2026-09-01");
  assert.equal(boardingTotal(s), 3000);
  // الإرجاع مسموح، ولا يغيّر ما حُسب.
  s = run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-06" });
  assert.equal(accountingStart(s), "2026-06-01");
  assert.equal(boardingTotal(s), 3000);
  // والعودة إلى سبتمبر (أول شهر محسوب) مسموحة، لأنها لا تُسقط شيئًا.
  s = run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  assert.equal(accountingStart(s), "2026-09-01");
  assert.equal(boardingTotal(s), 3000);
});

test("البند ١: أول بداية للحسابات لإسطبل قديم: تُقبل من أول شهر محسوب، وتُرفض بعده", () => {
  let { s } = addHorse(emptyState(), "2026-08-10", "2026-08-10");
  assert.equal(boardingTotal(s), 4000);
  // إسطبلي (الجولة ٣١، Cx٩، حكم المدير): حين يجتمع إيواء محسوب ومتبقٍ يُسقطه التقديم، الرسالة تذكر الخيل والمبلغ المتبقي كاملًا
  // (كانت الرسالة العامة «حُسبت رسوم إيواء…»). الرفض نفسه باقٍ، والرسالة العامة تبقى لإيواء مسدد (اختبار الرسالة أدناه).
  // إسطبلي (الجولة ٣٢، N-11): المبلغ في رسالة الخادم بفاصل الآلاف (كان: 2000.00).
  assert.throws(() => run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-11" }), /مبلغًا متبقيًا 3,000\.00 ر\.س/);
  assert.equal(accountingStart(s), "");
  s = run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-08" });
  assert.equal(accountingStart(s), "2026-08-01");
  assert.equal(boardingTotal(s), 4000);
});

test("البند ١: إسطبل بلا إيواء محسوب قبل الشهر الجديد يقدّم البداية بحرية (خيل ملك الإسطبل، وخيل يبدأ احتسابه لاحقًا)", () => {
  let s = run(emptyState(), admin, "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  ({ s } = addHorse(s, "2026-09-05", "", { status: "private" }));
  ({ s } = addHorse(s, "2026-09-05", "2026-11-01"));
  s = run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-11" });
  assert.equal(accountingStart(s), "2026-11-01");
});

test("البند ١: الرسالة مترجمة، و«جهّز إسطبلك» يقرأ الخيل ودفعات الزوار في معاملته", () => {
  const message = "حُسبت رسوم إيواء على خيل قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول شهر إيواء محسوب";
  assert.equal(serverMessageKey(message), "accountingStartAfterBoarding");
  assert.equal(serverMessage(serverMessageKey(message), "en"),
    "Boarding fees are charged on horses before this month. Accounts cannot start after the first charged boarding month.");
  for (const name of ["settings", "income", "expensePayments", "financialPeriods", "horses", "visitorAccounts"] as const)
    assert.ok(needs["stable.setup"].includes(name), name);
});

// ── البند ٩: دفعات الزوار، وأقصى «رصيد سابق» ─────────────────────────────────────────────

test("البند ٩: دفعة زائر قبل الشهر الجديد تمنع تقديم بداية الحسابات (كانت تختفي من «الدفعات المستلمة»)", () => {
  let s = run(emptyState(), admin, "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  s.visitorAccounts = [{ id: "v1", visitorId: "v1", payments: [{ id: "p1", amount: 150, method: "cash", paidAt: "2026-09-20" }] }];
  assert.throws(() => run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-10" }),
    /سُجّلت دفعات قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول دفعة مسجلة/);
  // الدفعة الملغاة لا تمنع.
  s.visitorAccounts[0].payments[0].void = true;
  s = run(s, admin, "stable.setup", { ...setup, accountingStartMonth: "2026-10" });
  assert.equal(accountingStart(s), "2026-10-01");
});

test("البند ٩: أقصى «رصيد سابق» مليون ريال، كأقصى الدفعة", () => {
  const ok = addHorse(emptyState(), "2024-11-15", "2026-11-01", { openingAmount: "1000000" });
  assert.equal(ok.h.openingBalance.amount, 1000000);
  // كان أقصاه مليار ريال، فلا يُسدَّد بدفعة واحدة (الدفعة بين هللة ومليون ريال).
  assert.throws(() => addHorse(emptyState(), "2024-11-15", "2026-11-01", { openingAmount: "1000000.01" }), /قيمة الرصيد السابق غير صحيحة/);
  assert.throws(() => addHorse(emptyState(), "2024-11-15", "2026-11-01", { openingAmount: 1e9 }), /قيمة الرصيد السابق غير صحيحة/);
});

// ── البند ٥: طلب بلا موعد في إسطبل صار «يختاره مالك الخيل» ───────────────────────────────

function oldRequest() {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  // قُدّم الطلب قبل تجهيز الإسطبل، فلا موعد فيه.
  s = run(s, owner, "request.create", { horseName: "قديم", age: "4", requestType: "boarding" });
  const id = s.registrationRequests.at(-1)!.id;
  assert.equal(s.registrationRequests.at(-1)!.paymentTiming, undefined);
  s = run(s, admin, "stable.setup", { boardingDueTiming: "owner_choice", boardingBasis: "full_month" });
  return { s, id };
}

test("البند ٥: مالك الإسطبل يحدد الموعد في العرض صراحة، والعرض والخيل يحملانه", () => {
  const { s, id } = oldRequest();
  // قبل الإصلاح: العرض بلا موعد، والخيل يأخذ «آخر كل شهر» بصمت.
  assert.throws(() => run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000 }, id),
    /اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر/);
  assert.throws(() => run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000, paymentTiming: "owner_choice" }, id),
    /اختر موعد استحقاق رسوم الإيواء/);
  let next = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000, paymentTiming: "start" }, id);
  assert.equal(next.registrationRequests.at(-1)!.paymentTiming, "start");
  next = run(next, owner, "request.accept", { expectedOffer: 1, expectedDay: TODAY }, id);
  assert.equal(next.horses.at(-1)!.paymentTiming, "start");
  // الرفض لا يحتاج موعدًا.
  const rejected = run(s, admin, "request.review", { status: "rejected" }, id);
  assert.equal(rejected.registrationRequests.at(-1)!.status, "rejected");
});

test("البند ٥: الطلب الذي اختار صاحبه موعدًا لا يغيّره مالك الإسطبل، والموعد الثابت يبقى كما كان", () => {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s = run(s, admin, "stable.setup", { boardingDueTiming: "owner_choice", boardingBasis: "full_month" });
  s = run(s, owner, "request.create", { horseName: "جديد", age: "4", requestType: "boarding", paymentTiming: "end" });
  const id = s.registrationRequests.at(-1)!.id;
  const next = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000, paymentTiming: "start" }, id);
  assert.equal(next.registrationRequests.at(-1)!.paymentTiming, "end");
  const fixed = oldRequest();
  const fixedStable = run(fixed.s, admin, "stable.setup", { boardingDueTiming: "start", boardingBasis: "full_month" });
  assert.equal(run(fixedStable, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000 }, fixed.id)
    .registrationRequests.at(-1)!.paymentTiming, "start");
});
