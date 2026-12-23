import type {Row,State} from "./domain";
import {batchStockValue} from "./feed-valuation";
import {businessDay} from "./dates";
import {countedDifference} from "./unpriced-use";
export function stockCents(m:Row) {
  if(m.feedBatches) {
    const value=batchStockValue(m);
    if(value.unvalued || (m.currentStock<0 && !(m.pricePerUnit>0))) return null;
    return Math.round((value.value+Math.min(0,m.currentStock || 0)*(m.pricePerUnit || 0))*100);
  }
  return m.currentStock && !(m.pricePerUnit>0) ? null : Math.round((m.currentStock || 0)*(m.pricePerUnit || 0)*100);
}
export function stockWindow(state:State,month:string) {
  let end=0,change=0,knownEnd=true,knownChange=true;
  const adjustments:Record<string,number>={};
  for(const m of state.mealTypes) {
    const value=stockCents(m);
    if(value==null) knownEnd=false;
    else end+=value;
  }
  for(const t of state.inventoryTransactions) {
    const period=(t.feedingDate || businessDay(t.createdAt)).slice(0,7);
    if(period<month) continue;
    if(period===month) {
      // إسطبلي (العطل 27، D-131): «تأكيد المتوفر» على رصيد موجود فرق جرد وله سطره، فلا يُكتب مرة ثانية؛ ويبقى سطره لإدخال أول رصيد.
      const key=t.movementKind==="feeding_activation" ? (countedDifference(t) ? "" : "activateStock") :
        t.movementKind==="opening_valuation" ? "valueStock" : !t.movementKind && t.type==="add" ? "correctStock" : "";
      if(key && t.stockDeltaCents) adjustments[key]=(adjustments[key] || 0)+t.stockDeltaCents;
      if(t.stockDeltaCents==null) knownChange=false;
      else change+=t.stockDeltaCents;
    } else if(t.stockDeltaCents==null) knownEnd=false;
    else end-=t.stockDeltaCents;
  }
  return {stockAdjustments:Object.entries(adjustments).map(([key,cents])=>({key,value:cents/100})),stockValue:knownEnd ? end/100 : null,openingStockValue:knownEnd && knownChange ? (end-change)/100 : null};
}
