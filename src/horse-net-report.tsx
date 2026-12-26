import { unpricedUseText } from "./unpriced-use-ui";
import { t } from "./i18n";
import { useMemo, useState } from "react";
import { financialSummary } from "../functions/src/finance";
import { money, type State } from "../functions/src/domain";
import { displayAmount as amount, displayDate, displayNumber } from "./format";
// إسطبلي (الجولة ٢٥، قرار أمجد د٢): «فائض» و«عجز» و«توازن» من دالة واحدة مع الرئيسية.
import { ReportDialog } from "./report-dialog";
import { netWords } from "./net-status";
import { incomeParts } from "./account-labels";

export function netRows(state: State, month: string, f=financialSummary(state,month)) {
  // إسطبلي (D-134، الحكم 4): الموجود في الشهر، ومن خرج قبله وله فيه أي مبلغ (حجز سُجّل بعد خروجه، أو رسوم أُلغيت).
  const amounts=(h:(typeof f.horses)[number])=>[h.expected,h.serviceExpected,h.priorBoarding,h.priorServices,h.other,f.consumption?.horseCents[h.id]].some(x=>!!Number(x || 0));
  return f.horses.filter(h => h.active || amounts(h)).map(h => {
    const cost = money(h.other + (f.consumption?.horseCents[h.id] || 0)/100);
    const exit = state.horses.find(x=>x.id===h.id)?.exitDate;
    // إسطبلي (مراجعة الجولة ٣٠، ن-1): «رسوم الإيواء» و«الخدمات» (والأشهر السابقة) بدل «دخل الخيل»، بالدالة نفسها التي في البطاقة.
    return {id:h.id, name:String(h.name), income:h.revenue, parts:incomeParts(h), cost, net:money(h.revenue-cost),
      privateHorse:h.privateHorse, exit:exit && exit.slice(0,7)<=month ? exit : ""};
  }).sort((a,b)=>a.net-b.net || a.name.localeCompare(b.name,"ar"));
}
// إسطبلي (الجولة ٢٩): كل مبلغ في «صافي كل خيل» بعملته «ر.س» (كان سطر «ملك الإسطبل · … التكلفة» وتفصيل الخيل بلا عملة).
export function HorseNetReport({state,month}:{state:State;month:string}) {
  const summary=useMemo(()=>financialSummary(state,month),[state,month]);
  const rows=useMemo(()=>netRows(state,month,summary),[state,month,summary]);
  const [all,setAll]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState("all");
  const [order,setOrder]=useState("low"),[id,select]=useState("");
  const owned=rows.filter(h=>!h.privateHorse),priv=rows.filter(h=>h.privateHorse);
  const deficits=owned.filter(h=>h.net<0);
  const selected=rows.find(h=>h.id===id);
  const result=(n:number)=>netWords(n,value=>amount(value)+t("sar2"));
  const showAll=(kind:string)=>{setFilter(kind);setQuery("");setOrder("low");setAll(true);};
  const filtered=rows.filter(h=>h.name.includes(query.trim()) && (filter==="all" || (filter==="private"?h.privateHorse:
    !h.privateHorse && (filter==="loss"?h.net<0:filter==="gain"?h.net>0:h.net===0))))
    .sort((a,b)=>Number(a.privateHorse)-Number(b.privateHorse) || (order==="high"?b.net-a.net:a.net-b.net));
  const row=(h:typeof rows[number])=><button className="finance-followup" key={h.id} onClick={()=>select(h.id)}>
    <span><bdi dir="auto">{h.name}</bdi>{h.exit && <small> {t("checkedOutOn")} {displayDate(h.exit)}</small>}</span>
    <b>{h.privateHorse?t("cost4")+amount(h.cost)+t("sar2"):result(h.net)}</b></button>;
  const closed=state.financialPeriods.find(p=>p.id===month && p.closed);
  if(closed && !closed.summary?.consumption) return <section className="card"><h2>{t("netPerHorse")}</h2><p>{t("breakdownUnavailable")}</p></section>;
  if(summary.consumption?.incomplete) return <section className="card"><h2>{t("netPerHorse")}</h2><p>{summary.consumption.unpriced?.length ? unpricedUseText(summary.consumption.unpriced) : t("stockUseCostsAreIncompleteReviewUnpriced")}</p></section>;
  return <section className="card silver-feature"><h2>{t("netPerHorse")}</h2>
    <p>{deficits.length ? displayNumber(deficits.length)+t("withAShortfallTotalShortfall")+amount(-deficits.reduce((n,h)=>n+h.net,0))+t("sar2"):
      owned.length?t("horseIncomeCoveredRecordedCosts"):t("noBoardedHorsesInThisPeriod")}</p>
    {owned.slice(0,4).map(row)}
    {!!priv.length && <button className="finance-followup" onClick={()=>showAll("private")}><span>{t("stableOwned2")} {displayNumber(priv.length)}</span><b>{t("cost3")} {amount(priv.reduce((n,h)=>n+h.cost,0))}{t("sar2")}</b></button>}
    {rows.length>4 && <button className="button outline" onClick={()=>showAll("all")}>{t("viewAllHorses")}</button>}
    {all && !selected && <ReportDialog guard={false} title={t("netPerHorse")} close={()=>setAll(false)}>
      <input type="search" aria-label={t("searchByHorseName")} placeholder={t("searchByHorseName")} value={query} onChange={e=>setQuery(e.target.value)}/>
      <label>{t("filter")} <select value={filter} onChange={e=>setFilter(e.target.value)}>{[["all",t("all")],["loss",t("withAShortfall")],["gain",t("withASurplus")],["even",t("breakEven")],["private",t("stableOwned")]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
      <label>{t("sort")} <select value={order} onChange={e=>setOrder(e.target.value)}><option value="low">{t("lowestNetFirst")}</option><option value="high">{t("highestNetFirst")}</option></select></label>
      {filtered.map(row)}{!filtered.length && <p>{t("noHorsesMatchTheSearch")}</p>}
      <button type="button" className="button outline" onClick={()=>setAll(false)}>{t("backToReports")}</button>
    </ReportDialog>}
    {selected && <ReportDialog title={selected.name} close={()=>select("")}>
      {summary.consumption?.byHorse ? <p>{t("feed")} {amount((summary.consumption.byHorse[id]?.feed || 0)/100)}{t("sar2")} {t("horseSupplies")} {amount((summary.consumption.byHorse[id]?.supply || 0)/100)}{t("sar2")} {t("usedForHorses2")} {amount((summary.consumption.horseCents[id] || 0)/100)}{t("sar2")}</p>:<p>{t("breakdownUnavailable")}</p>}
      {!selected.privateHorse && selected.parts.map(([label,value])=><p key={label}>{label} {amount(value)}{t("sar2")}</p>)}<p>{t("cost3")} {amount(selected.cost)}{t("sar2")}</p>
      <p>{selected.privateHorse?t("stableOwned"):result(selected.net)}</p>
    </ReportDialog>}
  </section>;
}
