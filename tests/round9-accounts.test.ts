import { chargedAfterMonth } from "../src/owner-statement";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { serviceRevenue } from "../functions/src/services";
import { accountRevision } from "../functions/src/accounts";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { FINANCE } from "../functions/src/finance-terms";
import { CollectionCard } from "../src/owner-collection";
import { horseStatement } from "../src/owner-statement";
import { MonthlyReports } from "../src/monthly-dashboard";
import { displayAmount } from "../src/format";
import { reportData } from "../src/report-data";
import { statementRows } from "../src/statement-export";
import { ReceiptDetails } from "../src/account-ui";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const owner: Actor = { uid: "owner", role: "owner", displayName: "مالك" };
const day = "2026-11-20";
function act(s: State, who: Actor, action: string, data: Record<string, unknown>, id?: string) {
  return applyCommand(s, who, {action, id, data, requestId: "regression_" + action.replace(".", "_")}, day + "T12:00:00Z");
}

test("خروج الخيل يحفظ رسم شهر الخروج الكامل ولو وقع مفتاح الدورة بعد يوم الخروج", () => {
  const state = emptyState();
  state.horses.push({id:"horse", ownerId:"owner", name:"خيل", status:"boarding",
    entryDate:"2026-10-01", dueDate:"2026-10-25", boardingFee:750, paymentTiming:"start"});
  const before = ownerReceivablesToDate(state, day).outstanding;
  assert.equal(before, 1500);
  const after = act(state, admin, "horse.checkout", {exitDate: day, exitReason:"customer_request"}, "horse");
  assert.equal(ownerReceivablesToDate(after, "2026-12-31").outstanding, before);
});

test("يقبل المالك العرض المراجع بتسعمئة ويحفظه للخيل مع وجود سعر افتراضي مختلف", () => {
  let s = emptyState();
  s.services.push({id:"boarding", kind:"horse", name:"الإيواء", price:750});
  s = act(s, owner, "request.create", {horseName:"خيل", age:"4", requestType:"boarding"});
  const id = s.registrationRequests[0].id;
  s = act(s, admin, "request.review", {status:"awaiting_owner_approval", boardingFee:900}, id);
  s = act(s, owner, "request.accept", { expectedOffer: 1, expectedDay: day }, id);
  assert.equal(s.registrationRequests[0].boardingFee, 900);
  assert.equal(s.horses[0].boardingFee, 900);
});

test("تظهر الدفعة المقدّمة موجبة في السند والبطاقة والكشف والتقرير، وتغطي مستحقات الخيل نفسه", () => {
  let s = emptyState();
  s.horses.push({id:"horse", ownerId:"owner", name:"خيل", status:"boarding", entryDate:"2026-11-01",
    dueDate:"2026-11-01", paymentTiming:"start", boardingFee:100});
  s = act(s, admin, "income.pay", {amount:125.50, method:"cash", paymentType:"partial", paidAt:day,
    expectedRevision: accountRevision(s,s.horses[0])}, "horse");
  assert.equal(s.income[0].advanceAmount,25.50);
  const receipt = renderToStaticMarkup(createElement(ReceiptDetails, {receipt:s.income[0]}));
  // إسطبلي: الدفعة المقدّمة موجبة وتبقى للخيل نفسه.
  assert.match(receipt, /* إسطبلي: الاسم المعتمد «دفعة مقدّمة» */ /دفعة مقدّمة وقت التسجيل/);
  s.horses.push({...s.horses[0],id:"other", name:"الثاني"});
  const rows = statementRows(s,"owner",day);
  assert.ok(rows.some(r=>r[0]==="خيل" && r[1]==="دفعة مقدّمة" && r[3]===25.5));
  assert.ok(rows.some(r=>r[0]==="خيل" && r[1]===FINANCE.horseBalance && r[3]===0));
  assert.ok(rows.some(r=>r[0]==="الثاني" && r[1]===FINANCE.horseBalance && r[3]===100));
  const card=renderToStaticMarkup(createElement(CollectionCard,{row:horseStatement(s,s.horses[0],day),owner:true,open:()=>{}}));
  assert.ok(card.includes(FINANCE.credit+" "+displayAmount(25.5)));
  assert.doesNotMatch(card,/[−-]\s*[0-9٠-٩]/u);
  assert.ok(rows.every(r=>r.every(v=>typeof v !== "number" || v>=0)));
  const current = ownerReceivablesToDate(s,day);
  assert.equal(current.credit,25.5);
  assert.equal(current.outstanding,100);
  const label="خيل · دفعة مقدّمة";
  assert.equal(Object.fromEntries(reportData(s,"2026-11").lines)[label],25.5);
  s=act(s,admin,"finance.snapshot",{month:"2026-11"});
  const snapshot=s.financialReports[0];
  const later={...s,income:[]};
  const savedView=renderToStaticMarkup(createElement(MonthlyReports,{state:later,month:"2026-11",admin:true,onSave:()=>{}}));
  assert.ok(savedView.includes(label+" "+displayAmount(25.5)));
  assert.equal(Object.fromEntries(reportData(later,"2026-11",snapshot).lines)[label],25.5);
  assert.equal(Object.fromEntries(reportData(later,"2026-11").lines)[label],undefined);
  const next = statementRows(s,"owner","2026-12-10","horse");
  assert.ok(next.some(r=>r[3]===100 && r[4]===25.5 && r[5]===74.5));
  assert.match(receipt, /25.50/);
});

