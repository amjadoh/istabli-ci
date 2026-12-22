import { Unit } from "./display-unit";
import { language, t } from "./i18n";
import type {Row} from "../functions/src/domain";
import type {InventoryNeeds} from "../functions/src/inventory-needs";
import type {InventoryRunway} from "../functions/src/inventory-runway";
import {stockCents} from "../functions/src/stock-values";
import {displayAmount,displayNumber,displayQuantity,formatMonthName} from "./format";
import {stockItemToBuy} from "./stable-fields";

/** إسطبلي (D-061، قرار أمجد ٢١ ديسمبر): «نخليها الاثنين»: «يكفي 12 يوم (لين 2 يناير)». الأيام من اليوم لين آخر يوم يغطيه المتوفر، شاملة الاثنين. */
export function arabicDays(n: number) {
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  const rest = n % 100;
  return `${displayNumber(n)} ${rest >= 3 && rest <= 10 ? "أيام" : "يوم"}`;
}
export function coverageText(today: string, lastCovered: string, atLeast = false) {
  const days = Math.max(0, Math.round((Date.parse(lastCovered + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000) + 1);
  const count = language === "ar" ? arabicDays(days) : `${displayNumber(days)} ${days === 1 ? "day" : "days"}`;
  // «2 يناير»: اليوم واسم الشهر بدون السنة، مثل نص القرار (المدى أقصاه أشهر قليلة).
  const date = displayNumber(Number(lastCovered.slice(8))) + " " + formatMonthName(lastCovered.slice(0, 7)).replace(/\s*\d{4}$/, "");
  return t("enoughForDays", { days: count, date }) + (atLeast ? t("atLeast2") : "");
}
export function StockOverview({items,needs,runway,onItem,detail=false}:{items:Row[];needs:InventoryNeeds;runway?:InventoryRunway;onItem:(id:string)=>void;detail?:boolean}) {
  const active=items.filter(m=>!m.archived);
  const feeds=active.filter(m=>m.itemKind!=="supply"),supplies=active.filter(m=>m.itemKind==="supply");
  const need=new Map(needs.items.map(i=>[i.id,i]));
  const runs=new Map(runway?.items.map(i=>[i.id,i]));
  const short=(m:Row)=>stockItemToBuy(m,need.get(m.id));
  const duration=(m:Row)=>{
    const line=runs.get(m.id);
    if(m.currentStock<0) return t("shortageToVerify");
    if(m.itemKind==="supply" && (!line || line.status==="no_consumption")) return short(m)?t("alertLevelReached"):t("aboveAlertLevel");
    if(!line || line.incomplete) return t("durationUnknown");
    if(line.emptyNow || line.status==="shortage") return t("insufficientForToday");
    if(line.status==="no_consumption") return t("noScheduledUse");
    return coverageText(runway!.today,line.lastCoveredDate||runway!.horizonEnd,line.status==="beyond_horizon");
  };
  const valued=active.reduce((n,m)=>n+(stockCents(m) ?? 0),0)/100;
  const partial=active.some(m=>stockCents(m)==null);
  const button=(m:Row)=><button type="button" className="text-link" onClick={()=>onItem(m.id)}><bdi dir="auto">{m.name}</bdi></button>;
  if(!detail)return <section className="hf-card"><h2>{t("currentInventory")}</h2>
    <p>{displayAmount(valued)}{t("sar2")}{partial?t("partialValue"):""}</p><p>{t("toBuy")} {displayNumber(active.filter(short).length)}</p>
    {active.map(m=><div key={m.id} className="spread">{button(m)}<span>{duration(m)}</span></div>)}
    {!active.length && <p>{t("noItemsRecorded")}</p>}</section>;
  return <><section className="card"><h2>{t("feedRequiredAndInStock")}</h2><table className="hf-table"><thead><tr><th>{t("item")}</th><th>{t("requirementThroughMonthEnd")}</th><th>{t("inStock3")}</th></tr></thead><tbody>
    {feeds.map(m=><tr key={m.id}><td>{button(m)}</td><td className="nowrap">{displayQuantity(need.get(m.id)?.remaining)} <Unit value={need.get(m.id)?.unit} /></td><td className="nowrap">{displayQuantity(need.get(m.id)?.available)} <Unit value={need.get(m.id)?.unit} /></td></tr>)}</tbody></table>
    {!feeds.length && <p>{t("noFeedItems")}</p>}</section>
    <section className="card"><h2>{t("supplies")}</h2>{supplies.map(m=><div className="spread" key={m.id}>{button(m)}<span className={short(m)?"value-negative":"value-positive"}>{displayQuantity(m.currentStock)} <Unit value={m.unit} /> · {duration(m)}</span></div>)}
    {!supplies.length && <p>{t("chooseSuppliesWhenAddingOrEditingAn")}</p>}</section></>;
}
