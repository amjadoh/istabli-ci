// إسطبلي (الجولة ٢٦، D27 وD14 وD29): نصوص الحساب التي تميّز رقم الشهر من الرقم التراكمي،
// وسبب تعطيل زر حفظ الدفعة وما العمل. دوال خالصة تختبرها اختبارات المنطق.
import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import { displayAmount, displayDate, displayMonthName } from "./format";

export type PaymentBlockInput = {
  validDate: boolean; paidAt: string; today: string; amount: number; editing: boolean; reason: string;
  paymentType: string; selectedMonths: number; selectedBalance: number;
};

/** سبب تعطيل زر الحفظ وما العمل، أو "" إن كان الحفظ متاحًا. يطابق شرط التعطيل في نموذج الدفعة. */
export function paymentBlockReason(x: PaymentBlockInput): string {
  if (!x.validDate) return t("paymentBlockDate");
  if (x.paidAt > x.today) return t("paymentBlockFutureDate");
  if (x.editing && !x.reason.trim()) return t("paymentBlockCorrectionReason");
  if (x.paymentType === "arrears" && !x.selectedMonths) return t("paymentBlockSelectMonths");
  if (!Number.isFinite(x.amount) || x.amount <= 0) return t("paymentBlockAmount");
  if (x.paymentType === "arrears" && !x.editing && x.amount > x.selectedBalance)
    return t("paymentBlockAboveSelected", { total: displayAmount(x.selectedBalance) });
  return "";
}

/** «سداد المتأخر» لا يقبل دفعة مقدّمة: لا تُعرض في معاينة التوزيع. */
export const previewShowsCredit = (paymentType: string, advance: number) => paymentType !== "arrears" && advance > 0;

/** أرقام بطاقة الخيل: رقمان لشهر العرض، ورقم تراكمي حتى نهايته، وكل منها بتسمية تقول مداه. */
export function horseCardFigures(f: { privateHorse: boolean; revenue: number; total: number; cash: number; outstanding: number }, month: string, admin: boolean) {
  const name = displayMonthName(month);
  const rows: [string, number][] = [];
  if (!f.privateHorse) rows.push([t("horseIncomeInMonth", { month: name }), f.revenue]);
  if (admin) rows.push([t("careCostInMonth", { month: name }), f.total]);
  if (!f.privateHorse) {
    rows.push([t("paymentsReceivedInMonth", { month: name }), f.cash]);
    rows.push([t("horseBalanceThroughMonth", { month: name }), f.outstanding]);
  }
  return rows;
}

/** سطر حالة الحساب في بطاقة الخيل: تراكمي حتى اليوم، ولا يستعمل «تم السداد» (معناها الوحيد: ما دفعه الملاك). */
export function accountToDateText(late: number, dueToday: number, upcoming: string) {
  // إسطبلي (الجولة ٢٦): السطر صار أطول («الحساب حتى اليوم: …») فانقسم عند ٣٩٠ وبقيت «ر.س» وحدها في سطر.
  // المبلغ وعملته بمسافة لا تنكسر، فإن انقسم السطر انتقلا معًا.
  const unit = t("currency"), keep = (text: string) => text.replace(` ${unit}`, ` ${unit}`);
  const state = late ? `${FINANCE.late} ${displayAmount(late)} ${unit}`
    : dueToday ? `${FINANCE.today} ${displayAmount(dueToday)} ${unit}`
      : upcoming ? `${FINANCE.next} ${keep(upcoming)}` : t("nothingOutstanding");
  return t("accountToDate", { state });
}

/** مجموعا كشف الحساب بمداهما: المستحق المسجل حتى نهاية الشهر، والدفعات المستلمة كلها حتى اليوم. */
export function statementTotalsLabels(today: string) {
  return { charged: t("recordedDuesThrough", { month: displayMonthName(today.slice(0, 7)) }),
    paid: t("paymentsReceivedThrough", { date: displayDate(today) }) };
}
