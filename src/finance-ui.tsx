import { Amount, Stitch } from "./look-sarj";
import { savedName } from "./item-names";
import { Unit } from "./display-unit";
import { ar as domainLabels } from "./i18n/ar";
import { t,costReason } from "./i18n";
import { horseMonthBalance, horseStatement } from "./owner-statement";
import { FINANCE } from "./i18n/finance";
import { dueInMonthLabel, incomeParts } from "./account-labels";
import { netState, netWords } from "./net-status";
import { useEffect, useState } from "react";
import { drawnLetter, monogram } from "./layer-links";
import type { Row, State } from "./service";
import { horseFinance, ownerMonthFigures, monthEnd } from "../functions/src/finance";
import { horseAccount } from "../functions/src/accounts";
import { monthState } from "../functions/src/month-state";
import { businessDay } from "../functions/src/dates";
import { money } from "../functions/src/domain";
const today = () => businessDay(new Date().toISOString());
import {
  displayAmount, displayDate, displayUpcoming,
  displayMonth, displayMonthName,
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
/** رابط صورة الخيل إن كانت آمنة العرض، أو فارغ. */
export const horsePicture = (horse: Row): string => {
  const source = typeof horse.photoURL === "string" ? horse.photoURL : horse.imageUrl || horse.imageURL || "";
  return /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(source) ? source : "";
};
/** وجه الخيل الصغير بجانب اسمه (D-144): صورته، أو أول حرف منه. زخرفة: الاسم مكتوب بجانبه. */
export function HorseFace({ horse }: { horse: Row }) {
  const source = horsePicture(horse), [failed, setFailed] = useState("");
  return <span className="sj-face" aria-hidden="true">{source && failed !== source ? <img src={source} alt="" onError={() => setFailed(source)} /> : <b>{drawnLetter(monogram(String(horse.name || "")))}</b>}</span>;
}
/** إسطبلي (D-137، D-144): خيل بلا صورة: أول حرف من اسمه ومعه «لا توجد صورة»، بلا رسمة خيل من عندنا. */
export function HorsePhoto({
  horse,
  large = false,
}: {
  horse: Row;
  large?: boolean;
}) {
  const source = horsePicture(horse);
  const [failed, setFailed] = useState(false);
  const letter = drawnLetter(monogram(String(horse.name || "")));
  useEffect(() => setFailed(false), [source]);
  return (
    <div className={`horse-photo ${large ? "large" : ""}`}>
      {source && !failed ? (
        <img
          src={source}
          alt={t("financeuiText7", {value1: horse.name})}
          onError={() => setFailed(true)}
          // صورة طولية أو مربعة (وجه الخيل) تُعرض في جانب البطاقة كاملة الوجه، لا شريطًا مقصوصًا من أذنيه.
          onLoad={(e) => { e.currentTarget.dataset.tall = String(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * .85); }}
        />
      ) : (
        <span className="no-photo">{letter && <b aria-hidden="true">{letter}</b>}{t("noHorsePhoto")}</span>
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
  mine = !staff,
  balances = true,
  figures,
  onOpenInventory,
}: {
  state: State;
  horse: Row;
  month: string;
  staff: boolean;
  /** مالك الخيل أو وكيله يقرأ بطاقته: «دفعاتي». الموظف يرى البطاقة نفسها ولا تخصه. */
  mine?: boolean;
  /** ما سُدّد وما بقي: يتوقف عن موظف توقفت عنه الكشوف وتسجيل الدفعات (D-143). */
  balances?: boolean;
  figures?: ReturnType<typeof horseFinance>;
  onOpenInventory?: (itemName: string) => void;
}) {
  const all = figures || horseFinance(state, horse, month), f = staff ? all : ownerMonthFigures(state, horse, month, all);
  const end = monthEnd(month), day = [today(), end].sort()[0];
  const reportState = monthState(state, month);
  const account = f.privateHorse ? undefined : horseAccount(reportState, horse, day, end);
  const items = account?.items || [];
  // إسطبلي (فحص TestSprite D3): «القادم» من horseStatement كالكشف ورئيسية المالك، بكامل بنود أول موعد.
  const statement = account ? horseStatement(reportState, horse, day, account) : undefined;
  const future = statement?.upcoming || [];
  // إسطبلي (العطل 9): الرقم نفسه في رئيسية مالك الخيل والكشف. تقرير محفوظ (`figures`) يبقى بأرقامه.
  const monthBalance = figures ? null : horseMonthBalance(state, horse, month, today());
  const late = monthBalance?.late ?? money(items.filter((x) => x.remaining > 0 && x.dueDate < day).reduce((n, x) => n + x.remaining, 0));
  const balance = monthBalance?.total ?? f.outstanding;
  const laterLine = monthBalance && monthBalance.later > 0
    ? <small className="muted balance-later">{t("balanceExcludesLater", { amount: amount(monthBalance.later), date: displayDate(monthBalance.laterDate) })}</small> : null;
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState(false);
  if (!staff)
    return (
      <section className="horse-finance"><div className="sj-patch"><Stitch />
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
          {!f.privateHorse && balances && (
            <div>
              <span>{t(mine ? "myPaymentsThisMonth" : "paymentsReceivedThisMonth")}</span>
              <b>{amount(f.cash)} <small>{t("currency")}</small></b>
            </div>
          )}
          {!f.privateHorse && balances && (
            <div className="hc-collect">
              <span>{t("horseBalanceThroughMonth", { month: displayMonthName(month) })}</span>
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
        </div></div>
      </section>
    );
  const cost = {foodItems: f.foodItems || [], expenseItems: f.expenseItems || []};
  const warn = costWarnings(f.missing || [], month);

  const result = f.privateHorse ? f.total : f.margin;
  return (
    <section className="horse-finance horse-card-finance">
      <div className="sj-patch"><Stitch />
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
            {/* إسطبلي (الجولة ٣٢، A-21، الصف 60): «فائض / عجز {المبلغ}» و«توازن» بلا مبلغ، لا رقم خام.
                سرج (T-141): الكلمة صغيرة بلون حالتها بجانب الاسم، والرقم وحده الكبير. */}
            <small>{FINANCE.result}{netState(result) !== "balanced" && <> <i className="sj-net" data-net={netState(result)}>{netWords(result, () => "").trim()}</i></>}</small>
            <b>{netState(result) === "balanced" ? netWords(result, () => "").trim() : <Amount value={Math.abs(result)} />}</b>
          </div>
        )}
      </div>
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
                {incomeParts(f).map(([label, value]) => <tr key={label}><td>{label}</td><td>{amount(value)}</td></tr>)}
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
