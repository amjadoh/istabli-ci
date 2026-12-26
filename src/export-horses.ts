// إسطبلي (مراجعة الجولة ٣٠، م-2 ون-1): ورقة «الخيل» في ملف Excel، دالة خالصة تُختبر بلا ملف.
// - «رسوم الإيواء» = رسوم إيواء الشهر الفعلية كما في البطاقة والكشف (horseFinance.expected)، لا آخر رسوم متفق عليها
//   (قد تسري من شهر قادم بعد ق-3).
// - «الخدمات» و«رسوم إيواء عن أشهر سابقة» عمودان مستقلان، ولا عمود «دخل الخيل» بجانبها (قرار المنسق: اسم واحد لكل معنى).
import { formatMonthName } from "./format";
import type { State } from "../functions/src/domain";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { monthState } from "../functions/src/month-state";
import { businessDay } from "../functions/src/dates";
import { monthOwnership } from "../functions/src/accounts";
import { previousMonthBalances, withMonthBalance } from "./owner-statement";
import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import { statusLabels } from "./record-labels";

// إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): الورقة كاملة دائمًا (التصدير لمالك الإسطبل وحده).
export function horseSheet(state: State, month: string): [string[], unknown[][]] {
  // إسطبلي (D-129): شهر مقفل أو مفتوح للتعديل: باسم صاحب الخيل في ذلك الشهر، كتقريره.
  const s = monthOwnership(monthState(state, month), month), listed = new Set(financialSummary(state, month).horses.map((h) => h.id));
  const headers = [
    t("horses"),
    t("owner"),
    t("status"),
    t("registration"),
    t("boardingFees"),
    t("services"),
    t("priorMonthsBoarding"),
    // إسطبلي (الجولة ٣١، م٤): «خدمات عن أشهر سابقة» عمود مستقل.
    t("priorMonthsServices"),
    t("paymentsReceivedThisMonth"),
    t("horseBalanceThroughMonth", { month: formatMonthName(month) }),
    t("feedForHorses"), t("horseSupplies2"), t("usedForHorses"),
    t("operatingExpenses"),
    FINANCE.care,
    FINANCE.result,
    t("costCompleteness"),
  ];
  const OUTSTANDING = headers.indexOf(t("horseBalanceThroughMonth", { month: formatMonthName(month) }));
  const rows = s.horses.filter((h) => listed.has(h.id)).flatMap((h) => {
    const c = withMonthBalance(horseFinance(state, h, month), state, h, month, businessDay(new Date().toISOString()));
    const row: unknown[] = [
      h.name,
      h.ownerName,
      statusLabels()[h.status] || h.status,
      h.registrationNum,
      c.expected,
      c.serviceExpected,
      c.priorBoarding,
      c.priorServices,
      c.cash,
      c.outstanding,
      c.horseFeed ?? t("breakdownUnavailable"), c.horseSupply ?? t("breakdownUnavailable"), c.horseFeed != null ? c.food : t("breakdownUnavailable"),
      c.other,
      c.total,
      c.margin,
      c.complete ? t("complete") : c.missing.join(t("label")),
    ];
    // إسطبلي (الجولة الخامسة، البند 18): حصة كل مالك سابق سطر باسمه: المتبقي عليه وحده، بلا إيراد ولا تكلفة (في سطر الخيل).
    return [row, ...previousMonthBalances(state, h, month, businessDay(new Date().toISOString())).map((x) => headers.map((_, i) => i === 0 ? h.name : i === 1 ? x.ownerName : i === 2 ? t("previousOwner") : i === OUTSTANDING ? x.outstanding : ""))];
  });
  return [headers, rows];
}
