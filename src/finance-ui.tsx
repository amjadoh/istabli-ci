import { savedName } from "./item-names";
import { Unit } from "./display-unit";
import { ar as domainLabels } from "./i18n/ar";
import { t,costReason } from "./i18n";
import { horseMonthBalance, horseStatement } from "./owner-statement";
import { FINANCE } from "./i18n/finance";
import { dueInMonthLabel, incomeParts } from "./account-labels";
import { netWords } from "./net-status";
import { TERMS } from "./terms";
import { useEffect, useState } from "react";
import {
  ArrowUpLeft,
  TrendingDown,
  TrendingUp,
  Wallet,
  Receipt,
  AlertCircle,
} from "lucide-react";
import type { Row, State } from "./service";
import { financialSummary, horseFinance, monthEnd } from "../functions/src/finance";
import { horseAccount } from "../functions/src/accounts";
import { businessDay } from "../functions/src/dates";
import { money } from "../functions/src/domain";
const today = () => businessDay(new Date().toISOString());
import {
  displayAmount, displayDate, displayUpcoming,
  displayMonth, displayMonthName,
  displayNumber,
  displayPrice,
  displayQuantity,
  countPhrase,
} from "./format";

export const amount = displayAmount;
/** إسطبلي (الجولة ٣٢، A-21، الصف 60 وglossary.md:40): صافي الخيل «فائض {المبلغ} ر.س» أو «عجز {المبلغ} ر.س» أو «توازن» بلا مبلغ. */
export const horseNetText = (net: number) => netWords(net, (value) => amount(value) + t("sar2"));
export function FeedCostDetails({item}:{item:any}) {
  if(item.frequency==='recorded') return <span><bdi dir="auto">{item.name}</bdi>: {displayQuantity(item.quantity)} <Unit value={item.unit} /> = {amount(item.amount)} {t("currency")}
    {item.batchPortions?.map((p:any,i:number)=><span key={i}> · {displayQuantity(p.quantity)} <Unit value={item.purchaseUnit||t("purchaseUnit2")} /> {t("fromItsBatch")} {p.unvalued?t("unpriced"):t("AppText11", {value1: amount(p.valueCents/100)})}</span>)}</span>;
  return <span><bdi dir="auto">{item.name}</bdi>: {displayQuantity(item.quantity)} <Unit value={item.unit} />{(item.frequency==='monthly'||item.frequency==='weekly')?t("use"):t("day2")} × {displayPrice(item.rate)} × {countPhrase(item.count, item.frequency === "monthly" || item.frequency === "weekly" ? "time" : "day")} = {amount(item.amount)} {t("currency")}</span>;
}
export function HorsePhoto({
  horse,
  large = false,
}: {
  horse: Row;
  large?: boolean;
}) {
  const source =
    typeof horse.photoURL === "string"
      ? horse.photoURL
      : horse.imageUrl || horse.imageURL || "";
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);
  const safe = /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(source);
  return (
    <div className={`horse-photo ${large ? "large" : ""}`}>
      {safe && !failed ? (
        <img
          src={source}
          alt={t("financeuiText7", {value1: horse.name})}
          onError={() => setFailed(true)}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-label={t("noHorsePhoto")}
        >
          <path d="m6 21 1-7-3-3 5-7 4 2 4-2 3 6-6 3-1 8M9 4l1-3 3 5M7 14l7-1" />
        </svg>
      )}
    </div>
  );
}
/** Cost warnings in one short line. The open month is never "fully recorded"
 * before it ends, so that notice is kept for closed months only. */
