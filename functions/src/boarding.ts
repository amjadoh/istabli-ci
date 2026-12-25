import type { Row } from "./domain";
import { money } from "./domain";
import { businessDay } from "./dates";

/** إسطبلي (D-106، قرار أمجد ٢١ ديسمبر): يوم الدخول ينحسب ويوم الخروج لا. دخل 5 وطلع 20 = 15 يوم.
 *  آخر يوم إقامة = اليوم اللي قبل الخروج. بدون خروج: آخر الشهر. */
export function lastStayDay(exitDate: unknown) {
  const exit = businessDay(exitDate);
  return exit ? new Date(Date.parse(exit + "T00:00:00Z") - 86400000).toISOString().slice(0, 10) : "";
}

/** إقامات الخيل المحفوظة، أو إقامة واحدة من دخوله (الفارغ: من البداية، كما في stayDays). */
export const staysOf = (h: Row) => structuredClone(h.stayPeriods?.length ? h.stayPeriods : [{ entryDate: h.entryDate || "" }]) as Row[];
/** إقامات الخيل المتصلة إلى اليوم: رجوع في يوم الخروج نفسه يكمّل الإقامة (خروج سُجّل بالخطأ، D-125)، ورجوع بعد غياب إقامة جديدة. */
const lastStart = (stays: Row[]) => {
  let i = stays.length - 1;
  while (i > 0 && businessDay(stays[i].entryDate) <= businessDay(stays[i - 1].exitDate)) i--;
  return i;
};
/** أقدم يوم يُقبل خروجًا للخيل: بداية إقامته المتصلة. */
export const earliestExit = (h: Row) => { const stays = staysOf(h); return businessDay(stays[lastStart(stays)].entryDate); };
/** إقاماته لو خرج يوم `exit`: ما بعده يسقط، والإقامة التي يقع فيها تُقص. إسطبلي (مراجعة المحاسب، 8): خروج 11/12 بعد رجوع 20/12 كان يُحفظ إقامة مقلوبة
 *  فوق الأولى، فيُطالب المالك بـ19 يومًا بدل 10. */
export function staysUntil(h: Row, exit: string): Row[] {
  let stays = staysOf(h);
  while (stays.length > 1 && exit < businessDay(stays[stays.length - 1].entryDate)) stays = stays.slice(0, -1);
  // سبب خروج سابق أُلغي بالرجوع لا يبقى على الخروج الجديد.
  const { exitReason: _reason, exitNote: _note, ...last } = stays[stays.length - 1];
  stays[stays.length - 1] = { ...last, exitDate: exit };
  return stays;
}

export function stayDays(h: Row, month: string) {
  const [y, m] = month.split("-").map(Number),
    last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  if (h.stayPeriods?.length) {
    const days = new Set<number>();
    for (const period of h.stayPeriods) {
      const from = [month + "-01", businessDay(period.entryDate)].sort().pop()!;
      const until = [last, lastStayDay(period.exitDate) || last].sort()[0];
      for (let d = Date.parse(from); d <= Date.parse(until); d += 86400000)
        days.add(d);
    }
    return days.size;
  }
  const first = [month + "-01", businessDay(h.entryDate) || month + "-01"]
    .sort()
    .pop()!;
  const end = [last, lastStayDay(h.exitDate) || last].sort()[0];
  return first > end
    ? 0
    : Math.round((Date.parse(end) - Date.parse(first)) / 86400000) + 1;
}
export function boardingTerms(h: Row, month: string) {
  const all = [...(h.boardingHistory || [])]
    .sort((a: Row, b: Row) => a.month.localeCompare(b.month));
  const history = all.filter((v: Row) => v.month <= month);
  // إسطبلي (الجولة ٢٦، ح-3): شهر قبل أول سجل للرسوم (خيل أُضيف اليوم بتاريخ دخول قديم) يأخذ أول رسوم سُجّلت،
  // لا الرسوم الحالية؛ وإلا أعاد تغيير الرسوم لاحقًا تسعير أشهر سابقة.
  const v = history[history.length - 1] ?? all[0];
  return {
    fee: Number(v?.fee ?? h.boardingFee ?? 0),
    policy: v?.policy || h.billingPolicy || "full_month",
  };
}
export function boardingAmount(
  h: Row,
  month: string,
  fee?: number,
  policy?: string,
) {
  const frozen =
    fee === undefined
      ? h.accountCycles?.find((c: Row) => c.dueDate.slice(0, 7) === month)
      : undefined;
  const terms = boardingTerms(h, month),
    rate = fee ?? frozen?.baseFee ?? frozen?.amount ?? terms.fee;
  const days = stayDays(h, month),
    [y, m] = month.split("-").map(Number);
  return money(
    !days
      ? 0
      : (policy || frozen?.billingPolicy || terms.policy) === "per_day"
        ? (rate * days) / new Date(Date.UTC(y, m, 0)).getUTCDate()
        : rate,
  );
}

/** إسطبلي (الجولة ٢٦): أول دورة إيواء تُحسب على المالك (بداية الاحتساب)، لا تاريخ الدخول.
 *  تشمل الدورات المجمّدة وتحصيلات النظام القديم التي تسبق موعد الاستحقاق الحالي. */
export function billingStartDay(h: Row, receipts: Row[] = []) {
  return [
    businessDay(h.accountAnchor || h.dueDate),
    ...((h.accountCycles || []) as Row[]).map((c) => businessDay(c.dueDate)),
    ...receipts.filter((r) => !r.accountVersion && r.horseId === h.id).map((r) => businessDay(r.dueDate)),
  ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] || "";
}