test("يشمل العرض المعتمد التمشية الشهرية مع الإيواء في حساب الخيل", () => {
  let s = emptyState();
  s.services = [{id:"walk",name:"تمشية",kind:"horse",billing:"monthly",price:150,active:true,inRegistration:true}];
  s = act(s,owner,"request.create",{horseName:"خيل",age:"4",requestType:"boarding",services:["walk"]});
  const id=s.registrationRequests[0].id;
  s=act(s,admin,"request.review",{status:"awaiting_owner_approval",boardingFee:750,services:[{serviceId:"walk",price:150}]},id);
  s=act(s,owner,"request.accept",{ expectedOffer: 1, expectedDay: day },id);
  assert.equal(s.horses[0].boardingFee+serviceRevenue(s.horses[0],"2026-11"),900);
});

test("يرفض صاحب الطلب عرض الإيواء دون تسجيل الخيل أو رسوم، ولا يقبل العرض بعد الرفض",()=>{
  let s = act(emptyState(), owner, "request.create", {horseName:"خيل", age:"4", requestType:"boarding"});
  const id=s.registrationRequests[0].id;
  s=act(s,admin,"request.review",{status:"awaiting_owner_approval",boardingFee:900},id);
  assert.throws(()=>act(s,{...owner,uid:"another"},"request.accept",{decision:"decline"},id));
  s=act(s,owner,"request.accept",{decision:"decline",expectedOffer:1},id);
  assert.equal(s.registrationRequests[0].status,"rejected");
  assert.equal(s.horses.length,0);assert.equal(s.income.length,0);
  // إسطبلي (T-157): قبول بمعرّف الرفض المحفوظ كان يُقال عنه «تم» بلا أثر؛ صار يُرفض.
  assert.throws(()=>act(s,owner,"request.accept",{ expectedOffer: 1, expectedDay: day },id),/حُفظت العملية الأولى/);
  assert.throws(()=>applyCommand(s,owner,{action:"request.accept",id,requestId:"after_declining",data:{}},day+"T13:00:00Z"),/بانتظار موافقتك/);
});

test("الكشف: «منها … تُستحق بعد نهاية الشهر» بلا علاج وقع في الشهر نفسه (عطل 101)", () => {
  const items = [{ kind: "boarding", dueDate: "2026-12-01", amount: 1800 }, { kind: "service", dueDate: "2027-01-01", amount: 500 },
    { kind: "expense", dueDate: "2027-01-01", incurredAt: "2026-12-10", amount: 300 }, { kind: "expense", dueDate: "2027-01-01", incurredAt: "2026-12-28", amount: 400 }] as any[];
  assert.equal(chargedAfterMonth(items, "2026-12-25"), 900);
});
