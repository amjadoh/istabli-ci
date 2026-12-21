import { useMemo, useState } from "react";
import { financialSummary } from "../functions/src/finance";
import { money, type State } from "../functions/src/domain";
import { displayAmount as amount, displayDate, displayNumber } from "./format";
import { ReportDialog } from "./report-dialog";

export function netRows(state: State, month: string, f=financialSummary(state,month)) {
  return f.horses.filter(h => h.active).map(h => {
    const cost = money(h.other + (f.consumption?.horseCents[h.id] || 0)/100);
    const exit = state.horses.find(x=>x.id===h.id)?.exitDate;
    return {id:h.id, name:String(h.name), income:h.revenue, cost, net:money(h.revenue-cost),
      privateHorse:h.privateHorse, exit:exit?.startsWith(month) ? exit : ""};
  }).sort((a,b)=>a.net-b.net || a.name.localeCompare(b.name,"ar"));
}
export function HorseNetReport({state,month}:{state:State;month:string}) {
  const summary=useMemo(()=>financialSummary(state,month),[state,month]);
  const rows=useMemo(()=>netRows(state,month,summary),[state,month,summary]);
  const [all,setAll]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState("all");
  const [order,setOrder]=useState("low"),[id,select]=useState("");
  const owned=rows.filter(h=>!h.privateHorse),priv=rows.filter(h=>h.privateHorse);
  const deficits=owned.filter(h=>h.net<0);
  const selected=rows.find(h=>h.id===id);
  const result=(n:number)=>n===0?"تعادل":(n<0?"عجز ":"فائض ")+amount(Math.abs(n))+" ر.س";
  const showAll=(kind:string)=>{setFilter(kind);setQuery("");setOrder("low");setAll(true);};
  const filtered=rows.filter(h=>h.name.includes(query.trim()) && (filter==="all" || (filter==="private"?h.privateHorse:
    !h.privateHorse && (filter==="loss"?h.net<0:filter==="gain"?h.net>0:h.net===0))))
    .sort((a,b)=>Number(a.privateHorse)-Number(b.privateHorse) || (order==="high"?b.net-a.net:a.net-b.net));
  const row=(h:typeof rows[number])=><button className="finance-followup" key={h.id} onClick={()=>select(h.id)}>
    <span>{h.name}{h.exit && <small> · خرج في {displayDate(h.exit)}</small>}</span>
    <b>{h.privateHorse?"تكلفة "+amount(h.cost):result(h.net)}</b></button>;
  const closed=state.financialPeriods.find(p=>p.id===month && p.closed);
  if(closed && !closed.summary?.consumption) return <section className="card"><h2>صافي كل خيل</h2><p>لا يتوفر تفصيل الصرف في التقرير المحفوظ.</p></section>;
  if(summary.consumption?.incomplete) return <section className="card"><h2>صافي كل خيل</h2><p>تكلفة الصرف غير مكتملة. راجع الحركات غير المسعّرة قبل مقارنة الخيل.</p></section>;
  return <section className="card silver-feature"><h2>صافي كل خيل</h2>
    <p>{deficits.length ? displayNumber(deficits.length)+" بعجز · مجموع العجز "+amount(-deficits.reduce((n,h)=>n+h.net,0))+" ر.س":
      owned.length?"غطّى دخل الخيل تكلفتها المسجلة.":"لا توجد خيل إيواء في هذه الفترة."}</p>
    {owned.slice(0,4).map(row)}
    {!!priv.length && <button className="finance-followup" onClick={()=>showAll("private")}><span>ملك خاص · {displayNumber(priv.length)}</span><b>التكلفة {amount(priv.reduce((n,h)=>n+h.cost,0))}</b></button>}
    {rows.length>4 && <button className="button outline" onClick={()=>showAll("all")}>عرض الخيل كلها</button>}
    {all && !selected && <ReportDialog title="صافي كل خيل" close={()=>setAll(false)}>
      <input type="search" aria-label="ابحث باسم الخيل" placeholder="ابحث باسم الخيل" value={query} onChange={e=>setQuery(e.target.value)}/>
      <label>التصفية <select value={filter} onChange={e=>setFilter(e.target.value)}>{[["all","الكل"],["loss","بعجز"],["gain","بفائض"],["even","تعادل"],["private","ملك خاص"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
      <label>الترتيب <select value={order} onChange={e=>setOrder(e.target.value)}><option value="low">الأقل صافيًا أولًا</option><option value="high">الأعلى صافيًا أولًا</option></select></label>
      {filtered.map(row)}{!filtered.length && <p>لا توجد خيل تطابق البحث.</p>}
      <button type="button" className="button outline" onClick={()=>setAll(false)}>رجوع للتقارير</button>
    </ReportDialog>}
    {selected && <ReportDialog title={selected.name} close={()=>select("")}>
      <p>الدخل {amount(selected.income)} ر.س</p><p>التكلفة {amount(selected.cost)} ر.س</p>
      <p>{selected.privateHorse?"ملك خاص":result(selected.net)}</p>
    </ReportDialog>}
  </section>;
}
