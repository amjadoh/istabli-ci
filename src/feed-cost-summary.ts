import { ar } from "./i18n/ar";
import { t } from "./i18n";
import {FINANCE} from "./i18n/finance";
import type {Row} from "../functions/src/domain";

/** نقرأ تفصيل الشهر المحفوظ كما هو، بما فيه التسويات القديمة والأجزاء غير المسعرة. */
export function feedCostSummary(horses: { food: number; foodItems?: Row[] }[]) {
  const amounts = new Map<string,number>();
  let lastPrice = false, unpriced = false;
  const add = (label: string, cents: number) => amounts.set(label,(amounts.get(label) || 0) + cents);
  for (const horse of horses) {
    let explained = 0;
    for (const item of horse.foodItems || []) {
      const cents = Math.round(item.amount * 100);
      explained += cents;
      add(item.unit === ar.adjustment ? t("earlierCostAdjustment") : item.frequency === "recorded" ? FINANCE.recordedFeed : FINANCE.plannedFeed,cents);
      lastPrice ||= !!item.batchPortions?.some((p: Row) => p.lastPrice);
      unpriced ||= item.uncostedQuantity > 0;
    }
    const unknown = Math.round(horse.food * 100) - explained;
    if (unknown) add(t("breakdownUnavailable"),unknown);
  }
  return {rows: Array.from(amounts,([name,cents]) => ({name,amount:cents/100})), lastPrice, unpriced};
}
