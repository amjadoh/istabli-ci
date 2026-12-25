import {test} from "node:test";
import assert from "node:assert/strict";
import {applyCommand,emptyState,type Actor} from "../functions/src/domain";
import {financialSummary,monthMovement} from "../functions/src/finance";
import {reportData,reportTitle} from "../src/report-data";
const admin:Actor={uid:"a",role:"admin",displayName:"مالك"};
test("تطابق حسبة المخزون والجرد والصافي وتحتفظ النسخة المحفوظة بأرقامها",()=>{
  let s=emptyState();
  s.mealTypes=[{id:"m",name:"صنف",unit:"كيس",minThreshold:0,currentStock:0}];
  const now="2026-11-20T09:00:00Z", month="2026-11";
  const cmd=(action:string,requestId:string,data:Record<string,any>)=>{s=applyCommand(s,admin,{action,id:"m",requestId,data},now);};
  cmd("stock.purchase","purchase_test",{amount:10,total:200,paidAt:"2026-11-20",costPeriod:month,method:"cash"});
  cmd("stock.reconcile","first_count",{actualQuantity:10,reason:"تفعيل",activate:true});
  cmd("stock.reconcile","second_count",{actualQuantity:8,reason:"جرد"});
  cmd("finance.snapshot","save_report",{month});
  const saved=s.financialReports[0], f=financialSummary(s,month);
  assert.equal(f.openingStockValue,0);assert.equal(f.invoicePurchases,200);assert.equal(f.stockValue,160);
  assert.equal(f.consumption.countDifference,40);assert.equal(monthMovement(s,month).net,-40);
  cmd("stock.move","manual_issue",{amount:1,type:"remove"});
  assert.equal(Object.fromEntries(reportData(s,month,saved).lines)["صافي الشهر"],-40);
  assert.equal(Object.fromEntries(reportData(s,month).lines)["صافي الشهر"],-60);
  // إسطبلي (الجولة ٢٥): عنوان التقرير بأرقام لاتينية مثل بقية أرقام البطاقة، ولا أرقام هندية فيه.
  // إسطبلي (D-018، قرار أمجد ٢١ ديسمبر): «حتى تاريخ» يوم العرض، بدل «عُرض في».
  assert.match(reportTitle(month,"2026-11-29",false),/^تقرير نوفمبر 2026 · حتى تاريخ 29 نوفمبر$/);
  assert.doesNotMatch(reportTitle(month,"2026-11-29",false)+reportTitle(month,"2026-12-01",false),/[٠-٩]/);
  assert.match(reportTitle(month,"2026-12-01",false),/غير مقفل/);
});

test("النسخة القديمة تعرض المبلغ المحفوظ دون تفصيل مستعار من حالة اليوم",()=>{
  const s=emptyState();
  const saved={id:"2026-10",createdAt:"2026-10-30T09:00:00Z",summary:{total:400,horses:[]}};
  const rows=Object.fromEntries(reportData(s,"2026-10",saved).lines);
  assert.equal(rows["إجمالي التكلفة المحفوظ"],400);
  assert.equal(rows["مستلزمات الخيل"],undefined);
  assert.equal(rows["صافي الشهر"],undefined);
});

test("التغذية ٣٠٠ والمستلزمات ١٠٠ واليدوي ٢٠ من نفس الحركات بعد تغيير التصنيف",()=>{
  const s=emptyState(), month="2026-11";
  s.horses=[{id:"h",name:"خيل",entryDate:"2026-11-01",status:"private"}];
  s.mealTypes=[{id:"m",itemKind:"supply"}];
  s.inventoryTransactions=[
    {id:"one",mealTypeId:"m",movementKind:"feeding",feedingDate:"2026-11-01",itemKind:"feed",breakdown:[{horseId:"h",batchCostCents:30000}]},
    {id:"two",mealTypeId:"m",movementKind:"feeding",feedingDate:"2026-11-10",itemKind:"supply",breakdown:[{horseId:"h",batchCostCents:10000}]},
    {id:"three",mealTypeId:"m",movementKind:"manual_issue",createdAt:"2026-11-12",type:"remove",batchCostCents:2000}];
  const summary=financialSummary(s,month);
  assert.deepEqual([summary.horses[0].horseFeed,summary.horses[0].horseSupply,summary.horses[0].food],[300,100,400]);
  const rows=Object.fromEntries(reportData(s,month).lines);
  assert.deepEqual([rows["تغذية للخيل"],rows["مستلزمات الخيل"],rows["صُرف للخيل"],rows["صرف يدوي"],rows["التغذية والمستلزمات"],rows["صافي الشهر"]],[300,100,400,20,420,-420]);
});

test("تطابق هللات التقرير المباشر والمحفوظ في اللغتين وبقاء تسمية التسوية القديمة",()=>{
  let state=emptyState();
  const month="2026-11", instant="2026-11-20T09:00:00Z";
  state.mealTypes=[{id:"m",name:"صنف تجريبي",unit:"كيس",minThreshold:0,currentStock:0}];
  state=applyCommand(state,admin,{action:"stock.purchase",id:"m",requestId:"language_purchase",data:{amount:5,total:125.55,paidAt:"2026-11-20",costPeriod:month,method:"cash"}},instant);
  state=applyCommand(state,admin,{action:"finance.snapshot",requestId:"language_report",data:{month}},instant);
  const saved=state.financialReports[0];
  for(const copy of [undefined,saved]){
    const ar=reportData(state,month,copy,"ar"), en=reportData(state,month,copy,"en");
    assert.deepEqual(ar.lines.map(row=>row[1]),en.lines.map(row=>row[1]));
    assert.equal(Object.fromEntries(en.lines)["Bought"],125.55);
    assert.equal(Object.fromEntries(ar.lines)["اشتريت"],125.55);
    assert.match(en.title,/November 2026 report/);
  }
  const old={...saved,summary:{...saved.summary,stockAdjustments:[{label:"تسمية قديمة",value:5.25}]}};
  assert.equal(Object.fromEntries(reportData(state,month,old,"en").lines)["تسمية قديمة"],5.25);
});