export function costWarnings(missing: string[], month: string) {
  const current = month >= today().slice(0, 7);
  const names = (prefixes: string[]) => [...new Set(missing
    .filter((m) => prefixes.some((p) => m.startsWith(p)))
    .map((m) => m.slice(m.indexOf(":") + 1).trim()))];
  const unpriced = names([domainLabels.incompleteBatchCost, domainLabels.previousFeedPriceUnavailable]);
  const inactive = names([domainLabels.feedDeductionDisabled]);
  const partial = current ? [] : names([domainLabels.recordedFeedDoesNotCoverTheFull]);
  const known = [domainLabels.incompleteBatchCost, domainLabels.previousFeedPriceUnavailable, domainLabels.feedDeductionDisabled, domainLabels.recordedFeedDoesNotCoverTheFull];
  const other = missing.filter((m) => !known.some((p) => m.startsWith(p)));
  return { unpriced, inactive, partial, other,
    any: unpriced.length + inactive.length + partial.length + other.length > 0 };
}
export function HorseFinancialPanel({
  state,
  horse,
  month,
  staff,
  figures,
  onOpenInventory,
}: {
  state: State;
  horse: Row;
  month: string;
  staff: boolean;
  figures?: ReturnType<typeof horseFinance>;
  onOpenInventory?: (itemName: string) => void;
}) {
  const f = figures || horseFinance(state, horse, month);
  const end = monthEnd(month), day = [today(), end].sort()[0];
  const basis = state.financialPeriods.find(p => p.closed && p.id === month)?.basis;
  const reportState = basis ? { ...state, ...basis } : state;
  const account = f.privateHorse ? undefined : horseAccount(reportState, horse, day, end);
  const items = account?.items || [];
  // إسطبلي (فحص TestSprite D3): «القادم» من horseStatement كالكشف ورئيسية المالك، بكامل بنود أول موعد.
  const statement = account ? horseStatement(reportState, horse, day, account) : undefined;
  const future = statement?.upcoming || [];
  const late = money(items
    .filter((x) => x.remaining > 0 && x.dueDate < day).reduce((n, x) => n + x.remaining, 0));
  // إسطبلي (العطل 9): الرقم نفسه في رئيسية مالك الخيل والكشف. تقرير محفوظ (`figures`) يبقى بأرقامه.
  const monthBalance = figures ? null : horseMonthBalance(state, horse, month, today());
  const balance = monthBalance?.total ?? f.outstanding;
  const laterLine = monthBalance && monthBalance.later > 0
    ? <small className="muted balance-later">{t("balanceExcludesLater", { amount: amount(monthBalance.later), date: displayDate(monthBalance.laterDate) })}</small> : null;
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState(false);
  if (!staff)
    return (
      <section className="horse-finance">
        <div className="section-heading compact">
          <h2>{t("account")} <bdi dir="auto">{horse.name}</bdi></h2>
          <span className="pill">{displayMonth(month)}</span>
        </div>
        <div className="finance-mini-grid">
          {/* إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر): «دخل الخيل» سطران كبطاقة القائمة: «رسوم الإيواء» و«الخدمات» (يُخفى إن كان صفرًا). */}
          {!f.privateHorse && incomeParts(f).map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{amount(value)} <small>{t("currency")}</small></b>
            </div>
          ))}
          {/* إسطبلي (العطل 9): «مصروفات على المالك» داخلة في المتبقي، فلها مربعها بجانب الإيواء والخدمات. */}
          {!f.privateHorse && f.recoveredExpected > 0 && (
            <div data-figure="owner-billed">
              <span>{t("ownerBilledExpenses")}</span>
              <b>{amount(f.recoveredExpected)} <small>{t("currency")}</small></b>
            </div>
          )}
          {!f.privateHorse && (
            <div>
              <span>{t("paymentsReceivedThisMonth")}</span>
              <b>{amount(f.cash)} <small>{t("currency")}</small></b>
            </div>
          )}
          {!f.privateHorse && (
            <div className="hc-collect">
              <span>{FINANCE.horseBalance} {t("monthEnd")}</span>
              <b data-figure="balance" className={late > 0 ? "value-negative" : balance > 0 ? "" : "value-positive"}>
                {amount(balance)} <small>{t("currency")}</small>
              </b>
              {f.advanceCredit > 0 && <small>{FINANCE.credit} {amount(f.advanceCredit)} {t("currency")}</small>}
              {laterLine}
              {balance > 0 && (
                <small className={late > 0 ? "value-negative" : "muted"}>
                  {late > 0 ? t("AppText13", {value1: FINANCE.late, value2: amount(late)}) : !statement?.dueToday && statement?.incurred ? dueInMonthLabel(day.slice(0, 7)) : future.length ? FINANCE.next + " " + displayUpcoming(future) : FINANCE.today}
                </small>
              )}
            </div>
          )}
        </div>
      </section>
    );
  const cost = {foodItems: f.foodItems || [], expenseItems: f.expenseItems || []};
  const warn = costWarnings(f.missing || [], month);

  const result = f.privateHorse ? f.total : f.margin;
  return (
    <section className="horse-finance horse-card-finance">
      <div className="hc-head">
        <h2>{t("account")} {displayMonth(month)}</h2>
        <span>{t("stableManagementOnly")}</span>
      </div>
      {/* إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر): «دخل الخيل» صار «رسوم الإيواء» و«الخدمات» كبطاقة القائمة؛
          وحين يزيد عدد المربعات على ثلاثة ينزل «صافي الخيل» سطرًا كاملًا تحتها. */}
      <div className={`hc-tiles ${f.privateHorse ? "single" : incomeParts(f).length > 1 ? `split split-${incomeParts(f).length + 1}` : ""}`}>
        {!f.privateHorse && incomeParts(f).map(([label, value], i) => (
          <div className="hc-tile" data-figure={i ? "income-part" : "revenue"} key={label}>
            <small>{label}</small>
            {/* إسطبلي (الجولة ٣٣): مبلغ المربع بعملته «ر.س» كبقية المربعات. */}
            <b>{amount(value)} <small>{t("currency")}</small></b>
          </div>
        ))}
        <div className={`hc-tile ${f.privateHorse ? "hc-result" : ""}`} data-figure="cost">
          <small>{f.privateHorse ? FINANCE.care + t("stableOwned3") : FINANCE.care}</small>
          <b>{amount(f.total)} <small>{t("currency")}</small></b>
        </div>
        {!f.privateHorse && (
          <div className={`hc-tile hc-result ${result < 0 ? "negative" : ""}`} data-figure="result">
            <small>{FINANCE.result}</small>
            {/* إسطبلي (الجولة ٣٢، A-21، الصف 60): «فائض / عجز {المبلغ}» و«توازن» بلا مبلغ، لا رقم خام. */}
            <b>{horseNetText(result)}</b>
          </div>
        )}
      </div>
      {warn.any && (
        <div className="hc-warn" role="note">
          <div>
            <b>{warn.unpriced.length ? t("someFeedItemsHaveNoRecordedPrice") : t("incompleteCost")}</b>
            <span>
              {[
                warn.unpriced.length ? t("financeuiText6", {value1: warn.unpriced.join(t("label"))}) : "",
                warn.inactive.length ? t("financeuiText5", {value1: warn.inactive.join(t("label"))}) : "",
                warn.partial.length ? t("financeuiText4", {value1: warn.partial.join(t("label"))}) : "",
                ...warn.other.map(costReason),
              ].filter(Boolean).join(" · ")}
              {t("theActualCostMayBeHigher")}
            </span>
          </div>
          {onOpenInventory && (warn.unpriced[0] || warn.inactive[0]) && (
            <button type="button" className="button small" onClick={() => onOpenInventory(warn.unpriced[0] || warn.inactive[0])}>
              {t("openInventoryItem")}
            </button>
          )}
        </div>
      )}
      <button type="button" className="hc-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t("hideDetails") : t("showDetails")}
      </button>
      {open && (
        <div className="hc-details">
          {!f.privateHorse && f.advanceCredit > 0 && <p>{FINANCE.credit} {amount(f.advanceCredit)} {t("currency")}</p>}
          {!f.privateHorse && <p className="hc-collect">{t("paymentsReceivedThisMonth")} {amount(f.cash)} {t("sar")} {/* إسطبلي (مراجعة الجولة ٢٧، ح-13): «المتبقي على هذا الخيل» وحده صار في الكشف حتى اليوم؛ رقم البطاقة حتى نهاية الشهر فيُسمّى بمداه كالمربع أعلاه. */}{t("horseBalanceThroughMonth", { month: displayMonthName(month) })} <b data-figure="balance">{amount(balance)}</b> {t("currency")}{late > 0 && <> · {FINANCE.late} {amount(late)} {t("currency")}</>}</p>}
          {!f.privateHorse && (
            <>
              <h3>{t("boardingAndServices")}</h3>
              <table><tbody>
                <tr><td>{t("boardingFees")}</td><td>{amount(f.expected)}</td></tr>
                {Number((f as any).serviceExpected || 0) > 0 && <tr><td>{t("services")}</td><td>{amount((f as any).serviceExpected)}</td></tr>}
                {Number((f as any).priorBoarding || 0) > 0 && <tr><td>{t("priorMonthsBoarding")}</td><td>{amount((f as any).priorBoarding)}</td></tr>}
                {Number((f as any).priorServices || 0) > 0 && <tr><td>{t("priorMonthsServices")}</td><td>{amount((f as any).priorServices)}</td></tr>}
                {f.recoveredExpected > 0 && <tr><td>{t("ownerBilledExpenses")}</td><td>{amount(f.recoveredExpected)}</td></tr>}
              </tbody></table>
            </>
          )}
          <h3>{t("usedForHorses")}</h3>
          {f.horseFeed == null ? <p>{t("breakdownUnavailable")}</p> : <p>{t("feed")} {amount(f.horseFeed)} {t("horseSupplies")} {amount(f.horseSupply)}</p>}
          <p data-figure="food">{f.horseFeed==null ? t("savedFeedCost") : t("usedForHorses")} {amount(f.food)} {t("currency")}</p>
          <h3>{t("expenses")}</h3>
          <table><tbody>
            {cost.expenseItems.map((e, i) => (
              <tr key={i}>
                <td><bdi dir="auto">{savedName(e.name)}</bdi><small>{t("horseSShareOf")} {amount(e.monthlyTotal)} {t("currency")}</small></td>
                <td>{amount(e.amount)}</td>
              </tr>
            ))}
            {!cost.expenseItems.length && <tr><td>{t("noExpensesForThisHorse")}</td><td>{amount(0)}</td></tr>}
          </tbody></table>
          {!f.privateHorse && (
            <>
              <h3>{t("horseBalanceThroughMonth", { month: displayMonthName(month) })}</h3>
              <table><tbody>
                <tr><td>{t("boardingFees")}</td><td>{amount(monthBalance?.boarding ?? f.boardingOutstanding)}</td></tr>
                {monthBalance ? <>
                  <tr><td>{t("services")}</td><td>{amount(monthBalance.services)}</td></tr>
                  <tr><td>{t("ownerBilledExpenses")}</td><td>{amount(monthBalance.expenses)}</td></tr>
                </> : <tr><td>{t("otherServicesAndExpenses")}</td><td>{amount(f.extrasOutstanding)}</td></tr>}
                {(monthBalance?.opening ?? f.openingOutstanding) > 0 && <tr><td>{t("openingBalanceRow")}</td><td>{amount(monthBalance?.opening ?? f.openingOutstanding)}</td></tr>}
              </tbody></table>
              {laterLine}
            </>
          )}
          <button type="button" className="hc-how" onClick={() => setHow(!how)}>{t("howIsCostCalculated")}</button>
          {how && (
            <p className="small muted">
              {t("feedCostUsesRecordedQuantitiesBoardingDays")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
/** إسطبلي (الجولة ٣٣ الإصلاح، B-06): الشهر بلا تقرير محفوظ وغير مقفل: يظهر زر «حفظ تقرير الشهر» وسطر «الشهر الجاري مفتوح…» بالشرط نفسه. */
export const monthReportOpen = (state: Pick<State, "financialReports" | "financialPeriods">, month: string) =>
  !state.financialReports.some((r) => r.id === month) && !state.financialPeriods.some((p) => p.id === month && p.closed);
export function FinancialDashboard({
  state,
  month,
  onGo,
  onHorse,
  onSave,
  admin,
}: {
  state: State;
  month: string;
  onGo: (page: string) => void;
  onHorse: (h: Row) => void;
  onSave: () => void;
  admin: boolean;
}) {
  const live = financialSummary(state, month);
  const closed = state.financialPeriods.find((p) => p.id === month && p.closed);
  const tracking = state.financialPeriods.length > 0;
  const saved = state.financialReports.find((r) => r.id === month);
  const [showSaved, setShowSaved] = useState(false);
  useEffect(() => setShowSaved(false), [month]);
  const f = showSaved && saved ? (saved.summary as typeof live) : live;
  // إسطبلي (D-016، D-110): دفعات الزوار تدخل النقد المستلم وصافي النقد بتاريخ الدفع (ملخص محفوظ قبل D-110 فيه «visitors» نقدًا).
  const visitorIn = Number((f as any).visitorCash ?? (f as any).visitors ?? 0);
  const cashIn = Math.round((f.collected + visitorIn) * 100) / 100, cashNet = Math.round((f.cashBalance + visitorIn) * 100) / 100;
  return (
    <>
      <section className="finance-headline">
        <p className="eyebrow">{t("stableOverview")} {displayMonth(month)}</p>
        {closed ? (
          <p className="notice">
            {t("automaticallyClosedMonthPricesQuantitiesAndAccounts")}
          </p>
        ) : (
          <p className="small muted">
            {tracking &&
            month < state.financialPeriods.map((p) => p.id).sort()[0]
              ? t("periodBeforeAutomaticSavingBeganFiguresAre")
              : monthReportOpen(state, month) ? t("theCurrentMonthIsOpenItWill") : null}
          </p>
        )}
        <h2>{TERMS.cashDifference}</h2>
        <div
          className={`headline-amount ${cashNet < 0 ? "value-negative" : "value-positive"}`}
        >
          {cashNet < 0 ? <TrendingDown /> : <TrendingUp />}
          <strong>{amount(cashNet)}</strong>
          <span>{t("currency")}</span>
        </div>
        <p>
          {t("received")} {amount(cashIn)} {t("paidOut")} {amount(f.paid)} {t("currency")}
        </p>
        <p className="small muted">
          {t("basedOnRecordedPaymentDatesIncludingStock")}
        </p>
      </section>
      <div className="dashboard-grid finance-grid">
        <button className="stat gold" onClick={() => onGo("income")}>
          <Wallet />
          <span>{t("receivedFromOwners")}</span>
          <strong>{amount(f.collected)}</strong>
          <small>{t("actualReceiptsThisMonth")}</small>
        </button>
        <button className="stat" onClick={() => onGo("inventory")}>
          <Receipt />
          <span>{t("paidForStock")}</span>
          <strong>{amount(f.inventoryPaid || 0)}</strong>
          <small>{t("paymentsTowardStockPurchases")}</small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>{t("paidForSalaries")}</span>
          <strong>{amount(f.salaryPaid || 0)}</strong>
          <small>{t("actualPayments")}</small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>{t("paidForOtherExpenses")}</span>
          <strong>{amount(f.otherPaid ?? f.paid)}</strong>
          <small>{t("suchAsVeterinaryCareAndServices")}</small>
        </button>
      </div>
      <section className="card">
        <h2>{t("boardingAndExpectedCosts")}</h2>
        <div
          className={`profit-banner ${f.operatingBalance < 0 ? "negative" : "positive"}`}
        >
          <span>
            {f.operatingBalance < 0 ? t("estimatedOperatingShortfall") : t("estimatedOperatingSurplus")}
          </span>
          <strong>{amount(f.operatingBalance)} {t("currency")}</strong>
        </div>
        <p className="small muted">
          {t("boardingAndServicesLessRecordedStockUse")}{" "}
          {f.incompleteCount
            ? t("costsAreIncompleteBecauseFeedDataIs")
            : t("estimateBasedOnTheFeedingPlanBoarding")}
        </p>{" "}
        {state.mealTypes.some(m=>m.batchCostFrom && m.batchCostFrom.slice(0,7)<=month) && <p className="notice">{t("feedCostIncludesQuantitiesThroughTheLast")}</p>}
      </section>
      <div className="dashboard-grid finance-grid">
        <button className="stat dark" onClick={() => onGo("income")}>
          <Wallet />
          <span>{FINANCE.stableDue}</span>
          <strong>{amount(f.revenue)}</strong>
          <small>
            {t("boardingFees")} {amount(f.expected)}
            {Number(f.priorBoarding || 0) > 0 ? ` · ${t("priorMonthsBoarding")} ${amount(f.priorBoarding)}` : ""}
            {Number((f as any).priorServices || 0) > 0 ? ` · ${t("priorMonthsServices")} ${amount((f as any).priorServices)}` : ""}
            {f.recoveries ? t("financeuiText3", {value1: amount(f.recoveries)}) : ""}
          </small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>{t("estimatedOperatingCost")}</span>
          <strong>{amount(f.total)}</strong>
          <small>
            {t("feed")} {amount(f.feeding)} {t("operations3")} {amount(f.other)}
          </small>
        </button>
        <button className="stat gold" onClick={() => onGo("income")}>
          <Wallet />
          <span>{t("paymentsReceivedThisMonth")}</span>
          <strong>{amount(cashIn)}</strong>
          <small>{t("basedOnTheDateActuallyReceived")}</small>
        </button>
        <button className="stat" onClick={() => onGo("income")}>
          <AlertCircle />
          <span>{t("outstanding4")}</span>
          <strong className={f.outstanding ? "value-negative" : ""}>
            {amount(f.outstanding)}
          </strong>
          <small>{countPhrase(f.debtCount, "horse")} {t("horsesThroughMonthEndIncludingPreviousDues")}</small>
        </button>
      </div>
      <div className="quick-actions">
        <button className="button gold" onClick={() => onGo("income")}>
          {t("recordPayment3")}
        </button>
        <button className="button outline" onClick={() => onGo("expenses")}>
          {t("payExpense")}
        </button>
        <button className="button outline" onClick={() => onGo("horses")}>
          {t("horseAccounts")}
        </button>
      </div>
      <section className="card cash-card">
        <h2>{t("coverageOfMonthlyCommitments")}</h2>
        <div
          className={`profit-banner ${f.fundingBalance < 0 ? "negative" : "positive"}`}
        >
          <span>
            {f.fundingBalance < 0
              ? t("expectedShortfallAgainstCommitments")
              : t("surplusAfterExpectedCommitments")}
          </span>
          <strong>
            {amount(f.fundingBalance)} <small>{t("currency")}</small>
          </strong>
        </div>
        <p className="small muted">
          {t("expectedTotalFromOwners")} {amount(f.revenue)} {t("salariesOperationsAndRecurringStockPurchases")} {amount(f.plannedPayments)} {t("sarThisPaymentPlanIsSeparateFrom")}
        </p>
        <div className="spread">
          <h2>{t("paymentsReceivedAndRecordedPaymentsOut")}</h2>
          <span className="pill">{t("cashMovement")}</span>
        </div>
        <div className="ledger">
          <span>{t("paymentsReceivedThisMonth")}</span>
          <b>{amount(cashIn)} {t("currency")}</b>
          <span>{t("actualPaymentsOutThisMonth")}</span>
          <b>{amount(f.paid)} {t("currency")}</b>
        </div>
        <div
          className={`profit-banner ${cashNet < 0 ? "negative" : "positive"}`}
        >
          <span>
            {cashNet < 0 ? t("recordedCashShortfall") : t("recordedCashSurplus")}
          </span>
          <strong>
            {amount(cashNet)} <small>{t("currency")}</small>
          </strong>
        </div>
        <p className="small muted">
          {t("differenceBetweenRecordedReceiptsAndPaymentsOnly")}
        </p>
        {!f.expensePaymentCount && (
          <p className="notice warning">
            {t("noExpensePaymentsRecordedThisMonthRecord")}
          </p>
        )}
        <button className="button outline" onClick={() => onGo("expenses")}>
          {t("recordExpensePayment")} <ArrowUpLeft size={16} />
        </button>
      </section>
      <section className="card">
        <div className="spread">
          <h2>{t("expensesByFrequency")}</h2>
          <button className="text-button" onClick={() => onGo("expenses")}>
            {t("details")}
          </button>
        </div>
        <dl className="ledger">
          <dt>{t("salariesOperationsAndServices")}</dt>
          <dd>{amount(f.other)} {t("currency")}</dd>
          <dt>{t("stockPurchases")}</dt>
          <dd>{amount(f.purchases)} {t("currency")}</dd>
          <dt>{t("totalEstimatedCommitments")}</dt>
          <dd>{amount(f.plannedPayments)} {t("currency")}</dd>
        </dl>
        <p className="small muted">
          {t("invoicesForAnItemCoverItsPlanned")}
        </p>
        {f.unallocatedOperating > 0 && (
          <p className="warning small">
            {t("stableCostsInclude")} {amount(f.unallocatedOperating)} {t("sarUnallocatedToActiveHorsesThisPeriod")}
          </p>
        )}
      </section>
      <section className="card attention-card">
        <h2>{t("needsFollowUp")}</h2>
        {f.incompleteCount > 0 && (
          <p className="warning">
            {t("horsesWithIncompleteFeedData")} {countPhrase(f.incompleteCount, "horse")}
          </p>
        )}
        {f.lossCount > 0 && (
          <p className="value-negative">
            {t("horsesWhoseCostsExceedIncome")} {countPhrase(f.lossCount, "horse")}
          </p>
        )}
        {f.unpaidExpenseCount > 0 && (
          <p>{t("expensesForThisPeriodRemainUnpaid")} {countPhrase(f.unpaidExpenseCount, "expense")}</p>
        )}
        {f.horses
          .filter(
            (h) =>
              h.outstanding > 0 || !!h.previousOwners?.some((x) => x.outstanding > 0) ||
              (h.active && (!h.complete || (!h.privateHorse && h.margin < 0))),
          )
          .slice(0, 5)
          .map((h) => (
            <button
              className="finance-followup"
              key={h.id}
              onClick={() => {
                if (showSaved) {
                  const savedDetail = document.getElementById(
                    `saved-horse-${h.id}`,
                  ) as HTMLDetailsElement | null;
                  if (savedDetail) {
                    savedDetail.open = true;
                    savedDetail.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }
                  return;
                }
                const row = state.horses.find((x) => x.id === h.id);
                if (row) onHorse(row);
              }}
            >
              <span>
                <b><bdi dir="auto">{h.name}</bdi></b>
                <small>
                  {h.outstanding > 0
                    ? t("financeuiText2", {value1: amount(h.outstanding)})
                    : h.previousOwners?.some((x) => x.outstanding > 0) ? ""
                    : !h.complete
                      ? t("missingCostData")
                      : t("financeuiText1", {value1: amount(Math.abs(h.margin))})}
                  {h.previousOwners?.filter((x) => x.outstanding > 0).map((x) => <span key={x.ownerId}>{t("previousOwnerOutstanding", {owner: x.ownerName})} {amount(x.outstanding)} {t("currency")}</span>)}
                </small>
              </span>
              <ArrowUpLeft size={18} />
            </button>
          ))}
        {!f.incompleteCount &&
          !f.lossCount &&
          !f.outstanding &&
          !f.unpaidExpenseCount && (
            <p className="muted">{t("noFinancialIssuesInTheCurrentRecords")}</p>
          )}
      </section>
      <section className="card report-controls">
        <h2>{t("monthlyReport")}</h2>
        <p className="small muted">
          {t("saveACopyOfTheFiguresAnd")}
        </p>
        {saved ? (
          <button
            className="button outline"
            onClick={() => setShowSaved(!showSaved)}
          >
            {showSaved ? t("backToLiveFigures") : t("viewSavedReport")}
          </button>
        ) : (
          admin && (
            <button className="button outline" onClick={onSave}>
              {t("saveReport")} {displayMonth(month)}
            </button>
          )
        )}
        {showSaved && (
          <p className="notice">
            {t("theseFiguresReflectTheReportWhenSaved")}
          </p>
        )}
        {showSaved &&
          f.horses.map((h) => (
            <details
              className="saved-horse"
              key={h.id}
              id={`saved-horse-${h.id}`}
            >
              <summary>
                <bdi dir="auto">{h.name}</bdi> {t("cost2")} {amount(h.total)} {t("currency")}
              </summary>
              <HorseFinancialPanel
                state={state}
                horse={h}
                month={month}
                staff
                figures={h}
              />
              {h.foodItems.map((item: any, i: number) => (
                <p className="small" key={i}>
                  <FeedCostDetails item={{...item,count:item.count??h.days}} />
                </p>
              ))}
              {h.expenseItems.map((item, i) => (
                <p className="small" key={i}>
                  <bdi dir="auto">{item.name}</bdi>: {amount(item.amount)} {t("currency")}
                </p>
              ))}
            </details>
          ))}
      </section>
    </>
  );
}
