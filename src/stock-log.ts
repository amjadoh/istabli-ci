import type { Row } from "../functions/src/domain";
import { t } from "./i18n";

/** إسطبلي (العطل 44، D-131): سطر حركة الصنف باسمها: كان نقص الجرد مكتوبًا «صرف 0.5». `sign`: هل زاد المتوفر أو نقص. */
export function stockMovement(m: Row): { label: string; sign: "+" | "−" | "" } {
  const sign = !Number(m.amount) ? "" : m.type === "add" ? "+" : "−";
  const count = () => t(!Number(m.amount) ? "countMatched" : m.type === "add" ? "countSurplus" : "countShortage");
  switch (m.movementKind) {
    case "purchase": return { label: t(m.payLater ? "payLaterPurchase" : "paidPurchase"), sign };
    case "purchase_correction": return { label: t("correctPurchase2"), sign };
    case "reconciliation": return { label: count(), sign };
    // أول «تأكيد المتوفر»: لصنف له متوفر مسجّل فرقه جرد، ولأول رصيد تأكيد.
    case "feeding_activation": return { label: Number(m.previousBalance) ? count() : t("stockConfirmed"), sign };
    case "feeding": return { label: t("automaticUseOn"), sign };
    case "feeding_correction": return { label: t("useReversed"), sign };
    case "use_valuation": case "opening_valuation": return { label: t("stockPriced"), sign: "" };
  }
  return { label: m.type === "add" ? t("correctionAddition") : t("used2"), sign };
}
/** الأحدث أولًا بوقت تسجيلها (المعرّفات عشوائية، فقلب ترتيب القراءة لا يرتّبها)، والمتساويان بالرصيد الناتج لا يُعرف أسبقهما فيبقيان كما وصلا. */
export const stockMovements = (rows: Row[], itemId: string) =>
  rows.filter((m) => m.mealTypeId === itemId).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
