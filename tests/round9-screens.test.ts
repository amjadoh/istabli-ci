import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {emptyState} from "../functions/src/domain";
import {ownerReceivablesToDate} from "../functions/src/home-summary";
import {RoleNavigation} from "../src/role-navigation";
import {HorseNetReport,netRows} from "../src/horse-net-report";
import {StockOverview} from "../src/stock-overview";
import {inventoryNeeds} from "../functions/src/inventory-needs";

test("ترتيب التبويبات للشخصيات الخمس",()=>{
 for(const [role,names] of [
   ["admin","الرئيسية الخيل المخزون الخدمات المالية"],["employee","الرئيسية الخيل المخزون الخدمات المالية"],
   ["owner","الرئيسية خيلي الإسطبلات الخدمات حسابي"],["visitor","الخدمات حجوزاتي الإسطبلات حسابي"],
   [undefined,"الترحيب دليل_الإسطبلات الدخول"]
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
 assert.match(html,/المستلزمات: تُصرف يدويًا/);assert.match(html,/value-negative/);
 assert.equal((html.match(/نشارة/g)||[]).length,1);
});

test("التصنيف القديم يبقى علفًا ولا يمكن تحويل صنف مستخدم في التغذية إلى مستلزمات",async()=>{
 const {applyCommand}=await import("../functions/src/domain");
 const s=emptyState(), actor={uid:"admin",role:"admin" as const,displayName:"مدير"};
 s.mealTypes=[{id:"f",name:"صنف",unit:"كيس",currentStock:3,pricePerUnit:3,minThreshold:0}];
 s.horses=[{id:"h",name:"خيل",feeding:[{mealTypeId:"f",quantity:1}]}];
 const edit=(itemKind?:string)=>applyCommand(s,actor,{action:"meal.save",id:"f",requestId:"test-meal-type",
 data:{name:"صنف",unit:"كيس",minThreshold:0,...(itemKind?{itemKind}:{})}},"2026-11-20T09:00:00Z");
 assert.throws(()=>edit("supply"),/برنامج التغذية/);assert.equal(edit().mealTypes[0].itemKind,"feed");
});
