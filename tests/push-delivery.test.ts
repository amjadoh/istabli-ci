import test from "node:test";
import assert from "node:assert/strict";
import { pushFunctions, queueAppointment } from "../functions/src/push-server";
import type { PushTransport } from "../functions/src/push-events";
import { Timestamp } from "firebase-admin/firestore";

function fixture(injected?: PushTransport) {
  const scans:string[]=[];
  const records=new Map<string,any>();
  const ref=(path:string):any=>({
    path,id:path.split("/").at(-1),delete:async()=>records.delete(path),
    update:async(v:any)=>records.set(path,{...records.get(path),...v}),
    get:async()=>({ref:ref(path),id:path.split("/").at(-1),exists:records.has(path),get:(k:string)=>records.get(path)?.[k],data:()=>records.get(path)}),
  });
  function collection(path:string) {
    const docs=async(field?:string,value?:string)=>({docs:await Promise.all([...records.keys()]
      .filter(k=>k.slice(0,k.lastIndexOf("/"))===path && (!field || records.get(k)[field]===value)).map(k=>ref(k).get()))});
    return {get:()=>{scans.push(path);return docs();},doc:(id:string)=>ref(path+"/"+id),where:(f:string,_:string,v:string)=>({get:()=>docs(f,v)})};
  }
  const db:any={doc:ref,collection,runTransaction:async(fn:any)=>fn({
    get:(r:any)=>r.get(),set:(r:any,v:any)=>records.set(r.path,v),update:(r:any,v:any)=>r.update(v),
    create:(r:any,v:any)=>{assert.ok(!records.has(r.path));records.set(r.path,v);},delete:(r:any)=>r.delete(),
  })};
  const sent:string[]=[];
  const transport:PushTransport=async(t)=>{if(t.startsWith("obsolete"))throw Object.assign(new Error(),{code:"messaging/registration-token-not-registered"});sent.push(t);};
  const services=pushFunctions(db,{region:"us-central1",maxInstances:1},"(default)",async(r:any)=>({
    u:{uid:r.auth.uid},identity:{email:r.auth.uid+"@example.test",emailVerified:true,signInProvider:"google.com",linkedProviders:["google.com"]},
  }),injected || transport);
  const sid="stable-test",uid="staff",base="stables/"+sid;
  records.set(base+"/users/"+uid,{role:"admin",uid,email:uid+"@example.test",membershipApproved:true,disabled:false});
  const update=(uid:string,data:any)=>services.updatePushDevice.run({auth:{uid,token:{auth_time:Math.floor(Date.now()/1000)}},data:{stableId:sid,...data}} as any);
  return {scans,records,db,services,update,sent,base,sid,uid};
}

test("verified multi-device registration, isolation, deactivation and permanent-token cleanup",async()=>{
  const f=fixture(), id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const token=(n:number)=>"synthetic-device-token-"+n;
  await assert.rejects(f.update("outsider",{deviceId:id(1),token:token(1)}));
  for(const n of [1,2,3,4]) await f.update(f.uid,{deviceId:id(n),token:n===3?"obsolete-synthetic-token":token(n)});
  await f.update(f.uid,{deviceId:id(4),action:"remove"});
  const path=f.base+"/registrationRequests/r";
  f.records.set(path,{status:"pending"});
  const event={id:"test-event",time:new Date().toISOString(),params:{sid:f.sid,id:"r"},data:await f.db.doc(path).get()} as any;
  await f.services.boardingPush.run(event);
  await f.services.boardingPush.run(event);
  assert.deepEqual(f.sent.sort(),[token(1),token(2)]);
  assert.equal([...f.records.keys()].filter(k=>k.startsWith("pushDevices/")).length,2);
});
test("slot marker is stable across scheduler passes and a moved or cancelled appointment is suppressed",async()=>{
  const f=fixture(),path=f.base+"/bookings/b";
  const local=new Date(Date.now()+3600000+3*3600000).toISOString();
  const b={status:"confirmed",who:"visitor",visitorId:f.uid,date:local.slice(0,10),time:local.slice(11,16)};
  f.records.set(path,b);
  const booking=f.db.doc(path);
  await queueAppointment(f.db,f.sid,booking);
  await queueAppointment(f.db,f.sid,booking);
  const reminders=[...f.records.keys()].filter(k=>k.includes("/pushReminders/"));
  assert.equal(reminders.length,1);
  assert.ok(f.records.get(reminders[0]).expireAt.toMillis()>Date.now());
  await f.update(f.uid,{deviceId:"00000000-0000-4000-8888-000000000001",token:"synthetic-reminder-device"});
  const event={params:{sid:f.sid,id:"mock"},data:await f.db.doc(reminders[0]).get()} as any;
  f.records.set(path,{...b,status:"cancelled"});
  await f.services.reminderPush.run(event);
  assert.equal(f.sent.length,0);
  f.records.set(path,b);
  await f.services.reminderPush.run(event); await f.services.reminderPush.run(event);
  assert.equal(f.sent.length,1);
  assert.ok(f.records.get(reminders[0]).sentAt instanceof Timestamp);
});

