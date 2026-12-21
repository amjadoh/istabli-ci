import type {Row} from "../functions/src/domain";
import type {InventoryNeeds} from "../functions/src/inventory-needs";
import type {InventoryRunway} from "../functions/src/inventory-runway";
import {batchStockValue} from "../functions/src/feed-valuation";
import {displayAmount,displayNumber,displayQuantity,displayDate} from "./format";

export function StockOverview({items,needs,runway,onItem,detail=false}:{items:Row[];needs:InventoryNeeds;runway?:InventoryRunway;onItem:(id:string)=>void;detail?:boolean}) {
  const active=items.filter(m=>!m.archived);
  const feeds=active.filter(m=>m.itemKind!=="supply"),supplies=active.filter(m=>m.itemKind==="supply");
  const need=new Map(needs.items.map(i=>[i.id,i]));
  const runs=new Map(runway?.items.map(i=>[i.id,i]));
  const short=(m:Row)=>Number(m.currentStock)<=Number(m.minThreshold||0) || (need.get(m.id)?.shortage || 0)>0;
  const duration=(m:Row)=>{
    const line=runs.get(m.id);
    if(m.itemKind==="supply") return short(m)?"بلغ حد التنبيه":"فوق حد التنبيه";
    if(!line || line.incomplete) return "المدة غير محددة";
    if(line.emptyNow || line.status==="shortage") return "لا يكفي اليوم";
    if(line.status==="no_consumption") return "لا يوجد استهلاك مجدول";
    return "حتى "+displayDate(line.lastCoveredDate)+(line.status==="beyond_horizon"?" على الأقل":"");
  };
  const valued=active.reduce((n,m)=>n+(m.feedBatches?batchStockValue(m).value:Math.max(0,m.currentStock||0)*(m.pricePerUnit||0)),0);
  const partial=active.some(m=>m.feedBatches?batchStockValue(m).unvalued>0:m.currentStock>0&&!m.pricePerUnit);
  const button=(m:Row)=><button type="button" className="text-link" onClick={()=>onItem(m.id)}>{m.name}</button>;
  if(!detail)return <section className="hf-card"><h2>المخزون حاليًا</h2>
    <p>{displayAmount(valued)} ر.س{partial?" · قيمة جزئية":""}</p><p>تحتاج إلى شراء · {displayNumber(active.filter(short).length)}</p>
    {active.map(m=><div key={m.id} className="spread">{button(m)}<span>{duration(m)}</span></div>)}
    {!active.length && <p>لا توجد أصناف مسجلة.</p>}</section>;
  return <><section className="card"><h2>العلف: الاحتياج مقابل المتوفر</h2><table className="hf-table"><thead><tr><th>الصنف</th><th>الاحتياج حتى نهاية الشهر</th><th>المتوفر</th></tr></thead><tbody>
    {feeds.map(m=><tr key={m.id}><td>{button(m)}</td><td>{displayQuantity(need.get(m.id)?.remaining)} {need.get(m.id)?.unit}</td><td>{displayQuantity(need.get(m.id)?.available)} {need.get(m.id)?.unit}</td></tr>)}</tbody></table>
    {!feeds.length && <p>لا توجد أصناف علف.</p>}</section>
    <section className="card"><h2>المستلزمات: تُصرف يدويًا</h2>{supplies.map(m=><div className="spread" key={m.id}>{button(m)}<span className={short(m)?"value-negative":"value-positive"}>{displayQuantity(m.currentStock)} {m.unit} · {duration(m)}</span></div>)}
    {!supplies.length && <p>اختر «مستلزمات» عند تعريف الصنف أو تعديله.</p>}</section></>;
}
