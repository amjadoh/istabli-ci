// إسطبلي (الجولة ٢٦، D27 وD14 وD29): نصوص الحساب التي تميّز رقم الشهر من الرقم التراكمي،
// وسبب تعطيل زر حفظ الدفعة وما العمل. دوال خالصة تختبرها اختبارات المنطق.
import { t, translate, language, type Language } from "./i18n";
import { FINANCE } from "./i18n/finance";
import { displayAmount, displayDate, displayMonthName } from "./format";

export type PaymentBlockInput = {
  /** إسطبلي (الجولة الخامسة، البند 14): على الخيل دين لمالك سابق ولم يُختر الدافع. */
  payerMissing?: boolean;
  validDate: boolean; paidAt: string; today: string; amount: number; editing: boolean; reason: string;
  paymentType: string; selectedMonths: number; selectedBalance: number;
  /** في التصحيح: الدفعة المقدّمة التي سيحفظها، وأكبر ما يقبله الخادم (correctionAdvanceLimit). */
  advance?: number; advanceLimit?: number;
  /** إسطبلي (D-131): الدافع مالك سابق: أكبر ما يُقبل منه (previousOwnerPaymentLimit). */
  payerLimit?: number;
  /** إسطبلي (A-14): على الخيل «مصروفات على المالك» وقعت ولم يحل موعدها: «مستحق {الشهر}» في كشفه (D-117)، ويسددها «سداد جزئي». */
  incurredDue?: boolean;
};
/** إسطبلي (الجولة ٢٩، مراجعة ن-1): التصحيح يحوّل إلى «دفعة مقدّمة» أكثر مما يقبله الخادم. */
export const advanceOverLimit = (editing: boolean, advance = 0, limit = Infinity) => editing && advance > limit + 0.001;

/** سبب تعطيل زر الحفظ وما العمل، أو "" إن كان الحفظ متاحًا. يطابق شرط التعطيل في نموذج الدفعة. */
export function paymentBlockReason(x: PaymentBlockInput): string {
  if (x.payerMissing) return t("paymentBlockPayer");
  if (!x.validDate) return t("paymentBlockDate");
  if (x.paidAt > x.today) return t("paymentBlockFutureDate");
  if (x.editing && !x.reason.trim()) return t("paymentBlockCorrectionReason");
  if (x.paymentType === "arrears" && !x.selectedMonths) return t("paymentBlockSelectMonths");
  // إسطبلي (A-14): «مستحق الشهر» والشهر بلا متبقٍ: المبلغ 0 للقراءة، فلا يُطلب إدخاله: السبب أن لا شيء حلّ، والعمل «سداد جزئي».
  if (x.paymentType === "monthly" && !x.editing && !(x.amount > 0))
    return (x.incurredDue ? "" : t("noUnpaidMonthsThroughTheMonthOf") + " ") + t("choosePartialPaymentAndEnterTheAmount");
  if (!Number.isFinite(x.amount) || x.amount <= 0) return t("paymentBlockAmount");
  if (x.paymentType === "arrears" && !x.editing && x.amount > x.selectedBalance)
    return t("paymentBlockAboveSelected", { total: displayAmount(x.selectedBalance) });
  if (x.payerLimit !== undefined && x.amount > x.payerLimit) return t("paymentBlockPreviousOwner", { total: displayAmount(x.payerLimit) });
  if (advanceOverLimit(x.editing, x.advance, x.advanceLimit))
    return t("paymentBlockCorrectionAdvance", { amount: displayAmount(Number(x.advance) - Number(x.advanceLimit)), limit: displayAmount(Number(x.advanceLimit)) });
  return "";
}

/** «سداد المتأخر» الجديد لا يقبل دفعة مقدّمة: لا تُعرض في معاينة التوزيع.
 * إسطبلي (الجولة ٢٩): لكن تصحيح دفعة في «سداد المتأخر» يقبل الخادم فيه دفعة مقدّمة حتى مقدار مقدّمة الدفعة الأصلية
 * (domain.ts، income.correct)، فتعرضها المعاينة كما سيحفظها الخادم.
 * إسطبلي (الجولة ٢٩، مراجعة ن-1): وفي التصحيح لا تُعرض إلا في حدّ الخادم (`limit`)، وما زاد يمنع الحفظ بسبب (paymentBlockReason). */
export const previewShowsCredit = (paymentType: string, advance: number, correcting = false, limit = Infinity) =>
  advance > 0 && (correcting ? advance <= limit + 0.001 : paymentType !== "arrears");

/** أرقام بطاقة الخيل في قائمة «الخيل».
 * إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر): اسم الشهر مرة واحدة عنوانًا صغيرًا فوق الأرقام، والتسميات قصيرة.
 * و«دخل الخيل» صار سطرين: «رسوم الإيواء» و«الخدمات» (يُخفى سطر الخدمات إن كان صفرًا)،
 * و«رسوم إيواء عن أشهر سابقة» سطر مستقل حين يُعترف في هذا الشهر برسوم أشهر مقفلة (ق-1).
 * «تكلفة الخيل» (FINANCE.care) لمالك الإسطبل وحده، وخيل ملك الإسطبل لا يظهر له إلا هي. */
export type HorseCardInput = { privateHorse: boolean; expected: number; serviceExpected?: number; priorBoarding?: number; priorServices?: number;
  total: number; cash: number; outstanding: number; food?: number };
/** أجزاء «دخل الخيل» بأسمائها: «رسوم الإيواء» دائمًا، و«الخدمات» و«رسوم إيواء عن أشهر سابقة» إن لم تكن صفرًا.
 *  مجموعها = دخل الخيل (revenue) بالهللة. تستعملها بطاقة القائمة وملف الخيل. */
