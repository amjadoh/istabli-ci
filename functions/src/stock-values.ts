import type {Row,State} from "./domain";
import {batchStockValue} from "./feed-valuation";
import {businessDay} from "./dates";
import {stockPrecision} from "./feeding";
import {countedDifference} from "./unpriced-use";
export function stockCents(m:Row) {
  if(m.feedBatches) {
    const value=batchStockValue(m);
    if(value.unvalued || (m.currentStock<0 && !(m.pricePerUnit>0))) return null;
    return Math.round((value.value+Math.min(0,m.currentStock || 0)*(m.pricePerUnit || 0))*100);
  }
  return m.currentStock && !(m.pricePerUnit>0) ? null : Math.round((m.currentStock || 0)*(m.pricePerUnit || 0)*100);
}
/** يوم الحركة في حساب المخزون: التغذية بيومها، والشراء بتاريخه ومعه تصحيحه (وتسوية شراء شهر مقفل بيومها)، وغيرهما بيوم تسجيله. */
export const movementDay=(t:Row)=>businessDay(t.feedingDate || ((t.movementKind==="purchase" || t.movementKind==="purchase_correction" && t.settlementPeriod && !t.closedPeriodSettlement) && t.paidAt) || t.createdAt);
/** قيمة في الشراء بلا أثر في المتوفر ولا في الصرف: كيسان ناقصان عند جرد 20 من شراء صُحّح إلى 22 بـ220 = 20.00، أو فرق السعر لما سدّ عجزًا سُجّل صرفه
 *  (5 أكياس صُرفت بـ10 وسدّها شراء بـ12 = 10.00). به تتوازن: افتتاحي + مشتريات − مصروف ± فرق = متوفر. */
export function unattributedCents(t:Row) {
  const c=t.batchCorrection,known=Number.isSafeInteger(t.stockDeltaCents);
  if(t.movementKind==="purchase") return t.shortageValuation && known ? Math.round(Number(t.total)*100)-t.stockDeltaCents : 0;
  if(!c) return 0;
  if(!known) return Number(c.absorbedCents || 0);
  return Math.round(Number(t.correctedTotal)*100)-Math.round(Number(t.previousTotal)*100)-t.stockDeltaCents-
    ((c.changes || []) as Row[]).reduce((n,x)=>n+x.valueCents-x.previousCents,0);
}
/** يوم هذه القيمة: يوم الجرد الذي نقصت فيه الكمية إن جاء بعد الشراء (أو يوم التسوية إن كان شهره مقفلًا)، وإلا يوم الشراء. إسطبلي (مراجعة المحاسب، 11): شراء نوفمبر 20 كيسًا
 *  وجرد ديسمبر 18، ثم صُحّح سعره: فرق سعر الكيسين كان يدخل نوفمبر، فقيمة مخزونه أقل من كميته × سعره. */
export const unattributedDay=(t:Row)=>{const c=t.batchCorrection?.counted;return c ? String(c.closedPeriod ? t.batchCorrection.settlementDate : c.date) : movementDay(t);};
/** تكلفة نصيب خيل من حركة تغذية، بالهللة. */
export const portionCents=(part:Row)=>part.batchCostCents ?? Math.round(Number(part.amount)*Number(part.unitPrice)*100);
/** إسطبلي (D-134): تغذية أُعيدت (خروج بتاريخ أسبق، أو وجبة لم تُصرف) تعود إلى المخزون بيومها كما تخرج من التكلفة بيومها، لا بيوم تسجيل الإعادة:
 *  خروج 25/10 سُجّل 14/11 كان ينقص صرف أكتوبر 15.00 ولا يزيد «بقي في المخزن» فيه. لكل نصيب يومه وكميته وقيمته. */
function returnedFeed(state:State,t:Row) {
  return ((t.reversalSources || []) as string[]).flatMap(key=>{
    const cut=key.lastIndexOf(":"),source=state.inventoryTransactions.find(x=>x.id===key.slice(0,cut));
    return ((source?.breakdown || []) as Row[]).filter(part=>part.horseId===key.slice(cut+1)).map(part=>({day:String(source!.feedingDate),amount:Number(part.amount || 0),cents:Number(portionCents(part)) || 0}));
  });
}
/** كمية الصنف في نهاية الشهر: المتوفر الآن ناقص أثر كل حركة بعده، كقيمته في stockWindow. كل حركة تحمل كميتها واتجاهها، وصنف حُذف كان متوفره صفرًا. */
export function stockQuantityAt(state:State,mealId:string,month:string) {
  const after=(day:string,amount:number)=>day.slice(0,7)>month ? amount : 0;
  return stockPrecision(state.inventoryTransactions.filter(t=>t.mealTypeId===mealId).reduce((n,t)=>{
    const amount=(t.type==="remove" ? -1 : 1)*Number(t.amount || 0),back=returnedFeed(state,t),own=amount-back.reduce((x,part)=>x+part.amount,0);
    return n-after(movementDay(t),own)-back.reduce((x,part)=>x+after(part.day,part.amount),0);
  },Number(state.mealTypes.find(m=>m.id===mealId)?.currentStock || 0)));
}
const previousMonth=(month:string)=>{const [y,m]=month.split("-").map(Number);return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);};
/** قيمة المخزون أول الشهر وآخره (null إن كان لصنف فيه كمية بلا سعر). كل صنف لحاله: صنف كميته صفر في نهاية الشهر قيمته صفر، ولو كانت له حركة بلا سعر بعده؛
 *  كان صنف جديد بلا سعر في يناير يُخفي قيمة مخزون نوفمبر كله متى فُتح. */
