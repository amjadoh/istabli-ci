// إسطبلي (مراجعة الجولة ٢٦): أخطاء وجدتها المراجعة المستقلة، وما بقي من قصد اختبار عدّلته الجولة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { savedHorseBilling, billingPreview } from "../src/billing-start";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
let seq = 0;
const save = (s: State, data: Record<string, unknown>, now: string, id?: string) =>
  applyCommand(s, admin, { action: "horse.save", id, requestId: "r26rv_" + ++seq, data }, now);

test("خيل «ملك الإسطبل» يُحوَّل إلى «إيواء» من نموذج التعديل: القيمة المرسلة لبداية الاحتساب هي الظاهرة في السؤال", () => {
  let s = emptyState(); s.owners = [{ id: "o", displayName: "مالك" }];
  s = save(s, { name: "خيل", ownerId: "o", status: "private", entryDate: "2026-06-10", boardingFee: 0, feeding: [] }, "2026-06-10T09:00:00Z");
  const h = s.horses[0];
  assert.equal(h.dueDate, "");
  // إسطبلي (الجولة ٣١، الإصلاح السادس، الحكم ١): يونيو مفتوح منذ الحفظ وقد انقضى، فيُعدّ مقفلًا كما يقفله أول أمر في الخادم، والافتراضي
  // الشهر الحالي (نوفمبر). كان: شهر الدخول (يونيو)، وحفظه يقفل يونيو–أكتوبر أولًا ثم يحمّل المالك رسومها متأخرة.
  assert.deepEqual(savedHorseBilling(s, h, "2026-11-30"), { billingMonth: "2026-11", dueDate: "2026-11-01", billingManual: false });
  // في شهر الدخول نفسه: الافتراضي شهر الدخول.
  assert.deepEqual(savedHorseBilling(s, h, "2026-06-20"), { billingMonth: "2026-06", dueDate: "2026-06-10", billingManual: false });
  // في الإسطبل العامل تُقفل الأشهر السابقة آليًا، فالافتراضي ما بعد آخر شهر مقفل.
  s = { ...s, financialPeriods: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].map((id) => ({ id, closed: true, summary: { horses: [] } })) } as State;
  const billing = savedHorseBilling(s, h, "2026-11-30");
  // قبل: النموذج يعرض الخيار الافتراضي مختارًا وسطر نتيجته، لكنه يرسل dueDate فارغًا فيرفض الخادم «التاريخ غير صحيح».
  assert.deepEqual(billing, { billingMonth: "2026-11", dueDate: "2026-11-01", billingManual: false });
  const values = { ...h, ...billing, status: "boarding", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end" };
  assert.ok(billingPreview(s, values, "2026-11-30"));
  const next = save(s, values, "2026-11-30T09:00:00Z", h.id);
  assert.equal(next.horses[0].dueDate, "2026-11-01");
  // خيل له بداية محفوظة: تبقى كما هي، ولا يُعاد حسابها.
  const kept = savedHorseBilling(s, { ...h, status: "boarding", dueDate: "2026-09-01" }, "2026-11-30");
  assert.deepEqual(kept, { billingMonth: "2026-09", dueDate: "2026-09-01", billingManual: true });
});

test("دفعة عن شهر قادم تبقى «دفعة مقدّمة» بعد إخراج الخيل قبل موعده (قصد اختبار accounts.test الذي غيّرته ح-6)", () => {
  let s = emptyState(); s.owners = [{ id: "o", displayName: "مالك" }];
  s = save(s, { name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-06-01", dueDate: "2026-10-01", boardingFee: 700,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, "2026-10-01T09:00:00Z");
  const h = s.horses[0];
  s = applyCommand(s, admin, { action: "income.pay", id: h.id, requestId: "r26rv_" + ++seq, data: { paymentType: "partial", paidAt: "2026-10-15",
    amount: 1400, method: "cash", periods: [], expectedRevision: accountRevision(s, h) } }, "2026-10-15T09:00:00Z");
  s = applyCommand(s, admin, { action: "horse.checkout", id: h.id, requestId: "r26rv_" + ++seq,
    // D-107: أكتوبر مدفوع، ومالك الإسطبل اختار «لا يرجع شيء ويُحسب الشهر كاملًا».
    data: { exitDate: "2026-10-20", exitReason: "customer_request", prepaidExit: "keep" } }, "2026-10-20T12:00:00Z");
  const a = horseAccount(s, s.horses[0], "2026-10-20");
  // أكتوبر أقام فيه فيُطالب به كاملًا ويُسدَّد، ونوفمبر بعد الخروج لا يُطالب به، فتبقى 700 دفعة مقدّمة.
  assert.deepEqual(a.items.filter((x) => x.kind === "boarding").map((x) => [x.name, x.amount, x.paid]), [["إيواء 2026-10", 700, 700]]);
  assert.equal(a.outstanding, 0);
  assert.equal(a.credit, 700);
});

test("التعليمات لا تصف سطر النتيجة بلون لا يظهر به", () => {
  // سطر النتيجة بتنسيق «notice» الرمادي (brand.json لا يحوي أزرق)، فالتعليمات تصف موضعه لا لونه.
  assert.doesNotMatch(ar.forHorsesBilledToAnOwnerChoose, /الأزرق|الأصفر/);
  assert.doesNotMatch(en.forHorsesBilledToAnOwnerChoose, /blue|yellow/i);
  assert.match(ar.forHorsesBilledToAnOwnerChoose, /السطر الذي يظهر تحت الخيارات/);
});
