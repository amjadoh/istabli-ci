import { test } from "node:test";
import assert from "node:assert/strict";
import * as ledger from "../functions/src/receipt-cash";

test("إجمالي تحصيل المالك وآخر دفعة من سنداته الصحيحة فقط", () => {
  const income = [
    { id: "later-entry", ownerId: "o", amount: 10.25, collectedAt: "2026-11-01", createdAt: "2026-11-14" },
    { id: "correct", ownerId: "o", amount: 125.5, collectedAt: "2026-11-12" },
    ...["void", "pending", "replaced"].map(status => ({ id: status, ownerId: "o", status, amount: 400, collectedAt: "2026-11-15" })),
    { id: "another", ownerId: "other", amount: 80, collectedAt: "2026-11-20" },
  ];
  assert.equal(ledger.ownerReceiptSummary({income}, "o").total, 135.75);
  assert.equal(ledger.ownerReceiptSummary({income}, "o").latest?.id, "correct");
  assert.equal(ledger.ownerReceiptSummary({income}, "none").latest, undefined);
});

// إسطبلي (D-110، قرار أمجد ٢١ ديسمبر): إيراد الزائر بشهر الموعد (رسوم حسابه)، والدفعات نقد بتاريخها.
test("إيراد الزوار يدخل الحركة المالية مرة واحدة وتسوية إلغاء شهر مغلق تظهر في شهرها",async()=>{
  const {emptyState}=await import("../functions/src/domain");
  const {incomeStatement}=await import("../functions/src/home-summary");
  const state=emptyState();
  state.visitorAccounts=[{id:"v",charges:[
    {id:"a",date:"2026-11-12",amount:125.50},
    {id:"b",date:"2026-11-13",amount:15,void:true,voidedAt:"2026-11-21T09:00:00Z"},
    {id:"c",date:"2026-10-12",amount:25,void:true,reversalDate:"2026-11-15"}
  ],payments:[
    {paidAt:"2026-11-12",amount:125.50},
    {paidAt:"2026-11-13",amount:15,void:true,voidedAt:"2026-11-21T09:00:00Z"},
    {paidAt:"2026-10-12",amount:25,void:true,reversalDate:"2026-11-15"}
  ]}];
  assert.equal(incomeStatement(state,"2026-11","2026-11").net,100.50);
  assert.equal(incomeStatement(state,"2026-10","2026-10").net,25);
});
test("تقرير الشهر المحفوظ يتضمن صافي الشهر ودفعات الزوار وقت الحفظ",async()=>{
  const {emptyState,applyCommand}=await import("../functions/src/domain");
  const state=emptyState();
  state.visitorAccounts=[{id:"v",charges:[{id:"a",date:"2026-11-19",amount:125.50}],payments:[{paidAt:"2026-11-19",amount:125.50}]}];
  const next=applyCommand(state,{uid:"admin",role:"admin",displayName:"مدير"},{action:"finance.snapshot",requestId:"save_report_9",data:{month:"2026-11"}},"2026-11-20T09:00:00Z");
  assert.deepEqual(next.financialReports[0].summary.movement,{revenue:125.5,cost:0,visitors:125.5,visitorCash:125.5,recoveries:0,recoveriesIncluded:true,net:125.5});
});
