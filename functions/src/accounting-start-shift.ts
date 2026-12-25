// إسطبلي (الجولة ٣٠، ق-5، قرار أمجد ٢ ديسمبر، approved-decisions.md:131): نقل «بداية الحسابات».
// - إرجاعها إلى شهر أبكر مسموح دائمًا، وقبل الحفظ يُعرض كم يصير متأخرًا على كل مالك (accountingStartShift).
// - تقديمها إلى ما بعد أول دفعة مسجلة ممنوع: الدفعة قبل بداية الحسابات تخرج من الحساب كأنها لم تُستلم.
//   وكذلك بعد شهر مقفل أو بعد أول شهر إيواء محسوب (قواعد الجولة ٢٧ كما هي).
// دوال خالصة: الخادم (stable.setup) يفرض accountingStartProblem، ونموذج «جهّز إسطبلك» يعرض النتيجة نفسها قبل الحفظ.
import type { Row, State } from "./domain";
import { money } from "./domain";
import { amountText } from "./amount-text";
import { accountingStart } from "./accounting-boundary";
import { ALL_OWNERS, horseAccount, ownerViews } from "./accounts";
import { businessDay } from "./dates";
import { receiptCash } from "./receipt-cash";
import { savedMonth } from "./month-state";
import { supplierDues } from "./finance";
import { missedBefore } from "./service-schedule";
import { serviceHistoryFull } from "./service-history";

export const ACCOUNTING_START_AFTER_PAYMENT =
  "سُجّلت دفعات قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول دفعة مسجلة، وإلا خرجت الدفعة من الحساب كأنها لم تُستلم";
export const ACCOUNTING_START_AFTER_CLOSED = "أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل";
export const ACCOUNTING_START_AFTER_BOARDING = "حُسبت رسوم إيواء على خيل قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول شهر إيواء محسوب";
/** إسطبلي (الجولة ٣١، م١١): رسالة بخيل ومبلغ؛ قالبها في server-messages.ts (droppedCharge). */
export const accountingStartDropsBill = (supplier: string, amount: number) => `على شراء آجل قبل هذا الشهر مبلغ مستحق لـ«${supplier}» (${amountText(amount)} ر.س)؛ سجّل سداده أولًا أو اختر شهرًا أبكر`;
export const accountingStartDropsCharge = (horse: string, amount: number) =>
  `تقديم بداية الحسابات إلى هذا الشهر يُسقط من كشف «${horse}» مبلغًا متبقيًا ${amountText(amount)} ر.س؛ اختر شهرًا أبكر`;

/** إسطبلي (الجولة ٣١، الإصلاح الثالث، Cx٢-٨): سبب الإقفال ومعه الخيل والمبلغ؛ قالبها في server-messages.ts (closedDroppedCharge). */
export const accountingStartClosedDrops = (horse: string, amount: number) =>
  `${ACCOUNTING_START_AFTER_CLOSED}، ويُسقط التقديم من كشف «${horse}» مبلغًا متبقيًا ${amountText(amount)} ر.س`;

/**
 * أيام كل دفعة مسجلة في الإسطبل: دفعات الملاك (بتاريخ استلامها، وتاريخ الاعتراف بالنقد بعد التصحيح، وتاريخ عكس السند
 * الملغى)، وسداد المصروفات، ودفعات الزوار. الملغى بلا أثر نقدي لا يُحسب.
 * إسطبلي (الجولة ٣٠، ق-5، سد ثغرة): كان الفحص يقرأ تاريخ الاستلام وحده، فتصحيح سند أو عكسه بعد البداية الجديدة كان يختفي.
 */
export function recordedPaymentDays(s: State): string[] {
  return [
    ...s.income.filter((r) => !["pending", "void", "replaced"].includes(r.status) && r.collectedAt).map((r) => businessDay(r.collectedAt)),
    ...receiptCash(s).filter((r) => r.collectedAt).map((r) => businessDay(r.collectedAt)),
    ...s.expensePayments.filter((p) => p.status !== "void" && p.paidAt).map((p) => businessDay(p.paidAt)),
    ...((s.visitorAccounts || []) as Row[]).flatMap((v) => (v.payments || []) as Row[]).filter((p) => !p.void && p.paidAt).map((p) => businessDay(p.paidAt)),
  ].filter(Boolean).sort();
}

/** الحالة نفسها ببداية حسابات أخرى (كما يحفظها stable.setup: سجل واحد يحمل البداية). */
export function withAccountingStart(s: State, startMonth: string): State {
  const settings = s.settings.map((x) => ({ ...x }));
  const doc = settings.find((x) => x.accountingStartDate) || settings.find((x) => x.id === "main") ||
    (settings.push({ id: "main" }), settings[settings.length - 1]);
  for (const row of settings) if (row !== doc) delete row.accountingStartDate;
  doc.accountingStartDate = startMonth + "-01";
  return { ...s, settings };
}

/**
 * سبب منع نقل البداية إلى `startMonth` (أو "" إن جاز)، وتاريخ أول دفعة تمنعه.
 * الإرجاع إلى شهر أبكر لا يُمنع أبدًا؛ القيود على التقديم فقط (ما بين البداية الحالية والجديدة).
 */
