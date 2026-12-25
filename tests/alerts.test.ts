import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../functions/src/domain";
import { collectionDueAlerts, stockAlert, eligibleStaff, eligiblePushUser, eligibleAlertRecipient, allowedAlertKinds, deliveryDecision, deviceWantsAlert, riyadhClock, pushCopy, feedbackResolvedAlert } from "../functions/src/alerts";
import { assertSession, sessionExpiresAt } from "../functions/src/session-policy";
test("resolved feedback keeps the recipient and the original report title in both languages", () => {
  const note = {id:"sample",title:"ملاحظة تجريبية",createdBy:"owner-1"};
  const time = "2026-10-31T21:00:00Z";
  const arabic = feedbackResolvedAlert(note,time);
  const english = feedbackResolvedAlert(note,time,"en");
  assert.deepEqual({...english,title:arabic.title,body:arabic.body},arabic);
  assert.equal(english.title,"Your report was resolved");
  assert.equal(english.body,"Resolved: ملاحظة تجريبية.");
});
test("collection reminders use Saudi21:00 and only the unpaid amount due today", () => {
  const s=emptyState();s.horses=[{id:"h",name:"خيل",status:"boarding",entryDate:"2026-10-01",dueDate:"2026-10-18",boardingFee:700}];
  assert.deepEqual(riyadhClock("2026-10-18T18:00:00Z"),{day:"2026-10-18",hour:21});
  // End of each month (default): the October cycle keyed on the 18th is due on the month's last day.
  assert.equal(collectionDueAlerts(s,"2026-10-18").length,0);
  assert.equal(collectionDueAlerts(s,"2026-10-30").length,0);
  // إسطبلي: تنبيه اليوم يصف ما بقي من بنود اليوم فقط.
  assert.equal(collectionDueAlerts(s,"2026-10-31")[0].title,"تحصيل مستحقات الملاك اليوم");
  assert.match(collectionDueAlerts(s,"2026-10-31")[0].body,/مستحق اليوم/);
  assert.equal(collectionDueAlerts(s,"2026-10-31")[0].amount,700);
  s.income=[{id:"r",horseId:"h",accountVersion:1,amount:300,collectedAt:"2026-10-18",allocations:[{id:"boarding_2026-10-18",amount:300}]}];
  assert.equal(collectionDueAlerts(s,"2026-10-31")[0].amount,400);
  s.income[0].amount=900;s.income[0].allocations[0].amount=700;
  assert.equal(collectionDueAlerts(s,"2026-10-31").length,0);
  // Start of each month (in advance): due on the 1st of the cycle's month.
  s.income=[];s.horses[0].paymentTiming="start";
  assert.equal(collectionDueAlerts(s,"2026-10-01")[0].amount,700);
  assert.equal(collectionDueAlerts(s,"2026-10-31").length,0);
  s.horses[0].status="private";
  assert.equal(collectionDueAlerts(s,"2026-10-01").length,0);
});
test("stock low and empty notify on downward transitions once and rearm after replenishment",()=>{
  const meal={id:"m",name:"رودس",unit:"كجم",currentStock:65,minThreshold:20};
  let result=stockAlert(meal);assert.equal(result.alert,undefined);
  meal.currentStock=20;result=stockAlert(meal,result.state);assert.equal(result.alert?.kind,"stock_low");
  assert.equal(result.alert?.english?.body, "رودس · In stock: 20 kg");
  assert.ok(result.alert?.body.endsWith(" كجم"));
  const lowKey=result.alert?.key;result=stockAlert(meal,result.state);assert.equal(result.alert,undefined);
  meal.currentStock=-2;result=stockAlert(meal,result.state);assert.equal(result.alert?.kind,"stock_empty");
  result=stockAlert(meal,result.state);assert.equal(result.alert,undefined);
  meal.currentStock=100;result=stockAlert(meal,result.state);assert.equal(result.alert,undefined);
  meal.currentStock=10;result=stockAlert(meal,result.state);assert.notEqual(result.alert?.key,lowKey);
});
test("only approved enabled staff receive alerts; push does not expose financial details",()=>{
  for(const role of ["admin","employee"])assert.ok(eligibleStaff({id:role,role,disabled:false,membershipApproved:true}));
  for(const role of ["owner","viewer"])assert.ok(!eligibleStaff({id:role,role,disabled:false,membershipApproved:true}));
  assert.ok(!eligibleStaff({id:"x",role:"admin",disabled:true,membershipApproved:true}));
  assert.ok(!eligibleStaff({id:"x",role:"employee",disabled:false,membershipApproved:false}));
  assert.ok(!pushCopy("collection_due").body.includes("700"));
});
test("seven day session expires exactly at seven days rather than on a token refresh",()=>{
  const authTime=Date.parse("2026-10-18T18:00:00Z")/1000;
  assert.equal(sessionExpiresAt(authTime),Date.parse("2026-10-25T18:00:00Z"));
  assert.doesNotThrow(()=>assertSession(authTime,sessionExpiresAt(authTime)-1));
  assert.throws(()=>assertSession(authTime,sessionExpiresAt(authTime)),/7 أيام/);
  assert.throws(()=>assertSession(undefined));
});
const release={packageId:"com.example.stables",versionName:"1.8.1",versionCode:10,url:"https://example.invalid/downloads/app-1.8.1.apk",sha256:"a".repeat(64),size:7687602};
test("all approved members may receive updates and management messages while only staff may receive financial or stock alerts",()=>{
 for(const role of ["admin","employee","owner","viewer"]){const u={id:role,role,disabled:false,membershipApproved:true};assert.ok(eligiblePushUser(u));assert.ok(allowedAlertKinds(u).includes("app_update"));assert.ok(allowedAlertKinds(u).includes("management_message"));assert.equal(allowedAlertKinds(u).includes("collection_due"),["admin","employee"].includes(role));}
 assert.deepEqual(allowedAlertKinds({id:"x",role:"owner",disabled:true,membershipApproved:true}),[]);
 assert.deepEqual(allowedAlertKinds({id:"x",role:"admin",disabled:false,membershipApproved:false}),[]);
});
test("management messages target every enabled active device even without an optional category",()=>{
 const alert={key:"management_request",kind:"management_message" as const,title:"رسالة من إدارة الإسطبل",body:"تنبيه",page:"notifications" as const};
 const device={id:"d",enabled:true,sessionExpiresAt:2000,kinds:[]};
 assert.equal(eligibleAlertRecipient(alert,{id:"owner",role:"owner",disabled:false,membershipApproved:true}),true);
 assert.equal(deviceWantsAlert(device,alert,1000),true);
 assert.equal(deviceWantsAlert({...device,enabled:false},alert,1000),false);
});
test("delivery attempts stop after three claims or 24h, and concurrent workers respect the lease",()=>{
 const now=Date.parse("2026-10-18T12:00:00Z"),row={id:"x",createdAt:"2026-10-18T11:00:00Z",deliveryState:"pending",deliveryAttempts:0};
 for(let attempts=0;attempts<3;attempts++)assert.equal(deliveryDecision({...row,deliveryAttempts:attempts},now),"ready");
 assert.equal(deliveryDecision({...row,deliveryAttempts:3},now),"limit");
 assert.equal(deliveryDecision({...row,deliveryState:"sending",leaseUntil:now+1},now),"leased");
 assert.equal(deliveryDecision({...row,deliveryState:"sending",leaseUntil:now-1},now),"ready");
 assert.equal(deliveryDecision(row,Date.parse(row.createdAt)+86400000),"expired");
 assert.equal(deliveryDecision({...row,deliveryState:"sent"},now),"done");
});
test("resolved report thanks the reporter by title, without the manager's resolution note, and reaches any approved member",()=>{
 const a=feedbackResolvedAlert({id:"note1",title:"تاريخ التحصيل",text:"نص طويل",createdBy:"ahmed"},"2026-11-06T18:00:00Z");
 assert.equal(a.title,"تم حل بلاغك");
 // إسطبلي (الجولة ٢٥): حالة البلاغ الموحدة «تم الحل» (كانت «عولج بلاغك»).
 assert.equal(a.body,"تم الحل: «تاريخ التحصيل».");
 assert.equal(a.userId,"ahmed");assert.equal(a.page,"feedback");assert.equal(a.key,"feedback_resolved_note1");
 for(const role of ["admin","employee","owner"]){const u={id:role,role,disabled:false,membershipApproved:true};
  assert.ok(eligibleAlertRecipient(a as any,u));assert.ok(allowedAlertKinds(u).includes("feedback_resolved"));}
 assert.ok(!eligibleAlertRecipient(a as any,{id:"x",role:"admin",disabled:true,membershipApproved:true}));
 // Devices that chose specific kinds before this kind existed still receive it.
 assert.ok(deviceWantsAlert({id:"d",enabled:true,sessionExpiresAt:Date.now()+1e6,kinds:["stock_low"]},a as any));
});

test("stable report alerts are delivered only to active managers", () => {
  const alert = { kind:"app_feedback", key:"report-1", title:"بلاغ", body:"", page:"feedback" } as const;
  for (const role of ["admin","employee","owner","viewer","visitor"])
    assert.equal(eligibleAlertRecipient(alert,{id:"member",role,membershipApproved:true,disabled:false}), role === "admin");
});

test("يظهر اسم الإسطبل في تنبيه التحديث", () => {
  for (const channel of ["beta", "stable"] as const) assert.ok(pushCopy("app_update", channel, "إسطبل الاختبار").title.endsWith("إسطبل الاختبار"));
});
