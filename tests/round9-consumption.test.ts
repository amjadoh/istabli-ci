import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyState, applyCommand, type Actor} from "../functions/src/domain";
import {incomeStatement} from "../functions/src/home-summary";
const admin:Actor = {uid:"a",role:"admin",displayName:"مدير"};
const month = "2026-11", instant = "2026-11-20T09:00:00Z";
function stock() {
  const s = emptyState();
  s.mealTypes = [{id:"item", name:"صنف", unit:"عبوة", currentStock:0,pricePerUnit:0,minThreshold:0}];
  return applyCommand(s,admin,{action:"stock.purchase",id:"item",requestId:"purchase_test",data:{
    amount:5,total:125.5,paidAt:"2026-11-20",costPeriod:month,method:"cash"}},instant);
}
test("شراء المخزون لا يغير صافي الشهر قبل الصرف وتدخل قيمة الصرف اليدوي وحدها", () => {
  const s = stock();
  assert.equal(incomeStatement(s,month,month).net,0);
  const issued = applyCommand(s,admin,{action:"stock.move",id:"item",requestId:"manual_issue_test",
    data:{type:"remove",amount:2,reason:"صرف مستلزمات"}},instant);
  assert.equal(incomeStatement(issued,month,month).net,-50.2);
  assert.equal(incomeStatement(issued,month,month).purchases,125.50);
});
test("الخطة لا تصبح استهلاكًا وتعديل سعر الإيواء الافتراضي لا يعيد تسعير عقد قائم", () => {
  const s=emptyState();
  s.horses=[{id:"h",name:"خيل",status:"boarding",ownerId:"o",entryDate:"2026-11-01",dueDate:"2026-11-01",boardingFee:750,
    feeding:[{mealTypeId:"feed",quantity:1}]}];
  s.mealTypes=[{id:"feed",name:"علف",unit:"كيس",pricePerUnit:20,currentStock:20}];
  s.services=[{id:"boarding",kind:"horse",price:750}];
  const before = incomeStatement(s,month,month);
  assert.equal(before.net,750);
  s.services[0].price=900;
  assert.equal(incomeStatement(s,month,month).net,before.net);
  s.inventoryTransactions.push({id:"meal",movementKind:"feeding",mealTypeId:"feed",feedingDate:"2026-11-20",
    breakdown:[{horseId:"h",amount:1,unitPrice:20}]});
  assert.equal(incomeStatement(s,month,month).net,730);
});

test("السجل القديم غير المسعّر يعلن نقص التكلفة ولا يستعير السعر الحالي", () => {
  const s=emptyState();
  s.inventoryTransactions=[{id:"old",type:"remove",amount:2,createdAt:instant}];
  assert.equal(incomeStatement(s,month,month).incomplete,true);
});