export function accountingStartProblem(s: State, startMonth: string, today: string): { problem: string; firstPayment: string } {
  const current = accountingStart(s), start = startMonth + "-01";
  if (current && start <= current) return { problem: "", firstPayment: "" };
  const firstPayment = recordedPaymentDays(s).find((day) => day < start && (!current || day >= current)) || "";
  if (firstPayment) return { problem: ACCOUNTING_START_AFTER_PAYMENT, firstPayment };
  // إسطبلي (مراجعة الجولة ٢٧): الحساب لا يقرأ الأشهر قبل بداية الحسابات، فتقديمها بعد شهر مقفل يُسقط تقريره المحفوظ.
  // إسطبلي (الجولة ٣١، Cx٩): فحص المتبقي الذي يُسقطه التقديم (برسالة الخيل والمبلغ كاملًا) قبل رسالة الإيواء العامة أدناه.
  // إسطبلي (الجولة ٣١، م١١، ق-5): ولا يُسقط من أي كشف بندًا موجبًا متبقيًا أيًّا كان نوعه (خدمة، مصروف على المالك…). كان الفحص
  // على الإيواء وحده، فخدمة مسجلة قبل البداية الجديدة كانت تخرج من الكشف ولم تُسدَّد.
  const dropped = () => {
    const moved = withAccountingStart(s, startMonth);
    for (const h of s.horses) {
      const kept = new Set(horseAccount(moved, h, today, undefined, ALL_OWNERS).items.map((x) => x.id));
      const lost = horseAccount(s, h, today, undefined, ALL_OWNERS).items.filter((x) => x.amount > 0 && x.remaining > 0 && !kept.has(x.id))
        .reduce((n, x) => n + Math.round(x.remaining * 100), 0);
      if (lost > 0) return { horse: String(h.name || ""), amount: lost / 100 };
    }
  };
  // إسطبلي (D-139): ولا يُسقط مستحقًا لمورد: فاتورة شراء آجل قبل البداية الجديدة تخرج من القوائم ولا يُقبل سدادها.
  const bill = supplierDues(s).find((x) => x.period < startMonth);
  if (bill) return { problem: accountingStartDropsBill(String(bill.bill.supplier || ""), bill.remaining), firstPayment: "" };
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، Cx٢-٨): حين يجتمع سبب الإقفال ومتبقٍ يُسقطه التقديم، تذكر رسالة الإقفال الخيل والمبلغ.
  if (s.financialPeriods.some((p) => savedMonth(p) && p.id < startMonth && (!current || p.id >= current.slice(0, 7)))) {
    const lost = dropped();
    return { problem: lost ? accountingStartClosedDrops(lost.horse, lost.amount) : ACCOUNTING_START_AFTER_CLOSED, firstPayment: "" };
  }
  const missed = missedBefore(s.horses, start, today);
  if (missed) return { problem: serviceHistoryFull(missed.name), firstPayment: "" };
  const lost = dropped();
  if (lost) return { problem: accountingStartDropsCharge(lost.horse, lost.amount), firstPayment: "" };
  // إسطبلي (الجولة ٢٧، إصلاح البند ١): تقديم البداية يُسقط من الكشف أشهر إيواء محسوبة على الخيل (ولو مسددة).
  if (s.horses.some((h) => horseAccount(s, h, today, undefined, ALL_OWNERS).items.some((x) => x.kind === "boarding" && x.amount > 0 &&
    String(x.cycleKey || x.dueDate).slice(0, 7) < startMonth)))
    return { problem: ACCOUNTING_START_AFTER_BOARDING, firstPayment: "" };
  return { problem: "", firstPayment: "" };
}

export type OwnerShift = { ownerId: string; ownerName: string; before: number; after: number; extra: number };
/** المتأخر (مستحق حلّ موعده ولم يُسدَّد) على الملاك اليوم. */
function lateByOwner(s: State, today: string) {
  const out = new Map<string, { name: string; cents: number }>();
  // إسطبلي (D-021، متابعة النقل): خيل انتقلت ملكيته: متأخر كل مالك بحصته (ownerViews)، لا كل الخيل على مالكه الحالي.
  for (const h of s.horses) for (const view of ownerViews(s, h)) {
    const late = horseAccount(s, h, today, undefined, view.key).items.filter((x) => x.dueDate < today)
      .reduce((n, x) => n + Math.round(x.remaining * 100), 0);
    const key = view.id;
    const row = out.get(key) || { name: String(view.name || s.owners.find((o) => o.id === key)?.displayName || ""), cents: 0 };
    row.cents += late;
    out.set(key, row);
  }
  return out;
}

/**
 * أثر إرجاع البداية إلى `startMonth` على كل مالك قبل الحفظ: المتأخر الآن، وبعد النقل، والزيادة.
 * لا شيء حين لا يكون النقل إرجاعًا (التقديم يُفحص بـ accountingStartProblem).
 */
export function accountingStartShift(s: State, startMonth: string, today: string): { owners: OwnerShift[]; total: number; reports: { from: string; to: string } | null } {
  const current = accountingStart(s);
  // إسطبلي (الجولة ٣١، م١٥): الشهر نفسه لا يغيّر شيئًا (stable.setup يُبقي البداية المحفوظة بيومها)، فالمعاينة بشرط الحفظ نفسه.
  if (!current || startMonth >= current.slice(0, 7)) return { owners: [], total: 0, reports: null };
  // إسطبلي (مراجعة الجولة ٣٠، ن-7): الأشهر من البداية الجديدة إلى ما قبل القديمة تصير محسوبة، فتزيد إيرادات تقاريرها.
  const [y, m] = current.slice(0, 7).split("-").map(Number);
  const reports = { from: startMonth, to: new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7) };
  const before = lateByOwner(s, today), after = lateByOwner(withAccountingStart(s, startMonth), today);
  const owners = [...after].map(([ownerId, a]) => {
    const b = before.get(ownerId)?.cents || 0;
    return { ownerId, ownerName: a.name, before: b / 100, after: a.cents / 100, extra: (a.cents - b) / 100 };
  }).filter((x) => x.extra > 0).sort((x, y) => y.extra - x.extra || x.ownerName.localeCompare(y.ownerName));
  return { owners, total: money(owners.reduce((n, x) => n + x.extra, 0)), reports };
}
