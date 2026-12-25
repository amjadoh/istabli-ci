import { HorseFace } from "./finance-ui";
import { Amount, Currency, Stitch, bigSize } from "./look-sarj";
import { t } from "./i18n";
import type {State} from "../functions/src/domain";
import {horseAccount, ownerCharges} from "../functions/src/accounts";
import {transferredAccounts} from "../functions/src/owner-transfer";
import {monthEnd} from "../functions/src/finance";
import {activeReceipt} from "../functions/src/receipt-cash";
import {isPrivateHorse} from "../functions/src/services";
import {dayServices} from "../functions/src/service-schedule";
import {byTime,executionLabel} from "./service-day";
import { FINANCE } from "./i18n/finance";
import { displayAmount, displayNumber, displayUpcoming } from "./format";
import { ownerMonthTotals, type HorseStatement } from "./owner-statement";
import { dueInMonthLabel } from "./account-labels";
import { businessDay } from "../functions/src/dates";

const todayKey = () => businessDay(new Date().toISOString());

const rial = (n: number) => displayAmount(n) + t("sar2");

function Components({ row }: { row: HorseStatement }) {
  if (!row.components.length) return null;
  return <ul className="amount-components" aria-label={t("amountBreakdown")}>
    {row.components.map((part, i) => <li key={i}>
      <span><bdi dir="auto">{part.name}</bdi>{part.quantity && " (" + part.quantity + ")"}</span>
      <span>{rial(part.amount)}</span>
    </li>)}
  </ul>;
}

function Dates({ late, upcoming, dueToday = 0, incurred = 0, month = "" }: Pick<HorseStatement, "late" | "upcoming"> & { dueToday?: number; incurred?: number; month?: string }) {
  if (!late && !dueToday && !incurred && !upcoming.length) return null;
  return <span className="owner-dates">
    {late > 0 && <span className="value-negative">{FINANCE.late} {rial(late)}</span>}
    {dueToday > 0 && <span>{FINANCE.today} {rial(dueToday)}</span>}
    {/* إسطبلي (G-06): مصروف وقع فعلًا ولم يحل موعد دفع شهره: «مستحق {الشهر}» بلا تاريخ استحقاق. */}
    {incurred > 0 && <span>{dueInMonthLabel(month)} {rial(incurred)}</span>}
    {upcoming.length > 0 && <span>{FINANCE.next} {displayUpcoming(upcoming)}</span>}
  </span>;
}

/** إسطبلي (D-025، قرار أمجد ٢١ ديسمبر): «متأخر X» و«مستحق {الشهر} Y» تحت «المتبقي حتى نهاية الشهر»، والقادم بعد نهاية الشهر. */
function MonthLines({ late, due, month, upcoming }: { late: number; due: number; month: string; upcoming: HorseStatement["upcoming"] }) {
  if (!late && !due && !upcoming.length) return null;
  return <span className="owner-dates">
    {late > 0 && <span className="value-negative"><span>{FINANCE.late}</span> <b>{displayAmount(late)}<Currency /></b></span>}
    {due > 0 && <span><span>{dueInMonthLabel(month)}</span> <b>{displayAmount(due)}<Currency /></b></span>}
    {upcoming.length > 0 && <span><span>{FINANCE.next}</span> <b>{displayUpcoming(upcoming)}</b></span>}
  </span>;
}
export function OwnerDueCard({rows, onStatement, day = todayKey()}: {rows: HorseStatement[]; onStatement: () => void; day?: string}) {
  const totals = ownerMonthTotals(rows, day), month = day.slice(0, 7);
  return <section className="card owner-due sj-patch" aria-label={t("remainingThroughMonthEnd")}><Stitch />
    <details>
      <summary>
        <span className="spread"><b>{t("remainingThroughMonthEnd")}</b><strong className={bigSize(displayAmount(totals.total))}><Amount value={totals.total} /></strong></span>
        {!totals.total && <span>{t("nothingDueThroughMonthEnd")}</span>}
        <MonthLines late={totals.late} due={totals.due} month={month} upcoming={totals.upcoming}/>
        <span className="owner-disclosure">{t("amountDetails")}</span>
      </summary>
      {rows.map(row => <div className="owner-breakdown" key={row.horse.id}>
        <b><bdi dir="auto">{row.horse.name}</bdi> · {row.monthCard.total ? rial(row.monthCard.total) : <span className="value-positive">{t("nothingOutstanding")}</span>}</b>
        {row.credit > 0 && <p>{FINANCE.credit} {rial(row.credit)}</p>}
        <MonthLines late={row.monthCard.late} due={row.monthCard.due} month={month} upcoming={row.monthCard.upcoming}/>
        <Components row={{ ...row, components: row.monthCard.components }}/>
      </div>)}
    </details>
    <button className="button outline owner-statement" type="button" onClick={onStatement}>{FINANCE.ownerStatement}</button>
  </section>;
}
/** إسطبلي (A-23): مالك بلا خيل في الإسطبل ولا مبلغ له أو عليه (`rows`: صفوف بطاقة المتبقي، ومنها خيل خرج أو انتقل وبقي منه شيء). */
export const ownerWithoutHorses = (horses: State["horses"], ownerId: string, rows: HorseStatement[]) =>
  !rows.length && !horses.some(h => h.ownerId === ownerId && h.status !== "archived");
