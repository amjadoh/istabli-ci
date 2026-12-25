import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {applyCommand,emptyState} from "../functions/src/domain";
import {accountRevision} from "../functions/src/accounts";
import {ownerReceivablesToDate} from "../functions/src/home-summary";
import {OwnerHorseCards} from "../src/owner-collection";
import {RoleNavigation} from "../src/role-navigation";
import {HorseNetReport,netRows} from "../src/horse-net-report";
import {StockOverview} from "../src/stock-overview";
import {inventoryNeeds} from "../functions/src/inventory-needs";

test("ترتيب التبويبات للشخصيات الخمس",()=>{
 // إسطبلي: أسماء الأقسام والدليل موحدة لكل صفة.
 for(const [role,names] of [
   ["admin","الرئيسية الخيل المخزون الخدمات_والحجوزات المالية"],["employee","الرئيسية الخيل المخزون الخدمات_والحجوزات المالية"],
   ["owner","الرئيسية خيلي دليل_الإسطبلات الخدمات_والحجوزات حسابي"],["viewer","الرئيسية خيلي دليل_الإسطبلات الخدمات_والحجوزات حسابي"],["visitor","الخدمات_والحجوزات حجوزاتي دليل_الإسطبلات حسابي"],
   // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الضيف «تسجيل الدخول» (كان «الدخول»)، باسم زر الرأس نفسه.
   // إسطبلي (الجولة ٣٣، D-11): زر الضيف الأول «الرئيسية» (كان «الترحيب»)، باسم الصفحة في القاموس (glossary.md:101).
   [undefined,"الرئيسية دليل_الإسطبلات تسجيل_الدخول"]
 ] as const){
   const html=renderToStaticMarkup(createElement(RoleNavigation,{role,active:"",onOpen(){}}));
   assert.deepEqual([...html.matchAll(/<span>([^<]+)<\/span>/g)].map(m=>m[1]),names.split(" ").map(n=>n.replace("_"," ")));
 }
});
test("مالك خيلين يظهر مرة وتظهر خيل الخروج في ملخص العجز مع أربعة صفوف مستقلة عن الملك الخاص",()=>{
 const s=emptyState();
 s.horses=Array.from({length:7},(_,i)=>({id:"h"+i,name:"خيل "+i,status:i===6?"private":i===1?"archived":"boarding",
   ownerId:i<2?"one":"o"+i,entryDate:"2026-11-01",dueDate:"2026-11-01",boardingFee:100+i,
   paymentTiming:"start",...(i===1?{exitDate:"2026-11-12",previousStatus:"boarding"}:{})}));
 assert.equal(ownerReceivablesToDate(s,"2026-11-20").lateOwners.length,5);
 assert.equal(netRows(s,"2026-11").some(h=>h.exit==="2026-11-12"),true);
 const html=renderToStaticMarkup(createElement(HorseNetReport,{state:s,month:"2026-11"}));
 assert.equal((html.match(/class="finance-followup"/g)||[]).length,5);
 assert.match(html,/عرض الخيل كلها/);
});
test("صنف المستلزمات مستقل عن العلف وتحدد الكمية لون التنبيه",()=>{
 const s=emptyState();
 s.mealTypes=[{id:"s",name:"نشارة",itemKind:"supply",currentStock:1,minThreshold:2,unit:"كيس"}];
 const html=renderToStaticMarkup(createElement(StockOverview,{items:s.mealTypes,needs:inventoryNeeds(s,"2026-11-20"),detail:true,onItem(){}}));
 // إسطبلي: المستلزمات تقبل الجدولة ويبقى اللون تابعًا للكمية.
 assert.match(html,/<h2>المستلزمات<\/h2>/);assert.match(html,/value-negative/);
 assert.equal((html.match(/نشارة/g)||[]).length,1);
});

test("التصنيف القديم يبقى علفًا ولا يمكن تحويل صنف مستخدم في التغذية إلى مستلزمات",async()=>{
 const {applyCommand}=await import("../functions/src/domain");
 const s=emptyState(), actor={uid:"admin",role:"admin" as const,displayName:"مدير"};
 s.mealTypes=[{id:"f",name:"صنف",unit:"كيس",currentStock:3,pricePerUnit:3,minThreshold:0}];
 s.horses=[{id:"h",name:"خيل",feeding:[{mealTypeId:"f",quantity:1}]}];
 const edit=(itemKind?:string)=>applyCommand(s,actor,{action:"meal.save",id:"f",requestId:"test-meal-type",
 data:{name:"صنف",unit:"كيس",minThreshold:0,...(itemKind?{itemKind}:{})}},"2026-11-20T09:00:00Z");
 // إسطبلي: رسالة الارتباط تسمي الخيل المتأثرة.
 assert.throws(()=>edit("supply"),/ببرامج تغذية الخيل: خيل/);assert.equal(edit().mealTypes[0].itemKind,"feed");
});

test("بطاقات المالك ووكيله تستعمل سجل المالك المرتبط وتستبعد دفعات غيره",()=>{
  // إسطبلي: تغيّر عمدًا. البطاقة تحسب ما غطّته الدفعات من مستحقات الشهر (لا صافي النقد)، فالدفعات هنا سندات حقيقية مربوطة بالخيل.
  let state=emptyState();
  const horse=(id:string,ownerId:string,boardingFee:number)=>({id,name:id,ownerId,ownerName:ownerId,entryDate:"2026-11-01",dueDate:"2026-11-01",paymentTiming:"start",status:"boarding",boardingFee});
  state.horses=[horse("h","owner",750),horse("x","other",1200)];
  const admin={uid:"admin",role:"admin" as const,displayName:"مالك"};
  for(const [id,amount] of [["h",345],["x",999]] as const)
    state=applyCommand(state,admin,{action:"income.pay",id,requestId:"receipt_"+id,data:{amount,paidAt:"2026-11-03",paymentType:"partial",periods:[],method:"bank",
      expectedRevision:accountRevision(state,state.horses.find(h=>h.id===id)!)}},"2026-11-03T12:00:00Z");
  const html=renderToStaticMarkup(createElement(OwnerHorseCards,{state,ownerId:"owner",month:"2026-11",onOpen(){}}));
  assert.match(html,/750/);assert.match(html,/345/);assert.doesNotMatch(html,/999/);
});
