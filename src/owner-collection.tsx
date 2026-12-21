import {dayServices} from "../functions/src/service-schedule";
import {executionLabel} from "./service-day";
import { FINANCE } from "../functions/src/finance-terms";
import { displayAmount, displayNumber, displayUpcoming } from "./format";
import { ownerTotals, type HorseStatement } from "./owner-statement";

const rial = (n: number) => displayAmount(n) + " ر.س";

function Components({ row }: { row: HorseStatement }) {
  if (!row.components.length) return null;
  return <ul className="amount-components" aria-label="مكونات المبلغ">
    {row.components.map((part, i) => <li key={i}>
      <span>{part.name}{part.count > 1 && " (" + displayNumber(part.count) + " " + part.unit + ")"}</span>
      <span>{rial(part.amount)}</span>
    </li>)}
  </ul>;
}

function Dates({ late, upcoming, dueToday = 0 }: Pick<HorseStatement, "late" | "upcoming"> & { dueToday?: number }) {
  if (!late && !dueToday && !upcoming.length) return null;
  return <span className="owner-dates">
    {late > 0 && <span className="value-negative">{FINANCE.late} {rial(late)}</span>}
    {dueToday > 0 && <span>{FINANCE.today} {rial(dueToday)}</span>}
    {upcoming.length > 0 && <span>{FINANCE.next} {displayUpcoming(upcoming)}</span>}
  </span>;
}

export function OwnerDueCard({rows, onStatement}: {rows: HorseStatement[]; onStatement: () => void}) {
  const totals = ownerTotals(rows);
  return <section className="card owner-due" aria-label={FINANCE.due}>
    <details>
      <summary>
        <span className="spread"><b>{FINANCE.due}</b><strong>{rial(totals.due)}</strong></span>
        {!totals.due && <span>ما عليك شيء الآن</span>}
        <Dates late={totals.late} upcoming={totals.upcoming}/>
        <span className="owner-disclosure">تفصيل المبلغ</span>
      </summary>
      {rows.map(row => <div className="owner-breakdown" key={row.horse.id}>
        <b>{row.horse.name} · {row.due ? rial(row.due) : <span className="value-positive">سُدد</span>}</b>
        <Dates late={row.late} upcoming={row.upcoming}/>
        <Components row={row}/>
      </div>)}
    </details>
    <button className="button outline owner-statement" type="button" onClick={onStatement}>{FINANCE.ownerStatement}</button>
  </section>;
}
export function CollectionCard({row, owner, open}: {row: HorseStatement; owner: boolean; open: () => void}) {
  return <section className="card" data-tour="collect-card">
    <h2>{row.horse.name}</h2>
    {!owner && <p className="muted">{row.horse.ownerName}</p>}
    {owner && <>{row.due > 0 ? <strong>{FINANCE.due} {rial(row.due)}</strong> : <strong className="value-positive">سُدد</strong>}
      <Components row={row}/></>}
    <Dates late={row.late} dueToday={row.dueToday} upcoming={row.upcoming}/>
    <button type="button" className="button outline" onClick={open}>{FINANCE.statement}</button>
  </section>;
}

export function OwnerToday({state,ownerId,day,onServices}:{state:import("../functions/src/domain").State;ownerId:string;day:string;onServices:()=>void}){
  const horses=state.horses.filter(h=>h.ownerId===ownerId);
  const visits=state.bookings.filter(b=>b.ownerId===ownerId && b.date===day && ["pending","confirmed","attended"].includes(b.status));
  const services=horses.flatMap(h=>(h.serviceCharges || []).filter((c:{date:string;cancelled?:boolean;source?:string})=>c.date===day && !c.cancelled && c.source==="record").map((c:{name:string;id:string})=>({id:h.id+c.id,name:h.name+" · "+c.name})));
  const scheduled=dayServices(state,day).filter(x=>x.horse.ownerId===ownerId);
  return <section className="card"><h2>خدمات اليوم</h2>
    {scheduled.map(x=><p key={x.horse.id+x.record.id}>{x.horse.name} · {x.record.name} · {executionLabel(x.record)}</p>)}
    {visits.map(b=><p key={b.id}>{b.serviceName} · {b.horseName} · {b.time}</p>)}
    {services.map(c=><p key={c.id}>{c.name} · تمت</p>)}
    {!visits.length && !services.length && !scheduled.length && <p>لا توجد خدمات مسجلة اليوم.</p>}
    <button className="text-link" onClick={onServices}>عرض الخدمات</button></section>;
}