test("an account without a stable controls only its own device registration for invitations", async () => {
  const f = fixture(), deviceId = "00000000-0000-4000-8000-000000000005";
  const scope = { stableId: undefined, scope: "account", deviceId };
  await f.update("invitee", {...scope,token:"synthetic-invitation-device"});
  await f.update("other", {...scope,action:"remove"});
  assert.equal([...f.records.values()].filter(v=>v.userId==="invitee").length,1);
  await f.update("invitee", {...scope,action:"remove"});
  assert.equal([...f.records.values()].filter(v=>v.userId==="invitee").length,0);
});

const deviceId="00000000-0000-4000-8888-000000000003";
function confirmation(f:ReturnType<typeof fixture>,now:number,start:number) {
  const slot=new Date(start+3*3600000).toISOString();
  const path=f.base+"/bookings/day-eight";
  const row={status:"confirmed",who:"visitor",visitorId:f.uid,date:slot.slice(0,10),time:slot.slice(11,16)};
  f.records.set(path,row);
  return {id:"confirmation",time:new Date(now).toISOString(),params:{sid:f.sid,id:"day-eight"},
    data:{after:{data:()=>row,ref:f.db.doc(path)},before:{data:()=>({...row,status:"pending"})}}} as any;
}
test("a day-eight confirmation reaches the registered device until logout",async t=>{
  const start=Date.now(), f=fixture();
  await f.update(f.uid,{deviceId,token:"synthetic-eight-day-token"});
  t.mock.method(Date,"now",()=>start+8*86400000);
  const event=confirmation(f,Date.now(),Date.now()+86400000);
  await f.services.bookingPush.run(event);
  assert.deepEqual(f.sent,["synthetic-eight-day-token"]);
  await f.update(f.uid,{scope:"account",stableId:undefined,deviceId,action:"remove"});
  await f.services.bookingPush.run({...event,id:"after-logout"});
  assert.equal(f.sent.length,1);
});
test("booking recipient lookup stays scoped and delivery receipts expire",async()=>{
  const f=fixture();
  await f.update(f.uid,{deviceId,token:"synthetic-targeted-device"});
  await f.services.bookingPush.run(confirmation(f,Date.now(),Date.now()+86400000));
  assert.equal(f.scans.includes(f.base+"/users"),false);
  const receipt=[...f.records.entries()].find(([p])=>p.includes("/pushDeliveries/"))![1];
  assert.ok(receipt.expireAt.toMillis()>Date.now());
});
for(const reason of ["slot","window"])test("temporary FCM failure cannot outlive "+reason,async t=>{
  let attempts=0;
  const f=fixture(async()=>{if(++attempts===1)throw Object.assign(new Error(),{code:"messaging/server-unavailable"});});
  await f.update(f.uid,{deviceId,token:"synthetic-temporary-device"});
  const now=Date.now(),event=confirmation(f,now,now+(reason==="slot"?3600000:86400000));
  await assert.rejects(f.services.bookingPush.run(event));
  t.mock.method(Date,"now",()=>now+(reason==="slot"?3600000:7200000)+1000);
  await f.services.bookingPush.run(event);
  assert.equal(attempts,1);
});
test("boarding outcomes reach the applicant in this stable only",async()=>{
  const f=fixture(),applicant="visitor",record=f.base+"/registrationRequests/r";
  f.records.set(f.base+"/users/"+applicant,{email:applicant+"@example.test",role:"visitor",disabled:false,membershipApproved:true});
  await f.update(f.uid,{deviceId,token:"synthetic-management-device"});
  await f.update(applicant,{deviceId:deviceId.replace(/3$/,"4"),token:"synthetic-applicant-device"});
  for(const status of ["awaiting_owner_approval","rejected","approved"]) {
    const row={status,ownerId:applicant};
    f.records.set(record,row);
    await f.services.boardingStatusPush.run({id:status,time:new Date().toISOString(),params:{sid:f.sid,id:"r"},data:{
      before:{data:()=>({status:"pending"})},after:{data:()=>row,ref:f.db.doc(record)}}} as any);
  }
  assert.deepEqual(f.sent,Array(3).fill("synthetic-applicant-device"));
});
test("staff alerts push only to the inbox holder and recheck their current role",async()=>{
  const f=fixture();
  await f.update(f.uid,{deviceId,token:"synthetic-inbox-device"});
  const event=(kind:string)=>({id:kind,time:new Date().toISOString(),params:{sid:f.sid,uid:f.uid,id:"alert"},
    data:{data:()=>({kind,userId:f.uid})}} as any);
  for(const kind of ["stock_low","stock_empty","collection_due","management_message"])await f.services.staffAlertPush.run(event(kind));
  assert.equal(f.sent.length,4);
  f.records.get(f.base+"/users/"+f.uid).role="owner";
  await f.services.staffAlertPush.run({...event("collection_due"),id:"late"});
  assert.equal(f.sent.length,4);
});

