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
        <b>{row.horse.name} · {row.due ? rial(row.due) : <span className="value-positive">مسدد ✓</span>}</b>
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
    {owner && <>{row.due > 0 ? <strong>{FINANCE.due} {rial(row.due)}</strong> : <strong className="value-positive">مسدد ✓</strong>}
      <Components row={row}/></>}
    <Dates late={row.late} dueToday={row.dueToday} upcoming={row.upcoming}/>
    <button type="button" className="button outline" onClick={open}>{FINANCE.statement}</button>
  </section>;
}
