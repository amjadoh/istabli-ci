// إسطبلي (مراجعة الجولة ٣٠، م-2 ون-1): ورقة «الخيل» في ملف Excel، دالة خالصة تُختبر بلا ملف.
// - «رسوم الإيواء» = رسوم إيواء الشهر الفعلية كما في البطاقة والكشف (horseFinance.expected)، لا آخر رسوم متفق عليها
//   (قد تسري من شهر قادم بعد ق-3).
// - «الخدمات» و«رسوم إيواء عن أشهر سابقة» عمودان مستقلان، ولا عمود «دخل الخيل» بجانبها (قرار المنسق: اسم واحد لكل معنى).
import type { State } from "../functions/src/domain";
import { horseFinance } from "../functions/src/finance";
import { businessDay } from "../functions/src/dates";
import { withMonthBalance } from "./owner-statement";
import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import { statusLabels } from "./record-labels";

// إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): الورقة كاملة دائمًا (التصدير لمالك الإسطبل وحده).
export function horseSheet(s: State, month: string): [string[], unknown[][]] {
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
    FINANCE.horseBalance + t("monthEnd2"),
    t("feedForHorses"), t("horseSupplies2"), t("usedForHorses"),
    t("operatingExpenses"),
    FINANCE.care,
    FINANCE.result,
    t("costCompleteness"),
  ];
  const rows = s.horses.map((h) => {
    const c = withMonthBalance(horseFinance(s, h, month), s, h, month, businessDay(new Date().toISOString()));
    return [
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
  });
  return [headers, rows];
}
