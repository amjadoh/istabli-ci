import test from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import assert from "node:assert/strict";
import { notificationFunctions } from "../functions/src/notification-server";
import { applyCommand, emptyState } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";

function stable() {
  const sid="test-stable",base="stables/"+sid,rows=new Map<string,any>();
  const ref=(path:string):any=>({path,id:path.split("/").at(-1),get:async()=>({exists:rows.has(path),data:()=>rows.get(path),ref:ref(path)})});
  function collection(path:string,condition?:{key:string;op:string;value:any}) {
    const q={orderBy:()=>q,limit:()=>q,where:(key:string,op:string,value:any)=>collection(path,{key,op,value}),get:async()=>{
      const docs=[...rows.keys()].filter(p=>p.slice(0,p.lastIndexOf("/"))===path && (!condition || (condition.op===">" ? rows.get(p)[condition.key]>condition.value : rows.get(p)[condition.key]<condition.value))).map(p=>({...ref(p),ref:ref(p),data:()=>rows.get(p)}));
      return {docs,size:docs.length};
    }};
    return q;
  }
  // حد المعاملة في الخادم 450 كتابة.
  const db:any={doc:ref,collection,runTransaction:async(fn:any)=>{let writes=0;const write=(action:()=>void)=>{assert.ok(++writes<=450,"المعاملة تتجاوز 450 كتابة");action();};return fn({
    get:(r:any)=>r.get(),delete:(r:any)=>write(()=>rows.delete(r.path)),set:(r:any,v:any)=>write(()=>rows.set(r.path,v)),create:(r:any,v:any)=>write(()=>{assert.ok(!rows.has(r.path));rows.set(r.path,v);})
  });}};
  rows.set(base,{});
  const horse={id:"h",name:"تجريبي",ownerId:"o",status:"boarding",entryDate:"2026-08-01",dueDate:"2026-10-01",boardingFee:700};
  rows.set(base+"/horses/h",horse);
  const task=notificationFunctions(db,"(default)",{region:"us-central1",maxInstances:1},async()=>({})).remindCollections;
  return {rows,base,horse,async night(day:string){
    const date=new Date(day+"T21:00:00+03:00");
    const clock=test.mock.timers;
    clock.enable({apis:["Date"],now:date});
    try{await task.run({scheduleTime:date.toISOString()});}finally{clock.reset();}
    return [...rows.values()].filter(r=>r.event?.kind==="arrears");
  }};
}
test("a later accounting start yields the same zero as the owner's statement",async()=>{
  const f=stable(),initial=emptyState();
  initial.horses=[{...f.horse,entryDate:"2026-11-01"}];
  initial.settings=[{id:"main"}];
  const state=applyCommand(initial,{uid:"manager",displayName:"مدير",role:"admin"},
    {action:"finance.setup",requestId:"setup-boundary",data:{expectedStartDate:"2026-11-01"}},"2026-11-01T12:00:00Z");
  // An imported horse has an earlier entry than the already fixed accounting start.
  state.horses=[f.horse];
  f.rows.set(f.base+"/settings/main",state.settings[0]);
  assert.equal(horseAccount(state,f.horse,"2026-11-01").items.filter(i=>i.dueDate<"2026-11-01").reduce((n,i)=>n+i.remaining,0),0);
  assert.equal((await f.night("2026-11-01")).length,0);
});
test("one arrears reminder on day one and day eight, including nightly retries",async()=>{
  const f=stable();
  for(const [day,count] of [["01",1],["01",1],["02",1],["07",1],["08",2],["09",2]] as const)
    assert.equal((await f.night("2026-11-"+day)).length,count);
  for(const row of await f.night("2026-11-09")) assert.ok(row.expireAt.toMillis()>row.expiresAt.toMillis());
});

test("settlement stops the weekly series and an independent new overdue balance starts another",async()=>{
  const f=stable();
  assert.equal((await f.night("2026-11-01")).length,1);
  f.rows.set(f.base+"/incomes/payment",{horseId:"h",status:"collected",accountVersion:1,amount:700,
    collectedAt:"2026-11-02",allocations:[{id:"boarding_2026-10-01",amount:700}]});
  assert.equal((await f.night("2026-11-02")).length,1);
  f.rows.set(f.base+"/horses/later",{...f.horse,id:"later"});
  assert.equal((await f.night("2026-11-03")).length,2);
});

test("the existing scheduler also retires old pre-TTL deliveries and reminders",async()=>{
  const f=stable(),old=Date.parse("2026-06-01T00:00:00Z");
  const delivery=f.base+"/pushDeliveries/old",reminder=f.base+"/pushReminders/old";
  f.rows.set(delivery,{startedAt:old,status:"sent"});
  f.rows.set(reminder,{expiresAt:Timestamp.fromMillis(old)});
  await f.night("2026-11-01");
  assert.equal(f.rows.has(delivery),false);
  assert.equal(f.rows.has(reminder),false);
});

test("إسطبل بـ120 خيلًا تستحق أول الشهر وأربعة من الإدارة: كل التنبيهات تصل على دفعات، مرة واحدة ولو أُعيدت المهمة (كانت تُرفض كلها)",async()=>{
  const f=stable();
  f.rows.delete(f.base+"/horses/h");
  for(let i=0;i<120;i++) f.rows.set(f.base+"/horses/h"+i,{...f.horse,id:"h"+i,name:"خيل "+i,entryDate:"2026-11-01",dueDate:"2026-11-01",paymentTiming:"start"});
  for(let i=0;i<4;i++) f.rows.set(f.base+"/users/u"+i,{role:i?"employee":"admin",disabled:false,membershipApproved:true});
  const alerts=()=>[...f.rows.entries()].filter(([path,r])=>path.includes("/staffAlerts/") && r.kind==="collection_due").length;
  await f.night("2026-11-01");
  assert.equal(alerts(),480);
  await f.night("2026-11-01");
  assert.equal(alerts(),480);
});

test("226 مالكًا متأخرًا: كلهم يصلهم التذكير على دفعات، وتنبيه الإدارة معهم (كان حد المعاملة يوقف الكل)",async()=>{
  const f=stable();
  f.rows.delete(f.base+"/horses/h");
  for(let i=0;i<226;i++) f.rows.set(f.base+"/horses/h"+i,{...f.horse,id:"h"+i,name:"خيل "+i,ownerId:"o"+i});
  f.rows.set(f.base+"/horses/due",{...f.horse,id:"due",name:"برق",ownerId:"today",entryDate:"2026-11-01",dueDate:"2026-11-01",paymentTiming:"start"});
  f.rows.set(f.base+"/users/boss",{role:"admin",disabled:false,membershipApproved:true});
  assert.equal((await f.night("2026-11-01")).length,226);
  assert.equal([...f.rows.keys()].filter(path=>path.includes("/staffAlerts/")).length,1);
  assert.equal((await f.night("2026-11-01")).length,226,"الإعادة لا تكرر");
});