export function stockWindow(state:State,month:string) {
  const adjustments:Record<string,number>={},items=new Map<string,{end:number;change:number;knownEnd:boolean;knownChange:boolean}>();
  const of=(mealId:unknown)=>{
    const id=String(mealId ?? "");
    let item=items.get(id);
    if(!item) items.set(id,item={end:0,change:0,knownEnd:true,knownChange:true});
    return item;
  };
  for(const m of state.mealTypes) {
    const value=stockCents(m),item=of(m.id);
    if(value==null) item.knownEnd=false;
    else item.end=value;
  }
  for(const t of state.inventoryTransactions) {
    const period=movementDay(t).slice(0,7),item=of(t.mealTypeId);
    // تصحيح شراء شهر فُتح للتعديل غيّر تكلفة صرف شهر بعده: القيمة خرجت من المخزون في شهر الصرف (أو شهر التسوية إن كان
    // مقفلًا)، لا في شهر الشراء. وتغذية أُعيدت دخلت المخزون في شهرها هي.
    const moved=[...((t.batchCorrection?.changes || []) as Row[]).map(x=>({day:String(x.closedPeriod ? t.batchCorrection.settlementDate : x.date),cents:x.valueCents-x.previousCents})),
      ...(t.batchCorrection?.counted ? [{day:unattributedDay(t),cents:unattributedCents(t)}] : []),
      ...(t.stockDeltaCents==null ? [] : returnedFeed(state,t).map(part=>({day:part.day,cents:-part.cents})))];
    for(const x of moved) {
      const used=x.day.slice(0,7),cents=x.cents;
      if(used===period) continue;
      if(used===month) item.change-=cents; else if(used>month) item.end+=cents;
      if(period===month) item.change+=cents; else if(period>month) item.end-=cents;
    }
    if(period<month) continue;
    if(period===month) {
      // إسطبلي (العطل 27، D-131): «تأكيد المتوفر» على رصيد موجود فرق جرد وله سطره، فلا يُكتب مرة ثانية؛ ويبقى سطره لإدخال أول رصيد.
      const key=t.movementKind==="feeding_activation" ? (countedDifference(t) ? "" : "activateStock") :
        t.movementKind==="opening_valuation" ? "valueStock" : !t.movementKind && t.type==="add" ? "correctStock" : "";
      if(key && t.stockDeltaCents) adjustments[key]=(adjustments[key] || 0)+t.stockDeltaCents;
      if(t.stockDeltaCents==null) item.knownChange=false;
      else item.change+=t.stockDeltaCents;
    } else if(t.stockDeltaCents==null) item.knownEnd=false;
    else item.end-=t.stockDeltaCents;
  }
  const total=(of:(item:{end:number;change:number;knownEnd:boolean;knownChange:boolean})=>number|null,at:string)=>[...items].reduce<number|null>((n,[id,item])=>{
    const cents=of(item) ?? (id && stockQuantityAt(state,id,at)===0 ? 0 : null);
    return n===null || cents===null ? null : n+cents;
  },0);
  const closing=total(item=>item.knownEnd ? item.end : null,month),opening=total(item=>item.knownEnd && item.knownChange ? item.end-item.change : null,previousMonth(month));
  // كمية كل صنف في نهاية الشهر تُحفظ مع تقريره، فلا يغيّرها تصحيح شراء شهر قبله وهو مقفل.
  const stockQuantities=Object.fromEntries([...items.keys()].filter(Boolean).map(id=>[id,stockQuantityAt(state,id,month)] as const).filter(([,quantity])=>quantity!==0));
  return {stockQuantities,stockAdjustments:Object.entries(adjustments).map(([key,cents])=>({key,value:cents/100})),stockValue:closing===null ? null : closing/100,openingStockValue:opening===null ? null : opening/100};
}
