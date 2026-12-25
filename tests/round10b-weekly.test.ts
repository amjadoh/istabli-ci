import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyState} from "../functions/src/domain";
import {scheduledFeedingDates} from "../functions/src/feeding";
import {inventoryNeeds} from "../functions/src/inventory-needs";
import {inventoryRunway} from "../functions/src/inventory-runway";
import {consumeScheduledFeeding} from "../functions/src/feeding-stock";

test("يحسب الأسبوع الخامس وتقتصر الحركة والاحتياج على أيام إقامة الخيل",()=>{
  const s=emptyState();
  const plan={frequency:"weekly",weekday:0,mealTypeId:"m",quantity:1};
  assert.deepEqual(scheduledFeedingDates(plan,"2026-11"),[1,8,15,22,29].map(d=>"2026-11-"+String(d).padStart(2,"0")));
  assert.deepEqual(scheduledFeedingDates({...plan,frequency:"monthly"},"2026-11"),[]);
  s.horses=[{id:"h",entryDate:"2026-11-10",exitDate:"2026-11-22",feeding:[plan]}];
  s.mealTypes=[{id:"m",itemKind:"supply",currentStock:1,autoFeedingFrom:"2026-11-01"}];
  assert.equal(inventoryNeeds(s,"2026-11-01").items[0].remaining,2);
  assert.equal(inventoryRunway(s,"2026-11-01").items[0].stockoutDate,"2026-11-22");
  const synced=consumeScheduledFeeding(s,"2026-11-30",undefined,31);
  assert.deepEqual(synced.inventoryTransactions.map(t=>t.feedingDate),["2026-11-15","2026-11-22"]);
  assert.equal(synced.mealTypes[0].currentStock,-1);
  assert.ok(synced.inventoryTransactions.every(t=>t.itemKind==="supply"));
});

test("تغيير التصنيف يحفظ نوع الحركة اليدوية ويمنع الارتباط المستقبلي وتراكم الصرف",async()=>{
  const {applyCommand}=await import("../functions/src/domain");
  const state=emptyState(),actor={uid:"a",role:"admin" as const,displayName:"مالك"};
  state.mealTypes=[{id:"m",name:"صنف",unit:"كيس",currentStock:3,minThreshold:0,pricePerUnit:4}];
  const now="2026-11-20T09:00:00Z";
  const issued=applyCommand(state,actor,{action:"stock.move",id:"m",requestId:"manual_issue",data:{amount:1,type:"remove"}},now);
  const edit=()=>applyCommand(issued,actor,{action:"meal.save",id:"m",requestId:"change_kind",data:{name:"صنف",unit:"كيس",minThreshold:0,itemKind:"supply"}},now);
  assert.equal(edit().inventoryTransactions[0].itemKind,"feed");
  assert.equal(edit().mealTypes[0].itemKind,"supply");
  issued.horses=[{id:"h",name:"خيل",feedingHistory:[{from:"2026-12-01",feeding:[{mealTypeId:"m"}]}]}];
  assert.throws(edit,/ببرامج تغذية الخيل: خيل/);
  issued.horses=[];
  issued.mealTypes[0].autoFeedingFrom="2026-11-01";
  assert.throws(edit,/صرف مجدول لم يُسجَّل/);
});

test("إنشاء صنف يبدأ بصفر وتدخل الكمية من عملية موثقة",async()=>{
  const {applyCommand}=await import("../functions/src/domain");
  const add=(stock?:number)=>applyCommand(emptyState(),{uid:"a",role:"admin",displayName:"مالك"},{action:"meal.save",requestId:"create_item",data:{name:"صنف",unit:"كيس",minThreshold:0,currentStock:stock}},"2026-11-20T09:00:00Z");
  assert.equal(add().mealTypes[0].currentStock,0);
  assert.throws(()=>add(2),/الشراء أو الجرد/);
});
