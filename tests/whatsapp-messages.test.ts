import test from "node:test";
import assert from "node:assert/strict";
import { bookingMessage, bookingPhone, arrearsMessage, inviteMessage, whatsappShareUrl } from "../src/whatsapp-messages";
import { emptyState } from "../functions/src/domain";
const booking = {id:"b",who:"visitor",visitorId:"v",visitorName:"سالم",serviceName:"الركوب",date:"2026-11-30",time:"17:30",price:75.5,policy:{freeHours:6,noShow:"full"},cancelReason:"توقف الخدمة"};
for (const [kind, expected] of [["confirmed","المبلغ 75.50 ر.س"],["cancelled","توقف الخدمة"],["rejected","تعذّر قبول"],["reminder","نذكّرك"]] as const)
  test("saved booking WhatsApp "+kind, () => {
    const text=bookingMessage(kind,"الواحة",booking);
    // إسطبلي: يقرأ المستلم يوم الموعد ووقته بتنسيق الرسائل العربية.
    for(const part of ["السلام عليكم، سالم", "الركوب", "الواحة", "الاثنين 30/11/2026","5:30 م",expected]) assert.ok(text.includes(part));
    if(kind==="confirmed") assert.match(text,/بـ 6 ساعات على الأقل/);
  });
test("arrears and invitation address the named saved recipient",()=>{
  // إسطبلي: أرقام الرسائل بالأرقام اللاتينية مثل عرض الحساب.
  assert.match(arrearsMessage("الواحة",{id:"o",displayName:"حسن"},120.5),/حسن.*الواحة.*يبلغ 120\.50 ر\.س/);
  // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٨: «نائب مالك الإسطبل» بدل «نائب المدير»، و«وكيل المالك» بدل «مشاهد».
  assert.match(inviteMessage("الواحة","admin","link",0,"حسن"),/حسن.*الواحة.*نائب مالك الإسطبل.*\nlink/);
});
test("phone uses member first and falls back to chooser",()=>{
  const s=emptyState();s.users=[{id:"v",phoneNumber:"٠٥٥١٢٣٤٥٦٧"}];s.visitorAccounts=[{id:"v",phone:"0551112222"}];
  assert.equal(new URL(whatsappShareUrl("نص & رابط",bookingPhone(s,booking))).pathname,"/966551234567");
  assert.equal(new URL(whatsappShareUrl("نص & رابط","bad")).searchParams.get("text"),"نص & رابط");
  assert.equal(new URL(whatsappShareUrl("نص")).pathname,"/");
  s.users=[];assert.equal(bookingPhone(s,booking),"0551112222");
});

test("confirmation mentions a cancellation deadline only for a chargeable fee", () => {
  for (const b of [{...booking,price:0}, {...booking,policy:{freeHours:8,noShow:"none"}}]) {
    const text = bookingMessage("confirmed","تجريبي",b);
    assert.doesNotMatch(text,/الإلغاء|للإلغاء|المبلغ 0/);
    if (b.price) assert.match(text,/75\.50 ر.س/);
  }
});
