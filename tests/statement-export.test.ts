import { test } from "node:test";
import assert from "node:assert/strict";
import {emptyState} from "../functions/src/domain";
import {statementRows} from "../src/statement-export";
test("نطاقا التصدير يشملان سندات الخيل المحدد أو جميع خيل المالك وحده",()=>{
  const s=emptyState();
  s.horses=["أ","ب","ج"].map((name,i)=>({id:name,name,ownerId:i===2?"آخر":"مالك",status:"boarding",
    dueDate:"2026-11-01",entryDate:"2026-11-01",boardingFee:10.23,paymentTiming:"start"}));
  s.income=s.horses.map(h=>({id:"سند"+h.id,horseId:h.id,collectedAt:"2026-11-02",amount:1.01,accountVersion:1}));
  s.income.push({id:"بعد منتصف الليل",horseId:"ب",status:"collected",accountVersion:1,collectedAt:"2026-11-27T21:30:00Z",amount:8});
  const one=statementRows(s,"مالك","2026-11-27","ب"), all=statementRows(s,"مالك","2026-11-27");
  assert.deepEqual([...new Set(one.map(r=>r[0]))],["ب"]);
  assert.deepEqual([...new Set(all.map(r=>r[0]))],["أ","ب"]);
  // إسطبلي (B-21): غير المسدَّد مما حلّ صف واحد باسمه في الكشف «المتبقي على هذا الخيل» (كان معه «المستحق حتى اليوم» بالمبلغ نفسه)، لا «استحق» لوحة مالك الإسطبل.
  assert.deepEqual(one.filter(r=>r[3]===9.22).map(r=>r[1]),["المتبقي على هذا الخيل","متأخر"]);
  assert.ok(!one.some(r=>String(r[1]).includes("بعد منتصف الليل")));
  assert.ok(one.some(r=>r[1]==="سند سندب"));
  assert.deepEqual(statementRows(s,"مالك","2026-11-27","ج"),[]);
});