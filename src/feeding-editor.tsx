import { Unit, unitInText } from "./display-unit";
import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { feedAvailable, feedingMeasure, feedingUnitPrice, scheduledFeedingDates } from "../functions/src/feeding";
import type { Row } from "../functions/src/domain";
import { countPhrase, displayAmount, displayDate, displayMonth, displayNumber, displayQuantity } from "./format";
import "./feeding-editor.css";

const weekdays = [t("sunday"), t("monday"), t("tuesday"), t("wednesday"), t("thursday"), t("friday"), t("saturday")];
const ordinals = [t("first"), t("second"), t("third"), t("fourth")];
/** «كل يوم جمعة» لا «كل الجمعة» (العطل 55). بالإنجليزية اسم اليوم كما هو. */
const everyDay = (name: string) => name.replace(/^ال/, "");
const blankSlot = () => ({ weekday: "", ordinal: "" });
const isSlot = (slot: any) => slot && slot.weekday !== "" && slot.ordinal !== "" &&
  Number.isInteger(Number(slot.weekday)) && Number(slot.weekday) >= 0 && Number(slot.weekday) <= 6 &&
  Number.isInteger(Number(slot.ordinal)) && Number(slot.ordinal) >= 1 && Number(slot.ordinal) <= 4;

export function feedingFormError(plans: any[]) {
  const ids = plans.map((plan) => plan.mealTypeId);
  if (new Set(ids).size !== ids.length) return t("thisItemIsRepeatedInTheFeeding");
  for (const plan of plans) {
    if (plan.frequency === "weekly" && (!Number.isInteger(plan.weekday) || plan.weekday < 0 || plan.weekday > 6)) return t("chooseADayOfTheWeek");
    if (plan.frequency !== "monthly" || !Array.isArray(plan.schedule)) continue;
    const count = Number(plan.timesPerMonth);
    if (!Number.isInteger(count) || count < 1 || count > 28 || plan.schedule.length !== count || !plan.schedule.every(isSlot))
      return t("completeTheWeekdayAndOccurrenceForEvery");
    if (new Set(plan.schedule.map((slot: any) => `${Number(slot.weekday)}:${Number(slot.ordinal)}`)).size !== count)
      return t("repeatedFeedingDateChooseADifferentDate");
  }
  return "";
}
/** إسطبلي (A-13): «حفظ» مرفوض لخطأ في برنامج التغذية: يُمرَّر إلى رسالته (الحفظ من لوحة المفاتيح وهو في أول النموذج، أو زر الحفظ في أسفل الشاشة). */
export const revealFeedingError = (box: Pick<HTMLElement, "scrollIntoView"> | null) => box?.scrollIntoView?.({ block: "center" });
/** رسالة خطأ برنامج التغذية تحت محرريه وفوق زر الحفظ. كانت أول النموذج، فضغط «حفظ» في آخره لا يظهر له أثر ولا سبب. `refused`: كم مرة رُفض الحفظ بسببها. */
export function FeedingFormError({ plans, refused }: { plans: any[]; refused: number }) {
  const box = useRef<HTMLParagraphElement>(null), error = feedingFormError(plans);
  useEffect(() => { if (refused) revealFeedingError(box.current); }, [refused]);
  return error ? <p ref={box} className="notice error" role="alert">{error}</p> : null;
}

export function FeedingPlanSummary({ plan, meal, month }: { plan: any; meal: Row; month: string }) {
  const monthly = plan.frequency === "monthly";
  const scheduled = !monthly || (Array.isArray(plan.schedule) && !feedingFormError([plan]));
  const dates = scheduled ? scheduledFeedingDates(plan, month) : [];
  return <div className="feeding-plan-summary">
    <p>{meal.itemKind === "supply" ? t("horseSupplies2") : t("feedForHorses")} · <b>{meal.name || (meal.itemKind === "supply" ? t("suppliesItem") : t("feedItem"))}</b> · {displayQuantity(plan.quantity)} <Unit value={feedingMeasure(meal).unit} /> {monthly ? t("perUse3") : plan.frequency === "weekly" ? t("everyWeekday", { day: everyDay(weekdays[plan.weekday] || "") }) : t("daily")}</p>
    {monthly && <p className="small muted">{countPhrase(Number(plan.timesPerMonth), "time")} {t("timesPerMonth")}{scheduled && <> · {plan.schedule.map((slot: any) => `${weekdays[Number(slot.weekday)]} ${ordinals[Number(slot.ordinal) - 1]}`).join(t("label"))}</>}</p>}
    {!scheduled && <p className="notice warning small">{t("thisOlderPlanRecordsFrequencyOnlySet")}</p>}
    {scheduled && (monthly || plan.frequency === "weekly") && <p className="small muted">{t("scheduledDates")} {displayMonth(month)}: {dates.map(displayDate).join(t("label"))}</p>}
  </div>;
}