/** رئيسيته بطاقة واحدة بما في قائمة «خيلي» الفارغة: «لا خيل بعد» و«طلب إيواء». كانت ثلاث بطاقات أصفار بلا خطوة يبدأ منها. */
export function OwnerNoHorses({onRequest}: {onRequest: () => void}) {
  return <section className="card silver-feature first-horse" aria-label={t("boardingRequest")}>
    <p>{t("noHorsesYet")}</p>
    <button type="button" className="button" onClick={onRequest}>{t("boardingRequest")}</button>
  </section>;
}
export function CollectionCard({row, owner, open, day = todayKey()}: {row: HorseStatement; owner: boolean; open?: () => void; day?: string}) {
  return <section className="card" data-tour="collect-card">
    <h2><bdi dir="auto">{row.horse.name}</bdi></h2>
    {!owner && <p className="muted"><bdi dir="auto">{row.ownerName}</bdi>{row.previous && <> · {t("previousOwner")}</>}</p>}
    {owner && row.previous && <p className="muted">{t("transferredHorse")}</p>}
    {owner && <>{row.due > 0 ? <strong>{FINANCE.due} {rial(row.due)}</strong> : <strong className="value-positive">{t("nothingOutstanding")}</strong>}
      <Components row={row}/></>}
    {row.credit > 0 && <p>{FINANCE.credit} {rial(row.credit)}</p>}
    <Dates late={row.late} dueToday={row.dueToday} upcoming={row.upcoming} incurred={row.incurred} month={day.slice(0, 7)}/>
    {open && <button type="button" className="button outline" onClick={open}>{FINANCE.ownerStatement}</button>}
  </section>;
}

export function OwnerToday({state,ownerId,day,onServices}:{state:import("../functions/src/domain").State;ownerId:string;day:string;onServices:()=>void}){
  const horses=state.horses.filter(h=>h.ownerId===ownerId);
  const visits=state.bookings.filter(b=>b.ownerId===ownerId && b.date===day && ["pending","confirmed","attended"].includes(b.status));
  const services=horses.flatMap(h=>ownerCharges(h).filter(c=>(c.originalDate || c.date)===day && !c.cancelled && c.source==="record").map(c=>({id:h.id+c.id,name:h.name+" · "+c.name})));
  const scheduled=dayServices(state,day).filter(x=>x.horse.ownerId===ownerId);
  // إسطبلي (الجولة ٣٣، م٤-02): المواعيد المجدولة والحجوزات سطر واحد بترتيب الوقت تصاعديًا (كانت 01:00 قبل 00:30).
  const timed=byTime([
    ...scheduled.map(x=>({key:x.horse.id+x.record.id,time:x.record.time,horse:x.horse,line:<><bdi dir="auto">{x.horse.name}</bdi> · <bdi dir="auto">{x.record.name}</bdi> · {executionLabel(x.record)}</>})),
    ...visits.map(b=>({key:b.id,time:b.time,horse:horses.find(h=>h.id===b.horseId),line:<><strong>{b.serviceName}</strong><span className="visually-hidden"> · </span><small><bdi dir="auto">{b.horseName}</bdi></small><span className="visually-hidden"> · </span></>,at:b.time})),
  ],x=>x.time);
  return <section className="card sj-plain"><h2>{t("todaySServices")}</h2>
    {timed.map(x=><div className="sj-face-row" key={x.key}>{x.horse && <HorseFace horse={x.horse} />}<p>{x.line}</p>{"at" in x && <time><bdi dir="ltr">{x.at}</bdi></time>}</div>)}
    {services.map(c=><p key={c.id}><bdi dir="auto">{c.name}</bdi> {t("done")}</p>)}
    {!visits.length && !services.length && !scheduled.length && <p>{t("noServicesRecordedToday")}</p>}
    <button className="text-link" onClick={onServices}>{t("viewServices")}</button></section>;
}