export function incomeParts(f: Pick<HorseCardInput, "expected" | "serviceExpected" | "priorBoarding" | "priorServices">) {
  const rows: [string, number][] = [[t("boardingFees"), Number(f.expected || 0)]];
  if (Number(f.serviceExpected || 0) !== 0) rows.push([t("services"), Number(f.serviceExpected)]);
  if (Number(f.priorBoarding || 0) > 0) rows.push([t("priorMonthsBoarding"), Number(f.priorBoarding)]);
  // إسطبلي (الجولة ٣١، م٤): «خدمات عن أشهر سابقة» سطر مستقل بجانبه.
  if (Number(f.priorServices || 0) > 0) rows.push([t("priorMonthsServices"), Number(f.priorServices)]);
  return rows;
}
/** `accounts`: يرى ما سُدّد وما بقي. يتوقف عن عضو توقفت عنه الكشوف وتسجيل الدفعات (D-143). */
export function horseCardFigures(f: HorseCardInput, month: string, admin: boolean, accounts = true) {
  const rows: [string, number][] = f.privateHorse ? [] : incomeParts(f);
  if (admin) rows.push([FINANCE.care, f.total]);
  // إسطبلي (D-015، قرار أمجد ٢١ ديسمبر): تكلفة التغذية والمستلزمات يشوفها مالك الإسطبل ونائبه والموظفين؛ مالك الخيل ووكيله لا.
  // الموظف يشوف التغذية والمستلزمات بس، مو «تكلفة الخيل» كاملة (فيها حصة المصروفات والرواتب).
  else if (f.food != null) rows.push([t("feedAndSupplies2"), f.food]);
  if (!f.privateHorse && accounts) {
    rows.push([FINANCE.collection, f.cash]);
    rows.push([t("balanceThroughMonthEnd"), f.outstanding]);
  }
  return { heading: rows.length ? displayMonthName(month) : "", rows };
}

/** سطر حالة الحساب في بطاقة الخيل: تراكمي حتى اليوم، ولا يستعمل «تم السداد» (معناها الوحيد: ما دفعه الملاك).
 * إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر، الخيار «أ»): بلا بادئة. «متأخر» و«مستحق اليوم» تعنيان حتى اليوم بطبيعتهما. */
export function accountToDateText(late: number, dueToday: number, upcoming: string, incurred = 0, month = "") {
  // إسطبلي (الجولة ٢٦): المبلغ وعملته بمسافة لا تنكسر، فإن انقسم السطر انتقلا معًا.
  const unit = t("currency"), keep = (text: string) => text.replace(` ${unit}`, ` ${unit}`);
  return late ? `${FINANCE.late} ${displayAmount(late)} ${unit}`
    : dueToday ? `${FINANCE.today} ${displayAmount(dueToday)} ${unit}`
      // إسطبلي (G-06): مصروف وقع فعلًا ولم يحل موعد دفع شهره: «مستحق {الشهر}» بلا تاريخ، قبل «القادم».
      : incurred ? `${dueInMonthLabel(month)} ${displayAmount(incurred)}\u00a0 ${unit}`
      : upcoming ? `${FINANCE.next} ${keep(upcoming)}` : t("nothingOutstanding");
}

/** «مستحق {الشهر}» باسم الشهر وحده (بلا السنة)، كما في بطاقة مالك الخيل (D-025). */
export const dueInMonthLabel = (month: string) => t("dueInMonth", { month: displayMonthName(month).replace(/\s*\S*\d{4}\S*$/, "") });

/** مجموعا كشف الحساب بمداهما: المستحق المسجل حتى نهاية الشهر، والدفعات المستلمة كلها حتى اليوم. */
/** `mine`: مالك الخيل ووكيله يقرآن «دفعاتي» (A-09). ملفات الكشف تبقى بلفظ واحد لمن يصدّرها (D-131). */
export function statementTotalsLabels(today: string, mine = false) {
  return { charged: t("recordedDuesThrough", { month: displayMonthName(today.slice(0, 7)) }),
    paid: t(mine ? "myPaymentsThrough" : "paymentsReceivedThrough", { date: displayDate(today) }) };
}

/** إسطبلي (الجولة ٣٠، م٧-١): سطر الإيقاف تحت الخدمة الشهرية في كشف مالك الخيل: أيام الإيقاف واختيار الرسوم. */
export function servicePauseText(p: { days: number; deducted: number; rule: string }, locale: Language = language) {
  if (p.rule === "deduct") return translate(locale, "servicePauseDeduct", { value1: p.days });
  if (p.rule === "mixed") return translate(locale, "servicePauseMixed", { value1: p.days, value2: p.deducted });
  return translate(locale, "servicePauseFull", { value1: p.days });
}
/** إسطبلي (العطل 7، ٢٢ ديسمبر): ما يضعه ضغط «سداد المتأخر»: أشهر البنود المتأخرة (عدّى موعدها وعليها متبقٍ) ومجموع متأخرها بالهللة، ولو سُدّد
 *  منها جزء. كان الضغط لا يضع شيئًا فيبقى المبلغ فارغًا. وفتح النموذج نفسه لا يحدد أشهرًا (B-27). `limit`: شهر تاريخ الاستلام. */
export function overduePreset(items: { dueDate: string; remaining: number }[], today: string, limit: string) {
  const late = items.filter((x) => x.remaining > 0 && x.dueDate < today && x.dueDate.slice(0, 7) <= limit);
  return { periods: [...new Set(late.map((x) => x.dueDate.slice(0, 7)))].sort(), amount: late.reduce((n, x) => n + Math.round(x.remaining * 100), 0) / 100 };
}
