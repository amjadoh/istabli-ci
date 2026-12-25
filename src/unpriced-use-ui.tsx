// إسطبلي (الجولة السادسة، العطل 68، D-131): أصناف صُرفت بلا سعر (ولو حُذفت من المخزون): اسمها وكميتها، وزر يحدد السعر لمالك الإسطبل ونائبه (P-055).
import type { State } from "../functions/src/domain";
import { unpricedUse, type UnpricedItem } from "../functions/src/unpriced-use";
import { displayQuantity } from "./format";
import { unitInText } from "./display-unit";
import { language, t } from "./i18n";

/** «لا يُحسب صافي الشهر قبل تحديد سعر ما صُرف من: شعير، نشارة». تقرير محفوظ قبل حفظ الأسماء: الرسالة العامة. */
export const unpricedUseText = (items?: { name: string }[]) => items?.length
  ? t("stockUseUnpricedItems", { items: items.map((x) => x.name).join(language === "ar" ? "، " : ", ") }) : t("theValueOfStockUsedThisMonth");
export function UnpricedUse({ state, itemId, onPrice }: { state: State; itemId?: string; onPrice?: (item: UnpricedItem) => void }) {
  const items = unpricedUse(state).filter((x) => !itemId || x.id === itemId);
  if (!items.length) return null;
  return <section className="notice warning unpriced-use" aria-label={t("unpricedUseTitle")}>
    <b>{t("unpricedUseTitle")}</b>
    {items.map((x) => <p key={x.id}><bdi dir="auto">{x.name}</bdi>{x.deleted && <> ({t("itemDeleted")})</>} · {displayQuantity(x.quantity)} {unitInText(x.unit)}
      {onPrice && <> <button type="button" className="button outline small" onClick={() => onPrice(x)}>{t("setUsedStockPrice")}</button></>}</p>)}
    {!onPrice && <p className="small">{t("unpricedUseOwnerOnly")}</p>}
  </section>;
}
