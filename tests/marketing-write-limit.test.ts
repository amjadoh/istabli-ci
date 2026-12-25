import test from "node:test";
import assert from "node:assert/strict";
import type { Firestore } from "firebase-admin/firestore";
import { sampleDataFunction } from "../functions/src/sample-data";
import { memoryStore } from "./sample-transaction-store";

function fixture() {
  const db=memoryStore();
  const base="stables/stable-a/";
  const member={role:"admin",primary:true,membershipApproved:true,email:"manager@example.invalid",displayName:"Manager"};
  db.rows.set(base+"users/manager",member);
  db.rows.set(base+"settings/main",{stableName:"Stable A",sampleData:false});
  db.rows.set(base+"owners/existing",{displayName:"Existing"});
  const identity={email:member.email,emailVerified:true,linkedProviders:["google.com"],signInProvider:"google.com"};
  const handler=sampleDataFunction(db as unknown as Firestore,{},async()=>({identity}));
  const call=(action:string,generation?:number,stableId="stable-a")=>handler.run({
    data:{action,stableId,generation},auth:{uid:"manager"}
  } as any) as Promise<any>;
  return {db,base,call};
}

for(const day of ["2026-08-31","2026-01-01","2024-02-29","2026-11-30"]) {
  test("إسطبلي: كتابات معاملات التعبئة والمسح في "+day,async t=>{
    t.mock.timers.enable({apis:["Date"],now:new Date(day+"T09:00:00Z")});
    const {db,base,call}=fixture();
    const ready=await call("prepare");
    const first=db.counts.at(-1)!;
    assert.ok(first>1 && first<=350);
    assert.equal(db.rows.get(base+"settings/main")!.sampleData,false);
    assert.equal((await call("status")).pending,true);
    assert.equal((await call("prepare")).generation,ready.generation);
    assert.equal(db.counts.at(-1),0);
    await assert.rejects(call("finish",ready.generation+1));
    await assert.rejects(call("finish",ready.generation,"stable-b"));

    // إسطبلي: الاستكمال بعد منتصف الليل يعيد بناء الدفتر بتاريخ بداية التعبئة.
    t.mock.timers.tick(86400000);
    const filled=await call("finish",ready.generation);
    const second=db.counts.at(-1)!;
    assert.ok(second>1 && second<=350);
    assert.equal(filled.writes,first+second);
    assert.ok(db.rows.has(base+"financialPeriods/"+day.slice(0,7)));
    assert.equal((await call("finish",ready.generation)).writes,filled.writes);
    assert.equal(db.counts.at(-1),0);
    assert.equal((await call("status")).active,true);
    const start=db.counts.length;
    assert.equal((await call("clear")).removed,filled.created);
    const clearing=db.counts.slice(start);
    assert.ok(clearing.every(w=>w<=350));
    assert.deepEqual(db.rows.get(base+"owners/existing"),{displayName:"Existing"});
    t.diagnostic(day+" fill="+[first,second].join("+")+" clear="+clearing.join("+"));
  });
}

test("إسطبلي: المسح أثناء توقف التعبئة يمنع المرحلة القديمة من إكمال جيل جديد",async t=>{
  t.mock.timers.enable({apis:["Date"],now:new Date("2024-02-29T09:00:00Z")});
  const {db,base,call}=fixture();
  const prepared=await call("prepare");
  const count=db.counts.at(-1)!-1;
  assert.equal((await call("clear")).removed,count);
  assert.equal([...db.rows.keys()].some(path=>path.startsWith(base+"inventoryTransactions/")),false);
  const next=await call("prepare");
  assert.notEqual(next.generation,prepared.generation);
  await assert.rejects(call("finish",prepared.generation));
  assert.equal((await call("status")).pending,true);
  assert.equal((await call("finish",next.generation)).active,true);
});