test("a directed invite survives a transient FCM failure and never duplicates a successful retry",async()=>{
  let attempts=0;
  const f=fixture(async()=>{if(++attempts===1)throw Object.assign(new Error(),{code:"messaging/server-unavailable"});});
  const email="applicant@example.test",id="a".repeat(64);
  const {getAuth}=await import("firebase-admin/auth");
  const {initializeApp,getApps}=await import("firebase-admin/app");
  if(!getApps().length)initializeApp({projectId:"demo-stables"});
  const auth=getAuth(),lookup=auth.getUserByEmail;
  auth.getUserByEmail=async()=>({uid:f.uid,email,emailVerified:true,disabled:false}) as any;
  try {
    const {inviteTokenHash}=await import("../functions/src/layer-rules");
    const expiresAt=Timestamp.fromMillis(Date.now()+7200000);
    f.records.set("invites/"+id,{status:"open",stableId:f.sid,recipientHash:inviteTokenHash(email),expiresAt});
    await f.update(f.uid,{deviceId,token:"synthetic-directed-invite"});
    const path=f.base+"/pushReminders/invite-"+id;
    f.records.set(path,{event:{kind:"invite_new",entityId:id},recipientEmail:email,expiresAt});
    const event={params:{sid:f.sid,id:"invite-"+id},data:await f.db.doc(path).get()} as any;
    await assert.rejects(f.services.reminderPush.run(event));
    await f.services.reminderPush.run(event);
    await f.services.reminderPush.run(event);
    assert.equal(attempts,2);
  } finally {auth.getUserByEmail=lookup;}
});

test("reopening renews the sixty-day lease and legacy installations use the saved sign-in as a conservative last sighting",async t=>{
  const f=fixture(),now=Date.now(),day=86400000;
  await f.update(f.uid,{deviceId,token:"synthetic-lease-check"});
  const device=[...f.records.keys()].find(p=>p.startsWith("pushDevices/"))!;
  f.records.set(device,{userId:f.uid,token:"synthetic-lease-check",expiresAt:now+7*day});
  let current=now+8*day;
  t.mock.method(Date,"now",()=>current);
  await f.services.bookingPush.run(confirmation(f,current,current+day));
  assert.equal(f.sent.length,1);
  await f.update(f.uid,{deviceId,token:"synthetic-lease-check"});
  assert.equal(f.records.get(device).expiresAt,current+60*day);
  current+=60*day;
  await f.services.bookingPush.run({...confirmation(f,current,current+day),id:"inactive"});
  assert.equal(f.sent.length,1);
});

test("a delayed first attempt retains its original two-hour window across retries",async t=>{
  let attempts=0,now=Date.now();
  const created=now-3600000;
  const f=fixture(async()=>{if(++attempts===1)throw Object.assign(new Error(),{code:"messaging/server-unavailable"});});
  t.mock.method(Date,"now",()=>now);
  await f.update(f.uid,{deviceId,token:"synthetic-delayed-attempt"});
  const event=confirmation(f,created,now+86400000);
  await assert.rejects(f.services.bookingPush.run(event));
  now+=90*60000;
  await f.services.bookingPush.run(event);
  assert.equal(attempts,2);
});

