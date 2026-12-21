import { Unit } from "./display-unit";
import { countForm } from "./i18n";
import { t } from "./i18n";
import type { InventoryNeeds, ItemNeeds } from "../functions/src/inventory-needs";
import type { ItemRunway } from "../functions/src/inventory-runway";
import { displayAmount, displayDate, displayNumber, displayQuantity } from "./format";
import { coverageText } from "./stock-overview";

export function InventoryDashboard({ needs }: { needs: InventoryNeeds }) {
  return <section className="inventory-dashboard" aria-label={t("inventoryRequirements")}>
    {/* إسطبلي (الجولة ٢٩): المدى «من … إلى …» بالكلمات، فلا يُقرأ مقلوبًا حين يتجاور تاريخان لاتينيان في سطر عربي. */}
    <div className="inventory-period"><span>{t("remainingFeedRequirement")}</span><h2>{t("dateRange", {from: displayDate(needs.today), to: displayDate(needs.end)})}</h2><small>{t("currentMonth")} {t("dateRange", {from: displayDate(needs.start), to: displayDate(needs.end)})}</small></div>
    <div className="inventory-metrics"><div><span>{t("itemsToBuy")}</span><strong>{displayNumber(needs.needCount)} <small>{t("outOf")} {displayNumber(needs.items.length)}</small></strong></div><div><span>{t("expectedPurchases")}</span><strong>{displayAmount(needs.cost)} <small>{t("currency")}</small></strong>{(needs.missingPrices || needs.incomplete) && <small>{t("incompleteEstimate")}</small>}</div></div>
    {needs.incomplete && <p className="notice">{t("someFeedingPlansNeedDatesOnlyScheduled")}</p>}
    {needs.missingPrices && <p className="notice">{t("enterMissingItemPricesToCalculateExpected")}</p>}
  </section>;
}

export function InventoryRunwayPanel({ item, today, horizonEnd, name=t("item") }: { item: ItemRunway; today: string; horizonEnd: string; name?:string }) {
  const incomplete=item.incomplete,empty=item.emptyNow,covered=item.lastCoveredDate||horizonEnd;
  return <section className={`inventory-runway ${incomplete||empty||item.stockoutDate&&item.stockoutDate<=today ? "short" : ""}`} aria-label={t("howLongStockWillLast")}>
    <h3>{incomplete?t("inventorydashboardText4", {value1: name}):empty?t("inventorydashboardText3", {value1: name}):item.status==="no_consumption"?t("inventorydashboardText2", {value1: name}):item.stockoutDate&&item.stockoutDate<=today?t("inventorydashboardText1", {value1: name}):<>{name} {coverageText(today,covered,item.status==="beyond_horizon")}</>}</h3>
    <p className="small muted">{t("basedOnCurrentStockAndRecordedFeeding")}</p>
  </section>;
}

export function InventoryItemNeeds({ item, end }: { item: ItemNeeds; end: string }) {
  const coverage = item.remaining > 0 ? Math.max(0, Math.min(100, item.available / item.remaining * 100)) : item.available >= 0 ? 100 : 0;
  return <div className="inventory-need" aria-label={t("feedRequiredForThisItem")}>
    <div className="inventory-quantities"><div><span>{t("inStockNow")}</span><strong>{displayQuantity(item.stock)} <small><Unit value={item.unit} /></small></strong></div><div><span>{t("requiredThrough")} {displayDate(end)}</span><strong>{displayQuantity(item.remaining)} <small><Unit value={item.unit} /></small></strong></div></div>
    <div className="inventory-coverage" role="progressbar" aria-label={t("feedCoverage")} aria-valuenow={Math.round(coverage)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${coverage}%` }}/></div>
    {item.pending > 0 && <p className="notice small">{t("reservedForAnEarlierUnfinishedDeduction")} {displayQuantity(item.pending)} <Unit value={item.unit} />{t("availableForUpcomingUse")} {displayQuantity(item.available)} <Unit value={item.unit} />.</p>}
    {item.shortage>0&&<div className="inventory-shortage short"><span>{t("quantityToBuy")}</span><strong>{displayQuantity(item.shortage)} <Unit value={item.unit} /></strong></div>}
    <details className="inventory-breakdown"><summary>{t("detailsAndHorseUse")}</summary>
      <dl><div><dt>{t("scheduledMonthlyRequirement")}</dt><dd>{displayQuantity(item.cycleQuantity)} <Unit value={item.unit} /></dd></div>
      {item.conversion !== 1 && <div><dt>{t("equivalentPurchaseQuantity")}</dt><dd>{displayQuantity(item.purchaseQuantity)} <Unit value={item.purchaseUnit} /></dd></div>}
      <div><dt>{t("estimatedShortageCost")}</dt><dd>{item.cost === undefined && item.shortage > 0 ? t("noPriceRecorded") : t("AppText11", {value1: displayAmount(item.cost || 0)})}</dd></div></dl>
      {item.horses.map(h => <div className="inventory-horse" key={h.id}><div><b><bdi dir="auto">{h.name}</bdi></b><strong>{displayQuantity(h.quantity)} <Unit value={item.unit} /></strong></div><small>{displayNumber(h.dates.length)} {countForm("datesRemaining", h.dates.length)} {h.dates.length > 4 ? `${displayDate(h.dates[0])} — ${displayDate(h.dates.at(-1))}` : h.dates.map(displayDate).join(t("label"))}</small></div>)}
      {!!item.unscheduled.length && <p className="notice small">{t("unscheduledDates")} {item.unscheduled.join(t("label"))}{t("theseQuantitiesAreExcludedFromTheRequirement")}</p>}
      {!item.horses.length && !item.unscheduled.length && <p className="muted small">{t("noMealsRemainForThisItemThrough")}</p>}
      <p className="muted small">{t("includesRemainingDatesThroughMonthEndAnd")}</p>
    </details>
  </div>;
}