export function FeedingEditor({ plans, meals, month, onChange, supply = false }: { supply?:boolean; plans: any[]; meals: Row[]; month: string; onChange: (plans: any[]) => void }) {
  const planName=supply ? t("supplies") : t("feed");
  const [multipleModes, setMultipleModes] = useState<Record<number,boolean>>({});
  return <fieldset className="feeding-editor">
    <legend>{supply ? t("horseSupplies2") : t("feedingPlan2")}</legend>
    <p className="muted small">{t("setTheDailyAmountOrTheAmount")}</p>
    {plans.map((plan, i) => {
      const change = (values: Record<string, any>) => onChange(plans.map((current, j) => i === j ? { ...current, ...values } : current));
      const meal = meals.find((item) => item.id === plan.mealTypeId) || { id: "", name: "" };
      const monthly = plan.frequency === "monthly";
      const legacy = monthly && !Array.isArray(plan.schedule);
      const count = Number(plan.timesPerMonth ?? 1);
      const multiple = multipleModes[i] ?? count !== 1;
      const mode = monthly ? multiple ? "monthly" : "once" : plan.frequency || "daily";
      const dates = !legacy && !feedingFormError([plan]) ? scheduledFeedingDates(plan, month) : [];
      const setCount = (raw: string | number) => {
        const next = Number(raw);
        setMultipleModes(current=>({...current,[i]:typeof raw === "string" || next !== 1}));
        change({ timesPerMonth: raw, schedule: Number.isInteger(next) && next >= 1 && next <= 28 ? Array.from({ length: next }, (_, slot) => plan.schedule?.[slot] || blankSlot()) : [] });
      };
      return <div className="feeding-item" key={i}>
        <h4>{supply ? t("horseSupplies2") : t("feedingPlan")} {displayNumber(i + 1)}</h4>
        <label className="field"><span>{t("item")}</span><select aria-label={t("feedingeditorText6", {value1: planName, value2: i + 1})} required value={plan.mealTypeId} onChange={(e) => change({ mealTypeId: e.target.value })}>
          {!meal.id && <option value="">{t("chooseItem")}</option>}
          {meals.map((item) => <option key={item.id} value={item.id} disabled={!feedAvailable(item) && item.id !== plan.mealTypeId}>{item.name} ({unitInText(feedingMeasure(item).unit)}){feedAvailable(item) ? "" : t("unavailableNoPurchaseYet")}</option>)}
        </select></label>
        <label className="field"><span>{t("frequency")}</span><select aria-label={t("feedingeditorText5", {value1: planName, value2: i + 1})} value={mode} onChange={(e) => {
          setMultipleModes(current=>({...current,[i]:e.target.value === "monthly"}));
          if (e.target.value === "daily") change({ frequency: "daily", timesPerMonth: undefined, schedule: undefined });
          else if (e.target.value === "weekly") change({ frequency: "weekly", weekday: "", timesPerMonth: undefined, schedule: undefined });
          else {
            const next = e.target.value === "once" ? 1 : Math.max(2, Math.min(28, count));
            change({ frequency: "monthly", timesPerMonth: next, schedule: Array.from({ length: next }, (_, slot) => plan.schedule?.[slot] || blankSlot()) });
          }
        }}><option value="daily">{t("daily")}</option><option value="weekly">{t("weekly")}</option><option value="once">{t("onceAMonth")}</option><option value="monthly">{t("severalTimesAMonth")}</option></select></label>
        {plan.frequency === "weekly" && <label className="field">{t("dayOfWeek")}<select required value={plan.weekday ?? ""} onChange={e => change({weekday:e.target.value === "" ? "" : Number(e.target.value)})}><option value="">{t("chooseADay")}</option>{weekdays.map((name,index)=><option key={name} value={index}>{name}</option>)}</select></label>}
        <label className="field"><span>{monthly || plan.frequency === "weekly" ? t("quantityPerUse") : t("dailyTotal")} (<Unit value={feedingMeasure(meal).unit} />)</span><input type="number" min="0.001" step="0.001" required aria-label={t("feedingeditorText4", {value1: planName, value2: i + 1})} value={plan.quantity} onChange={(e) => change({ quantity: e.target.value })} /></label>
        {monthly && multiple && <label className="field"><span>{t("usesPerMonth")}</span><input type="number" min="2" max={legacy ? "1000" : "28"} step="1" required aria-label={t("feedingeditorText3", {value1: planName, value2: i + 1})} value={plan.timesPerMonth ?? ""} onChange={(e) => setCount(e.target.value)} /></label>}
        {legacy ? <div className="notice warning small"><p>{t("thisOlderPlanHasNoDatesSet")}</p><button type="button" className="button outline" onClick={() => setCount(Math.max(1, Math.min(28, count)))}>{t("setDeductionDates")}</button></div> : monthly && <div className="feeding-slots">
          <p className="small muted">{t("chooseTheWeekdayAndItsOccurrenceIn")}</p>
          {(plan.schedule || []).map((slot: any, j: number) => {
            const setSlot = (value: Record<string, any>) => change({ schedule: plan.schedule.map((current: any, index: number) => index === j ? { ...current, ...value } : current) });
            return <div className="feeding-slot" key={j}>
              <b>{t("scheduledDate")} {displayNumber(j + 1)}</b>
              <label className="field"><span>{t("day")}</span><select required aria-label={t("feedingeditorText2", {value1: planName, value2: i + 1, value3: j + 1})} value={slot.weekday} onChange={(e) => setSlot({ weekday: e.target.value === "" ? "" : Number(e.target.value) })}><option value="">{t("chooseADay")}</option>{weekdays.map((day, weekday) => <option key={day} value={weekday}>{day}</option>)}</select></label>
              <label className="field"><span>{t("occurrenceInMonth")}</span><select required aria-label={t("feedingeditorText1", {value1: planName, value2: i + 1, value3: j + 1})} value={slot.ordinal} onChange={(e) => setSlot({ ordinal: e.target.value === "" ? "" : Number(e.target.value) })}><option value="">{t("chooseOccurrence")}</option>{ordinals.map((ordinal, index) => <option key={ordinal} value={index + 1}>{ordinal}</option>)}</select></label>
            </div>;
          })}
        </div>}
        {!!dates.length && <div className="notice small" aria-live="polite"><b>{t("fullMonthPreview")} {displayMonth(month)}</b><p>{countPhrase(dates.length, monthly ? "time" : "day")} {t("use2")} {displayQuantity(dates.length * Number(plan.quantity || 0))} <Unit value={feedingMeasure(meal).unit} /> {t("planCost")} {displayAmount(dates.length * Number(plan.quantity || 0) * feedingUnitPrice(meal))} {t("currency")}</p>{(monthly || plan.frequency === "weekly") && <p>{t("dates")} {dates.map(displayDate).join(t("label"))}</p>}<p className="muted">{t("actualDeductionsAccountForBoardingDaysThe")}</p></div>}
        <button type="button" className="button outline" onClick={() => {setMultipleModes(current=>Object.fromEntries(Object.entries(current).filter(([key])=>Number(key)!==i).map(([key,value])=>[Number(key)>i?Number(key)-1:Number(key),value])));onChange(plans.filter((_, j) => i !== j));}}>{t("removeItem")}</button>
      </div>;
    })}
    {meals.some((item) => !feedAvailable(item)) && <p className="muted small">{t("itemsMarkedUnavailableHaveNoPurchaseRecord")}</p>}
    <button type="button" className="button outline" disabled={!meals.some(feedAvailable)} onClick={() => onChange([...plans, { mealTypeId: meals.find(feedAvailable)?.id, quantity: 1, frequency: "daily" }])}>{supply ? t("addSuppliesItem") : t("addFeedItem")}</button>
  </fieldset>;
}
