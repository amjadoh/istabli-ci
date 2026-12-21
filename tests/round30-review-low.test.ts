// إسطبلي (الجولة ٣٠، إصلاحات المراجعة المستقلة dl/r30-review.md): كل اختبار بسيناريو المراجعة نفسه بأرقامه.
// ن-2 التحصيل القديم بالرسوم السارية · ن-3 لا التفاف على ق-3 عبر «ملك الإسطبل» · ن-4 تنبيه قبل إنهاء إيقاف · ن-5 إيقاف يغطي كل أيام الإقامة = صفر · ن-6 «تواصل مع الدعم» · ن-7 تنبيه إرجاع بداية الحسابات يذكر التقارير.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, bill, emptyState, INCOME_COLLECT_RETIRED, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { FEE_FROM_CURRENT_DUE } from "../functions/src/fee-change";
import { PRIVATE_OUTSTANDING } from "../functions/src/prior-boarding";
import { monthlyServiceCents } from "../functions/src/service-pause";
import { accountingStartShift } from "../functions/src/accounting-start-shift";
import { serverMessage } from "../functions/src/server-messages";
import { resumeEffect } from "../src/service-pause-ui";
import { feeChanged, feeFromValue } from "../src/fee-from";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const DEC = "2026-12-02T09:00:00Z";
const plain = (text: string) => text.replace(/[⁦-⁩]/g, "");
const closedSummary = (month: string, horses: Record<string, unknown>[] = [], revenue = 0) =>
  ({ month, reportVersion: 2, revenue, expected: revenue, services: 0, other: 0, total: 0, collected: 0, paid: 0, cashBalance: 0,
    outstanding: 0, horses, consumption: { feed: 0, manual: 0, countDifference: 0, horseFeed: 0, horseSupply: 0, horseCents: {}, byHorse: {}, incomplete: false } });

/** أغسطس–نوفمبر ٢٠٢٦ مقفلة بلا خيل. */
function closedStable(): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  s.financialPeriods = ["2026-08", "2026-09", "2026-10", "2026-11"].map((id) => ({ id, closed: true, summary: closedSummary(id) }));
  return s;
}
const najmah = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-08-01",
  dueDate: "2026-08-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const ID = "r30_review_najmah";
const add = (s: State, data: Record<string, unknown> = {}) =>
  applyCommand(s, admin, { action: "horse.save", requestId: ID, data: najmah(data) }, DEC);
const horse = (s: State, id = ID) => s.horses.find((x) => x.id === id)!;
/** حفظ الخيل بقيمه المحفوظة وتعديلات (كما يرسل النموذج). */
const edit = (s: State, data: Record<string, unknown>, now: string, requestId: string, id = ID) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, ...h } = horse(s, id) as Row;
  return applyCommand(s, admin, { action: "horse.save", id, requestId, data: { ...h, ...data } }, now);
};
const pay = (s: State, periods: string[], amount: number, now = DEC, requestId = "r30_review_pay") =>
  applyCommand(s, admin, { action: "income.pay", id: ID, requestId, data: { paymentType: "arrears", periods, amount, paidAt: now.slice(0, 10),
    method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, now);
const months = (s: State) => ((horse(s).priorBoarding || []) as Row[]).map((e) => e.month);
const cycle = (s: State, month: string, day = "2026-12-03") => horseAccount(s, horse(s), day, "2027-03-31").items
  .find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month)!;


/** «برق» رسومه 600 من أكتوبر، موعده أول الشهر، وغُيّرت رسومه إلى 800 من يناير. */
function barqStable(): State {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-12-01",
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "start", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "full_month" }] }];
  return edit(s, { boardingFee: 800 }, DEC, "r30_review_barq_fee", "barq");
}


test("ن-2: التحصيل القديم لدورة ديسمبر يأخذ رسوم ديسمبر السارية (600) لا المجدولة من يناير (800)", () => {
  const s = barqStable();
  // إسطبلي (الجولة ٣١، قرار المدير): «income.collect» متوقف ويُرفض. يبقى فحص رسوم الدورة السارية في bill() (يقرأ بها السند القديم
  // المحفوظ)، والدفعة الحية لديسمبر تأخذ 600 بلا رصيد دائن.
  assert.throws(() => applyCommand(s, admin, { action: "income.collect", id: "barq", requestId: "r30_review_collect",
    data: { expectedAmount: 600, expectedDueDate: "2026-12-01" } }, DEC), (e: Error) => e.message === INCOME_COLLECT_RETIRED);
  assert.deepEqual([bill(s, horse(s, "barq")).amount, bill(s, horse(s, "barq")).fee], [600, 600]);
  const next = applyCommand(s, admin, { action: "income.pay", id: "barq", requestId: "r30_review_collect_pay", data: { paymentType: "arrears",
    periods: ["2026-12"], amount: 600, paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s, "barq")) } }, DEC);
  const row = next.income.find((r) => r.id === "r30_review_collect_pay")!;
  assert.deepEqual(row.allocations.filter((x: Row) => x.id.startsWith("boarding_2026-12")).map((x: Row) => x.amount), [600]);
  assert.equal(horseAccount(next, horse(next, "barq"), "2026-12-02").credit ?? 0, 0, "لا رصيد دائن لم يطلبه أحد");
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية من المراجعة): مبلغ السند 600 ويساوي مجموع تخصيصاته.
  assert.equal(row.amount, 600);
  assert.equal(Math.round(row.allocations.reduce((n: number, x: Row) => n + x.amount * 100, 0)) / 100, 600);
});

