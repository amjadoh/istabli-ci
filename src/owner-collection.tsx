import { FINANCE } from "../functions/src/finance-terms";
import {displayAmount, displayDate, displayNumber} from "./format";
import {ownerTotals, type HorseStatement} from "./owner-statement";

const rial = (n: number) => displayAmount(n) + " ر.س";
export function Components({row}: {row: HorseStatement}) {
  if (!row.components.length) return null;
  return <p className="small">{row.components.map(part =>
    part.name + (part.count > 1 ? " (" + displayNumber(part.count) + " " + part.unit + ")" : "") + " " + rial(part.amount)
  ).join(" · ")}</p>;
}
export function OwnerDueCard({rows, onStatement}: {rows: HorseStatement[]; onStatement: () => void}) {
  const totals = ownerTotals(rows);
  return <section className="card owner-due" aria-label={FINANCE.due}>
    <details>
      <summary>
        <span className="spread"><b>{FINANCE.due}</b><strong>{rial(totals.due)}</strong></span>
        {!totals.due && <span>ما عليك شيء الآن</span>}
        <span className="owner-dates">
          <span className={totals.late ? "value-negative" : "muted"}>{FINANCE.late} {rial(totals.late)}</span>
          <span>{FINANCE.next} {totals.next ? rial(totals.next.amount) + " في " + displayDate(totals.next.date) : "—"}</span>
        </span>
        <span className="owner-disclosure">تفصيل المبلغ</span>
      </summary>
      {rows.map(row => <div className="owner-breakdown" key={row.horse.id}>
        <b>{row.horse.name} · {rial(row.due)}</b>
        <small className={row.late ? "value-negative" : "muted"}>{FINANCE.late} {rial(row.late)}</small>
        <Components row={row}/>
      </div>)}
    </details>
    <button className="action-link" type="button" onClick={onStatement}>{FINANCE.ownerStatement}</button>
  </section>;
}
export function CollectionCard({row, owner, open}: {row: HorseStatement; owner: boolean; open: () => void}) {
  return <section className="card" data-tour="collect-card">
    <h2>{row.horse.name}</h2>
    <p className="muted">{row.horse.ownerName}</p>
    {owner && <><strong>{FINANCE.due} {rial(row.due)}</strong><Components row={row}/></>}
    <div className="owner-dates">
      <span className={row.late ? "value-negative" : "muted"}>{FINANCE.late} {rial(row.late)}</span>
      {row.dueToday > 0 && <span>{FINANCE.today} {rial(row.dueToday)}</span>}
      <span>{FINANCE.later} {rial(row.later)}</span>
    </div>
    <button type="button" className="button outline" onClick={open}>{FINANCE.statement}</button>
  </section>;
}
