import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { serviceRevenue } from "../functions/src/services";
import { accountRevision } from "../functions/src/accounts";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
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
  s = act(s, owner, "request.accept", {}, id);
  assert.equal(s.registrationRequests[0].boardingFee, 900);
  assert.equal(s.horses[0].boardingFee, 900);
});

test("السند المحفوظ يبيّن الجزء المقدّم بالهللة بعد توزيع الدفعة على الدين", () => {
  let s = emptyState();
  s.horses.push({id:"horse", ownerId:"owner", name:"خيل", status:"boarding", entryDate:"2026-11-01",
    dueDate:"2026-11-01", paymentTiming:"start", boardingFee:100});
  s = act(s, admin, "income.pay", {amount:125.50, method:"cash", paymentType:"partial", paidAt:day,
    expectedRevision: accountRevision(s,s.horses[0])}, "horse");
  assert.equal(s.income[0].advanceAmount,25.50);
  const receipt = renderToStaticMarkup(createElement(ReceiptDetails, {receipt:s.income[0]}));
  assert.match(receipt, /مقدّم وقت التسجيل/);
  assert.match(receipt, /25.50/);
});

test("يشمل العرض المعتمد التمشية الشهرية مع الإيواء في حساب الخيل", () => {
  let s = emptyState();
  s.services = [{id:"walk",name:"تمشية",kind:"horse",billing:"monthly",price:150,active:true,inRegistration:true}];
  s = act(s,owner,"request.create",{horseName:"خيل",age:"4",requestType:"boarding",services:["walk"]});
  const id=s.registrationRequests[0].id;
  s=act(s,admin,"request.review",{status:"awaiting_owner_approval",boardingFee:750,services:[{serviceId:"walk",price:150}]},id);
  s=act(s,owner,"request.accept",{},id);
  assert.equal(s.horses[0].boardingFee+serviceRevenue(s.horses[0],"2026-11"),900);
});

test("يرفض صاحب الطلب عرض الإيواء دون تسجيل الخيل أو رسوم، ولا يقبل العرض بعد الرفض",()=>{
  let s = act(emptyState(), owner, "request.create", {horseName:"خيل", age:"4", requestType:"boarding"});
  const id=s.registrationRequests[0].id;
  s=act(s,admin,"request.review",{status:"awaiting_owner_approval",boardingFee:900},id);
  assert.throws(()=>act(s,{...owner,uid:"another"},"request.accept",{decision:"decline"},id));
  s=act(s,owner,"request.accept",{decision:"decline"},id);
  assert.equal(s.registrationRequests[0].status,"rejected");
  assert.equal(s.horses.length,0);assert.equal(s.income.length,0);
  assert.equal(act(s,owner,"request.accept",{},id).horses.length,0);
  assert.throws(()=>applyCommand(s,owner,{action:"request.accept",id,requestId:"after_declining",data:{}},day+"T13:00:00Z"),/بانتظار موافقتك/);
});