test("ن-3: «ملك الإسطبل» ذهابًا وإيابًا لا يلتف على ق-3: ديسمبر حلّ موعده فيبقى 600، والجديدة 900 من يناير", () => {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "start", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "full_month" }] }];
  // إسطبلي (الجولة ٣١، قرار المدير م٣): التحويل إلى «ملك الإسطبل» وعلى الخيل متبقٍ (أكتوبر إلى ديسمبر) صار مرفوضًا، فالالتفاف لا يبدأ أصلًا.
  // ويبقى فحص العودة من «ملك الإسطبل» لخيل حُفظ كذلك قبل هذه الجولة (بيانات قائمة): الحالة نفسها التي كان الحفظ الأول يكتبها.
  assert.throws(() => edit(s, { status: "private" }, DEC, "r30_review_private", "barq"), (e: Error) => e.message === PRIVATE_OUTSTANDING);
  const priv = structuredClone(s);
  Object.assign(horse(priv, "barq"), { status: "private", dueDate: "", previousBillingStart: "2026-10-01" });
  const back = edit(priv, { status: "boarding", dueDate: "2026-10-01", boardingFee: 900 }, DEC, "r30_review_back", "barq");
  const amount = (st: State, month: string) => horseAccount(st, horse(st, "barq"), "2026-12-02", "2027-03-31").items
    .find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month)!.amount;
  assert.equal(amount(back, "2026-12"), 600);
  assert.equal(amount(back, "2027-01"), 900);
  assert.throws(() => edit(priv, { status: "boarding", dueDate: "2026-10-01", boardingFee: 900, feeFromMonth: "2026-12" }, DEC, "r30_review_back2", "barq"),
    new RegExp(FEE_FROM_CURRENT_DUE));
  // والنموذج يسأل السؤال نفسه ويعرض الشهر القادم (feeChangeBasis كالخادم).
  assert.equal(feeChanged(horse(priv, "barq"), 900), true);
  assert.equal(feeFromValue(priv, horse(priv, "barq"), "2026-12", "2026-12-02", { status: "boarding", dueDate: "2026-10-01" }), "2027-01");
});

test("ن-4: إنهاء إيقاف «تُخصم» مبكرًا: التنبيه يعرض رسوم الشهر الجديدة والفرق المستحق (387.10 → 522.58، الفرق 135.48)", () => {
  const h = { id: "barq", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", billingPolicy: "full_month",
    boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }] };
  const entry = { id: "pool", serviceId: "pool", name: "المسبح", billing: "monthly", history: [{ month: "2026-10", price: 600 }],
    pauses: [{ id: "p1", from: "2026-12-21", to: "2026-12-31", reason: "إصابة", feeRule: "deduct" }] };
  assert.deepEqual(resumeEffect(h, entry, "p1", "2026-12-25"), [{ month: "2026-12", before: 387.1, after: 522.58, diff: 135.48 }]);
  // «تبقى الرسوم كاملة» لا يتغير مبلغها، فلا تنبيه.
  assert.deepEqual(resumeEffect(h, { ...entry, pauses: [{ ...entry.pauses[0], feeRule: "full" }] }, "p1", "2026-12-25"), []);
  for (const dict of [ar, en] as Record<string, string>[]) assert.match(dict.endPauseRaises, /\{month\}.*\{amount\}.*\{diff\}/s);
});

test("ن-5: «الشهر كاملًا» ودخول ٢١ ديسمبر، وإيقاف بخصم يغطي أيام الإقامة الأحد عشر كلها: رسوم الخدمة صفر", () => {
  assert.equal(monthlyServiceCents(60000, 31, 11, false, 11), 0, "لا 387.10");
  // إيقاف جزئي في الإقامة نفسها كما كان.
  assert.equal(monthlyServiceCents(60000, 31, 11, false, 5), Math.round(60000 * 26 / 31));
  assert.equal(monthlyServiceCents(60000, 31, 31, false, 0), 60000);
});

test("ن-6: رسالة «اكتمل سجل الإيقافات» بمعنى واحد في اللغتين: «تواصل مع الدعم» / «Contact support»", () => {
  assert.match(serverMessage("pauseLimit", "ar")!, /تواصل مع الدعم/);
  assert.doesNotMatch(serverMessage("pauseLimit", "ar")!, /الإدارة/);
  assert.match(serverMessage("pauseLimit", "en")!, /Contact support/);
  assert.match(readFileSync("functions/src/service-commands.ts", "utf8"), /اكتمل سجل إيقافات هذه الخدمة؛ تواصل مع الدعم قبل إيقاف آخر/);
});

test("ن-7: إرجاع بداية الحسابات من أكتوبر إلى أغسطس: التنبيه يذكر أن تقارير أغسطس وسبتمبر ستزيد إيراداتها", () => {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  s.settings = [{ id: "main", accountingStartDate: "2026-10-01" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-06-01", dueDate: "2026-10-01",
    accountAnchor: "2026-06-01", boardingFee: 500, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 500, policy: "full_month" }] }];
  const shift = accountingStartShift(s, "2026-08", "2026-12-02");
  assert.deepEqual(shift.reports, { from: "2026-08", to: "2026-09" });
  for (const dict of [ar, en] as Record<string, string>[]) assert.match(dict.accountingStartEarlierReports, /\{from\}.*\{to\}/s);
  assert.match(ar.accountingStartEarlierReports, /إيرادات/);
});