export function OwnerHorseCards({state,ownerId,month,day=todayKey(),onOpen}:{state:State;ownerId:string;month:string;day?:string;onOpen:()=>void}) {
  const horses=state.horses.filter(h=>h.ownerId===ownerId && !isPrivateHorse(h));
  // إسطبلي (D-139): «إجمالي مستحقات هذا الشهر» من بنود الشهر نفسها التي تُحسب منها «تم السداد هذا الشهر» بجانبها، فلا يبين المدفوع أكثر من المستحق.
  // كانت الأولى إيواء وحده والثانية كل ما سُدّد: 750 و900.
  const due=ownerMonthDue(state,horses,month,ownerId,day), paid=ownerMonthPaid(state,horses,month,ownerId,day);
  const stay=horses.filter(h=>h.status!=="archived");
  return <section className="card sj-plain"><h2 className="sj-with-faces"><button type="button" className="text-link" onClick={onOpen}>{t("myHorses2")} {displayNumber(stay.length)}</button>{stay.length>0 && <span className="sj-faces">{stay.slice(0,3).map(h=><HorseFace key={h.id} horse={h} />)}</span>}</h2>
    <div className="hf-tiles"><div><small>{t("paidThisMonth")}</small><b>{rial(paid)}</b></div><div><small>{t("totalDueThisMonth")}</small><b>{rial(due)}</b><small className="muted">{t("totalDueThisMonthParts")}</small></div></div></section>;
}

// إسطبلي: «تم السداد هذا الشهر» = ما غطّته الدفعات من مستحقات هذا الشهر، فلا يكون سالبًا عند إلغاء سند في شهر لاحق.
// صافي حركة النقد بما فيها الإلغاء مكانه تقرير مالك الإسطبل، لا بطاقة المالك أو وكيله.
// إسطبلي (الجولة الخامسة، البند 14): ومعها ما سدده من مستحقات خيل انتقلت إلى غيره (`ownerId`)، من كشفه المحفوظ.
// إسطبلي (الحكم 4 في الجولة السادسة، D-117 وD-131): و«مصروفات على المالك» بشهر وقوعها، كما يحسبها «مستحق {الشهر}» بجانبه: فاتورة ديسمبر سُدّدت في ديسمبر
// تدخل «تم السداد» فيه ولو كان موعد دفع الخيل 1 يناير، ولا تُعد مرة ثانية في يناير. والدفعة المقدّمة خارجه كما هي (D-114).
type MonthItem={kind?:string;incurredAt?:string;dueDate:string;amount:number;paid:number};
/** بنود الشهر في كشوف المالك: مصدر واحد للخانتين (D-134). */
function ownerMonthItems(state:State,horses:State["horses"],month:string,ownerId?:string,day="9999-12-31") {
  const end=monthEnd(month);
  const transferred=ownerId ? transferredAccounts(state,ownerId).map(x=>(x.items || []) as MonthItem[]) : [];
  // إسطبلي (D-134): الدفعات القائمة الآن وحدها: البطاقة لا تعرض سالبًا في شهر الإلغاء، فلا يبقى الملغى «تم السداد» في شهره.
  const standing={...state,income:state.income.filter(activeReceipt)};
  return [...horses.map(h=>horseAccount(standing,h,end,end).items as MonthItem[]),...transferred].flat()
    // فاتورة على المالك تاريخها بعد اليوم لم تقع بعد، كبطاقة الخيل والتقرير (D-134، الحكم 8).
    .filter(item=>(item.kind==="expense" && item.incurredAt ? item.incurredAt : item.dueDate).startsWith(month) && !(item.kind==="expense" && String(item.incurredAt || "")>day));
}
const monthTotal=(items:MonthItem[],of:(item:MonthItem)=>number)=>items.reduce((n,item)=>n+Math.round(Math.max(0,of(item))*100),0)/100;
export const ownerMonthPaid=(state:State,horses:State["horses"],month:string,ownerId?:string,day?:string)=>monthTotal(ownerMonthItems(state,horses,month,ownerId,day),item=>item.paid);
/** كل ما موعده في الشهر: إيواء وخدمات ومصروفات (D-139). */
export const ownerMonthDue=(state:State,horses:State["horses"],month:string,ownerId?:string,day?:string)=>monthTotal(ownerMonthItems(state,horses,month,ownerId,day),item=>item.amount);
