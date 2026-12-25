// إسطبلي (الجولة ٣٠، ق-5، قرار أمجد ٢ ديسمبر، approved-decisions.md:131): نقل «بداية الحسابات».
// إرجاعها مسموح دائمًا مع بيان ما يصير متأخرًا على كل مالك قبل الحفظ، وتقديمها إلى ما بعد أول دفعة مسجلة ممنوع برسالة
// تقول السبب. والمعاينة في «جهّز إسطبلك» هي الدالة نفسها التي يفرضها الخادم.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { accountingStart } from "../functions/src/accounting-boundary";
import { ACCOUNTING_START_AFTER_PAYMENT, accountingStartProblem, accountingStartShift, recordedPaymentDays } from "../functions/src/accounting-start-shift";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const TODAY = "2026-12-02", NOW = "2026-12-02T09:00:00Z";
const setup = { boardingDueTiming: "end", boardingBasis: "full_month" };
let seq = 0;
const run = (s: State, action: string, data: Record<string, unknown>, id?: string) =>
  applyCommand(s, admin, { action, id, data, requestId: "r30_q5_" + ++seq }, NOW);
const late = (s: State, ownerId: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .flatMap((h) => horseAccount(s, h, TODAY).items).filter((x) => x.dueDate < TODAY).reduce((n, x) => n + x.remaining * 100, 0)) / 100;

/** بداية الحسابات أكتوبر. «برق» (فهد) سُجّل قديمًا من أغسطس، فالحساب يقرؤه من أكتوبر. «نجمة» (سعد) دخلت أكتوبر. */
function stable(): State {
  let s = run(emptyState(), "stable.setup", { ...setup, accountingStartMonth: "2026-10" });
  s = structuredClone(s);
  s.owners = [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }];
  const horse = (id: string, name: string, ownerId: string, ownerName: string, since: string) => ({ id, name, ownerId, ownerName, status: "boarding",
    entryDate: since, dueDate: since, boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [],
    boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }] });
  s.horses = [horse("barq", "برق", "fahad", "فهد", "2026-08-01"), horse("najmah", "نجمة", "saad", "سعد", "2026-10-01")];
  return s;
}

test("ق-5: إرجاع بداية الحسابات يبيّن قبل الحفظ كم يصير متأخرًا على كل مالك، ثم يُحفظ والأرقام نفسها", () => {
  const s = stable();
  assert.equal(late(s, "fahad"), 2000, "أكتوبر ونوفمبر");
  const shift = accountingStartShift(s, "2026-08", TODAY);
  // إسطبلي (مراجعة الجولة ٣٠، ن-7): وفي النتيجة أشهر التقارير التي تزيد إيراداتها (أغسطس وسبتمبر، قبل البداية القديمة أكتوبر).
  assert.deepEqual(shift, { owners: [{ ownerId: "fahad", ownerName: "فهد", before: 2000, after: 4000, extra: 2000 }], total: 2000,
    reports: { from: "2026-08", to: "2026-09" } });
  assert.equal(accountingStartProblem(s, "2026-08", TODAY).problem, "", "الإرجاع مسموح دائمًا");
  const after = run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-08" });
  assert.equal(accountingStart(after), "2026-08-01");
  assert.equal(late(after, "fahad"), 4000, "أغسطس إلى نوفمبر");
  assert.equal(late(after, "saad"), late(s, "saad"), "«نجمة» لم تتغير");
  // نقل لا يزيد شيئًا: قائمة فارغة.
  assert.deepEqual(accountingStartShift(s, "2026-09", TODAY).owners.map((x) => x.extra), [1000]);
  // إسطبلي (مراجعة الجولة ٣٠، ن-7): النتيجة صار فيها `reports` (أشهر التقارير التي تزيد إيراداتها)، ولا أشهر حين لا إرجاع.
  assert.deepEqual(accountingStartShift(s, "2026-10", TODAY), { owners: [], total: 0, reports: null });
  assert.deepEqual(accountingStartShift(s, "2026-11", TODAY), { owners: [], total: 0, reports: null }, "التقديم ليس إرجاعًا");
});

test("ق-5: تقديم البداية إلى ما بعد أول دفعة مسجلة ممنوع برسالة تقول السبب، والمعاينة تذكر تاريخ الدفعة", () => {
  let s = run(emptyState(), "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  s = structuredClone(s);
  s.expensePayments = [{ id: "p1", expenseId: "e1", amount: 300, paidAt: "2026-09-20T10:00:00Z", status: "paid" }];
  const check = accountingStartProblem(s, "2026-10", TODAY);
  assert.deepEqual(check, { problem: ACCOUNTING_START_AFTER_PAYMENT, firstPayment: "2026-09-20" });
  assert.throws(() => run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-10" }), new RegExp(ACCOUNTING_START_AFTER_PAYMENT));
  assert.match(ACCOUNTING_START_AFTER_PAYMENT, /كأنها لم تُستلم/);
  const key = serverMessageKey(ACCOUNTING_START_AFTER_PAYMENT)!;
  assert.equal(serverMessage(key, "ar"), ACCOUNTING_START_AFTER_PAYMENT);
  assert.match(serverMessage(key, "en")!, /as if it was never received/);
  // شهر الدفعة نفسه أو قبله مقبول.
  assert.equal(accountingStartProblem(s, "2026-09", TODAY).problem, "");
});

test("ق-5 (ثغرة): عكس سند ملغى أو تاريخ اعتراف بعد التصحيح قبل البداية الجديدة يمنع التقديم أيضًا", () => {
  let s = run(emptyState(), "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  s = structuredClone(s);
  // سند استُلم في أغسطس (قبل البداية الحالية) وأُلغي في 25 سبتمبر: أثره النقدي في سبتمبر.
  s.income = [{ id: "r1", horseId: "gone", ownerId: "o", amount: 500, collectedAt: "2026-08-20T10:00:00Z", status: "void", reversalAt: "2026-09-25T10:00:00Z" }];
  // إسطبلي (D-134، الحكم 1): والسند نفسه باقٍ في شهره المقفل، فيومه كذلك يوم دفعة مسجلة.
  assert.deepEqual(recordedPaymentDays(s), ["2026-08-20", "2026-09-25"]);
  assert.throws(() => run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-10" }), new RegExp(ACCOUNTING_START_AFTER_PAYMENT));
  // وسند صُحّح فصار نقده معترفًا به في سبتمبر.
  s.income = [{ id: "r2", horseId: "gone", ownerId: "o", amount: 500, collectedAt: "2026-08-20T10:00:00Z", status: "collected", cashRecognitionAt: "2026-09-10T10:00:00Z" }];
  assert.equal(accountingStartProblem(s, "2026-10", TODAY).firstPayment, "2026-09-10");
});

test("ق-5: نصوص المعاينة في القاموسين", () => {
  for (const key of ["accountingStartEarlierWarning", "accountingStartEarlierOwner", "accountingStartEarlierNone", "accountingStartFirstPayment"] as const) {
    assert.ok(ar[key], key);
    assert.ok(en[key], key);
  }
});