test("a report notification reaches its addressed manager and rechecks membership on delivery", async () => {
  const f = fixture();
  await f.update(f.uid,{deviceId,token:"synthetic-report-device"});
  const path = f.base + "/users/" + f.uid + "/staffAlerts/report-1";
  f.records.set(path,{kind:"app_feedback",userId:f.uid});
  const event = {id:"report-test",time:new Date().toISOString(),params:{sid:f.sid,uid:f.uid,id:"report-1"},data:await f.db.doc(path).get()} as any;
  await f.services.staffAlertPush.run(event);
  await f.services.staffAlertPush.run(event);
  assert.deepEqual(f.sent,["synthetic-report-device"]);
  f.records.get(f.base+"/users/"+f.uid).role="employee";
  await f.services.staffAlertPush.run({...event,id:"new-report"});
  await f.services.staffAlertPush.run({...event,id:"other-stable",params:{...event.params,sid:"other-stable"}});
  assert.equal(f.sent.length,1);
});
test("إشعار بلاغ محفوظ لموظف فُتحت له «الإشعارات والبلاغات»: يصل جهازه، ولا يصل من أُوقفت عنه قبل الإرسال (D-143)", async () => {
  const f = fixture(), member = f.records.get(f.base+"/users/"+f.uid), switches = f.base + "/switches/main";
  await f.update(f.uid,{deviceId,token:"synthetic-report-device"});
  f.records.set(f.base+"/users/"+f.uid+"/staffAlerts/report-1",{kind:"app_feedback",userId:f.uid});
  const send = async (id: string) => f.services.staffAlertPush.run({id,time:new Date().toISOString(),params:{sid:f.sid,uid:f.uid,id:"report-1"},data:await f.db.doc(f.base+"/users/"+f.uid+"/staffAlerts/report-1").get()} as any);
  member.role = "employee"; await send("a"); assert.equal(f.sent.length, 0, "الافتراضي");
  f.records.set(switches,{version:1,values:{employee:{messages:true}}}); await send("b"); assert.equal(f.sent.length, 1);
  member.role = "admin"; f.records.set(switches,{version:2,values:{deputy:{messages:false}}}); await send("c"); assert.equal(f.sent.length, 1);
  f.records.delete(switches); await send("d"); assert.equal(f.sent.length, 2);
});
test("دفعة المالك: تسجيل ثم تصحيح ثم إلغاء = ثلاثة إشعارات بالضبط على جهازه وفي صندوقه، ولا إشعار لأي كتابة غيرها",async()=>{
  const f=fixture(),path=(id:string)=>f.base+"/incomes/"+id,today=new Date(Date.now()+3*3600000).toISOString().slice(0,10),time=new Date().toISOString();
  f.records.set(f.base+"/users/khalid",{role:"owner",uid:"khalid",email:"khalid@example.test",membershipApproved:true,disabled:false});
  await f.update("khalid",{deviceId:"00000000-0000-4000-8888-000000000009",token:"synthetic-payment-token-1"});
  const run=(event:string,id:string,before:any,after:any)=>f.services.paymentPush.run({id:event,time,params:{sid:f.sid,id},
    data:{before:{data:()=>before},after:{data:()=>after,ref:f.db.doc(path(id))}}} as any);
  /** كتابة وصل مشغّلها في وقتها: المحفوظ الآن هو «بعد». */
  const write=(event:string,id:string,before:any,after:any)=>{f.records.set(path(id),after);return run(event,id,before,after);};
  const inbox=()=>[...f.records].filter(([k])=>k.includes("/users/khalid/staffAlerts/")).map(([,x])=>x);
  const r={status:"collected",ownerId:"khalid",horseName:"نجمة",amount:1000,paidAt:today},old={...r,status:"replaced"},fixed={...r,amount:700,correctsReceiptId:"r1"};
  await write("pay-1","r1",undefined,r); await run("pay-1","r1",undefined,r);
  assert.equal(f.sent.length,1,"المشغّل أُعيد بالحدث نفسه: إشعار واحد");
  assert.deepEqual(inbox().map(x=>[x.kind,x.event,x.page]),[["request_update","payment_recorded","income"]]);
  // التصحيح يكتب وثيقتين في عملية واحدة (income.correct): القديمة تصير replaced بلا إشعار، والجديدة تحمله.
  await write("pay-2","r1",r,old);
  assert.equal(f.sent.length,1);
  await write("pay-3","r2",undefined,fixed);
  // الإلغاء يعدّل كذلك دفعات السلسلة نفسها (foldReceipts): تحديث داخلي بلا إشعار.
  await write("pay-4","r1",old,{...old,settlementCancelled:{at:time}});
  await write("pay-5","r2",fixed,{...fixed,receiptAuditLocked:true});
  await write("pay-6","r2",{...fixed,receiptAuditLocked:true},{...fixed,status:"void"});
  assert.deepEqual(inbox().map(x=>x.event),["payment_recorded","payment_corrected","payment_voided"]);
  assert.equal(f.sent.length,3);
  // مشغّل التسجيل تأخر حتى أُلغيت الدفعة (المحفوظ void): لا إشعار تسجيل.
  await run("pay-7","r2",undefined,fixed);
  // دفعة من دفتر قديم (أقدم من 31 يوم): بلا إشعار تسجيل.
  await write("pay-8","r3",undefined,{...r,paidAt:"2025-01-15"});
  assert.equal(f.sent.length,3); assert.equal(inbox().length,3);
  assert.ok(![...f.records.keys()].some(k=>k.includes("/users/"+f.uid+"/staffAlerts/")),"الإدارة لا تستلمه");
});
/** دفعة مالك خيل وصل مشغّلها، ومالكها ووكيله بجهاز لكل واحد. `during`: ما يجري وقت أول إرسال. */
function paymentFixture(during?:(f:ReturnType<typeof fixture>,token:string)=>void|Promise<void>) {
  const messages:{token:string;text:string}[]=[],f:ReturnType<typeof fixture>=fixture(async(token,message)=>{messages.push({token,text:String((message as any).notification?.body || (message as any).data?.body || JSON.stringify(message))});await during?.(f,token);});
  const member=(id:string,role:string,extra={})=>f.records.set(f.base+"/users/"+id,{role,uid:id,email:id+"@example.test",membershipApproved:true,disabled:false,...extra});
  member("khalid","owner"); member("zagent","viewer",{ownerRecordId:"khalid"});
  const path=(id:string)=>f.base+"/incomes/"+id,device=(n:number)=>"00000000-0000-4000-8888-00000000010"+n;
  const run=(event:string,id:string,before:any,after:any,time=new Date().toISOString())=>f.services.paymentPush.run({id:event,time,params:{sid:f.sid,id},data:{before:{data:()=>before},after:{data:()=>after,ref:f.db.doc(path(id))}}} as any);
  const inbox=(uid:string)=>[...f.records].filter(([k])=>k.includes(`/users/${uid}/staffAlerts/`)).map(([,x])=>x);
  return {f,messages,member,path,run,inbox,ready:async()=>{await f.update("khalid",{deviceId:device(1),token:"synthetic-owner-device-1"});await f.update("zagent",{deviceId:device(2),token:"synthetic-agent-device-1"});await f.update("zagent",{deviceId:device(3),token:"synthetic-agent-device-2"});}};
}
const riyadhToday=()=>new Date(Date.now()+3*3600000).toISOString().slice(0,10);
const paid=(extra={})=>({status:"collected",ownerId:"khalid",horseName:"نجمة",amount:1000,paidAt:riyadhToday(),...extra});
test("3: وكيل تغيّر ارتباطه أو أُوقفت عضويته بعد تحديد المستلمين لا يصله إشعار الدفعة، لا على جهاز بعدها ولا في صندوقه",async()=>{
  for (const change of [{ownerRecordId:"noura"},{disabled:true},{role:"visitor"}]) {
    // يتغيّر وقت إرسال جهاز المالك، قبل جهازي الوكيل.
    const x=paymentFixture((f,token)=>{if(token.startsWith("synthetic-owner"))Object.assign(f.records.get(f.base+"/users/zagent"),change);}); await x.ready();
    x.f.records.set(x.path("r1"),paid()); await x.run("p1","r1",undefined,paid());
    assert.deepEqual(x.messages.map(m=>m.token),["synthetic-owner-device-1"],JSON.stringify(change));
    // وصله وهو وكيل: يبقى في صندوقه.
    assert.equal(x.inbox("zagent").length,1);
  }
  // وبين جهاز وجهاز للوكيل نفسه.
  const y=paymentFixture((f,token)=>{if(token==="synthetic-agent-device-1")f.records.get(f.base+"/users/zagent").ownerRecordId="noura";}); await y.ready();
  y.f.records.set(y.path("r1"),paid()); await y.run("p1","r1",undefined,paid());
  assert.deepEqual(y.messages.map(m=>m.token),["synthetic-owner-device-1","synthetic-agent-device-1"]);
  // وقبل إنشاء الإشعار نفسه: تغيّر بعد قراءة الأعضاء.
  const z=paymentFixture(); await z.ready(); z.f.records.set(z.path("r1"),paid());
  const real=z.f.db.runTransaction; let changed=false;
  z.f.db.runTransaction=async(fn:any)=>{if(!changed){changed=true;z.f.records.get(z.f.base+"/users/zagent").ownerRecordId="noura";}return real(fn);};
  await z.run("p1","r1",undefined,paid());
  assert.deepEqual([z.inbox("khalid").length,z.inbox("zagent").length,z.messages.length],[1,0,1]);
});
test("11: تصحيح أو إلغاء أثناء الإرسال: الأقدم لا يصل بعدها جهازًا لم يصله، وآخر مبلغ هو 700",async()=>{
  let x!:ReturnType<typeof paymentFixture>,once=false; const first=paid(),fixed=paid({amount:700,correctsReceiptId:"r1"});
  x=paymentFixture(async(f)=>{if(once)return;once=true;f.records.set(x.path("r1"),{...first,status:"replaced"});f.records.set(x.path("r2"),fixed);await x.run("p2","r2",undefined,fixed);}); await x.ready();
  x.f.records.set(x.path("r1"),first); await x.run("p1","r1",undefined,first);
  const agent=x.messages.filter(m=>m.token.startsWith("synthetic-agent"));
  assert.equal(agent.length,2); for(const m of agent) assert.match(m.text,/700\.00/); assert.equal(x.messages.length,4);
  // والإلغاء بعد التصحيح كذلك.
  let y!:ReturnType<typeof paymentFixture>,done=false;
  y=paymentFixture(async(f)=>{if(done)return;done=true;const gone={...fixed,status:"void"};f.records.set(y.path("r2"),gone);await y.run("p3","r2",fixed,gone);}); await y.ready();
  y.f.records.set(y.path("r2"),fixed); await y.run("p2","r2",undefined,fixed);
  assert.ok(y.messages.filter(m=>m.token.startsWith("synthetic-agent")).every(m=>/أُلغيت|canceled/.test(m.text)),JSON.stringify(y.messages));
});
test("14 و15: 31 يومًا بأيام الرياض ومن وقت الحدث، ودفعة بلا حالة سارية، وتاريخها من وقت التحصيل إن غاب",async t=>{
  t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-24T20:30:00Z")}); // 23:30 بالرياض يوم 24
  const x=paymentFixture(); await x.ready();
  const write=async(id:string,before:any,after:any,time?:string)=>{x.f.records.set(x.path(id),after);await x.run("e_"+id+(before?"_b":""),id,before,after,time);return x.inbox("khalid").length;};
  assert.equal(await write("a",undefined,paid({paidAt:"2026-11-23"})),1,"23 نوفمبر إلى 24 ديسمبر = 31 يومًا، طوال اليوم");
  assert.equal(await write("b",undefined,paid({paidAt:"2026-11-22"})),1,"32 يومًا");
  t.mock.timers.setTime(Date.parse("2026-12-25T20:30:00Z"));
  assert.equal(await write("c",undefined,paid({paidAt:"2026-11-23"}),"2026-12-24T20:30:00Z"),2,"المشغّل أُعيد في اليوم التالي: القرار من وقت الحدث");
  const {status:_status,...old}=paid({amount:250.01,paidAt:undefined,collectedAt:Timestamp.fromMillis(Date.parse("2026-12-01T21:30:00Z"))});
  assert.equal(await write("d",old,{...old,status:"void"}),3);
  assert.match(x.inbox("khalid").at(-1).body ?? JSON.stringify(x.inbox("khalid").at(-1)),/250\.01.*02\/12\/2026/);
});
