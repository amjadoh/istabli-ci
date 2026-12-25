import assert from "node:assert/strict";
import test from "node:test";
import { appointmentDue, bookingEvent, bookingTransition, deliverDevice, pushCopy, pushMessage, pushRecipients } from "../functions/src/push-events";
const users=["admin","admin","employee","owner","viewer","visitor"].map((role,i)=>({id:"u"+i,role,membershipApproved:true,disabled:false,ownerRecordId:"owner"}));
const stableId="stable-test";
const b={who:"owner",ownerId:"owner",createdBy:"u3",status:"pending"};
test("only persisted booking transitions generate a notification",()=>{
  assert.equal(bookingTransition(undefined,b),"booking_new");
  for (const [status,kind] of [["confirmed","booking_confirmed"],["rejected","booking_rejected"],["cancelled","booking_cancelled"]]){
    assert.equal(bookingTransition(b,{status,cancelledByStaff:true}),kind);
    assert.equal(bookingTransition({status},{status,cancelledByStaff:true}),undefined);
  }
  assert.equal(bookingTransition(b,{status:"cancelled",cancelledByStaff:false}),undefined);
  assert.equal(bookingTransition(b,{status:"attended"}),undefined);
});
test("each workflow selects active accounts in its stable",()=>{
  const members=[...users,{...users[0],id:"disabled",disabled:true},{...users[3],id:"pending",membershipApproved:false}];
  for(const kind of ["booking_new","boarding_new"] as const) assert.deepEqual(pushRecipients({stableId,kind},members),["u0","u1","u2"]);
  assert.deepEqual(pushRecipients({stableId,kind:"invite_used"},members),["u0","u1"]);
  // إسطبلي: إشعارات خيل المالك تصله وتصل وكيله المرتبط بالسجل نفسه.
  assert.deepEqual(pushRecipients({stableId,kind:"arrears",ownerId:"owner"},members),["u3","u4"]);
  for(const kind of ["booking_confirmed","booking_rejected","booking_cancelled","appointment"] as const){
    assert.deepEqual(pushRecipients(bookingEvent(kind,stableId,"b",b),members),["u3","u4"]);
    assert.deepEqual(pushRecipients(bookingEvent(kind,stableId,"b",{who:"visitor",visitorId:"u5"}),members),["u5"]);
    assert.deepEqual(pushRecipients(bookingEvent(kind,stableId,"b",{who:"visitor",visitorId:"walk-in"}),members),[]);
  }
});
test("reminder window uses the Riyadh slot and excludes past or cancelled bookings",()=>{
  const start=Date.parse("2026-11-27T09:00:00+03:00"), b={date:"2026-11-27",time:"09:00",status:"confirmed"};
  for(const [ms,due] of [[7200001,false],[7200000,true],[1,true],[0,false],[-1,false]] as const) assert.equal(appointmentDue(b,start-ms),due);
  assert.equal(appointmentDue({...b,status:"cancelled"},start-1000),false);
});
test("every notification carries a system banner and an authenticated destination; only terminal token errors remove a device",async()=>{
  for(const kind of Object.keys(pushCopy) as (keyof typeof pushCopy)[]){
    const msg=pushMessage({kind,stableId,entityId:"b"},"u","tag");
    assert.ok(msg.notification.title && msg.notification.body);
    assert.deepEqual([msg.data.stableId,msg.data.userId,msg.data.page],[stableId,"u",pushCopy[kind][2]]);
    assert.equal(await deliverDevice("fake",msg,async(t,m)=>{assert.equal(t,"fake");assert.deepEqual(m,msg);}),"sent");
    const fails=(code:string)=>async()=>{throw Object.assign(new Error("fake"),{code});};
    assert.equal(await deliverDevice("fake",msg,fails("messaging/registration-token-not-registered")),"dead");
    await assert.rejects(deliverDevice("fake",msg,fails("messaging/server-unavailable")));
  }
});

test("moving a confirmed booking reopens review or tells the customer the new slot",()=>{
  const old={...b,status:"confirmed",date:"2026-11-28",time:"15:00"};
  const moved={...old,date:"2026-11-30",time:"17:20",lastMoveByStaff:true};
  assert.equal(bookingTransition(old,{...moved,lastMoveByStaff:false,status:"pending"}),"booking_new");
  assert.equal(bookingTransition(old,moved),"booking_moved");
  assert.equal(bookingTransition({...old,status:"pending"},{...moved,status:"pending"}),"booking_moved");
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): التاريخ 30/11/2026 كما في التطبيق؛ كان 2026-11-30 الخام.
  assert.match(pushMessage(bookingEvent("booking_moved",stableId,"b",moved),"u3","x").notification.body,/30\/11\/2026.*17:20/);
});

test("notification copy follows the recipient language while navigation stays identical",()=>{
  for(const kind of Object.keys(pushCopy) as (keyof typeof pushCopy)[]) {
    const event={kind,stableId:"sample-stable"};
    const ar=pushMessage(event,"sample-member","tag");
    const en=pushMessage(event,"sample-member","tag",60000,"en");
    assert.deepEqual(ar.data,en.data);
    assert.match(ar.notification.title,/\p{Script=Arabic}/u);
    assert.doesNotMatch(en.notification.title+en.notification.body,/\p{Script=Arabic}/u);
  }
});
