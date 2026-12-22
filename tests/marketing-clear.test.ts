import test from "node:test";
import assert from "node:assert/strict";
import { sampleDataFunction,editedSampleKeys } from "../functions/src/sample-data";
import type { Firestore } from "firebase-admin/firestore";

import {memoryStore} from "./sample-transaction-store";
test("sample fill and clear preserve unrelated stable records, edited horses and their dependencies",async t=>{
  t.mock.timers.enable({apis:["Date"],now:new Date("2026-11-30T12:00:00Z")});
  const db=memoryStore(), base="stables/stable-a/",stateKey=base+"sampleData/state";
  const member={role:"admin",primary:true,membershipApproved:true,email:"boss@example.invalid",displayName:"Boss"};
  db.rows.set(base+"users/boss",member);
  db.rows.set(base+"settings/main",{stableName:"Stable A",sampleData:false});
  db.rows.set(base+"owners/original",{displayName:"Original"});
  db.rows.set("stables/stable-b/owners/original",{displayName:"Separate"});
  const before=new Map(db.rows);
  const handler=sampleDataFunction(db as unknown as Firestore,{},async()=>({identity:{email:member.email,emailVerified:true,linkedProviders:["google.com"],signInProvider:"google.com"}}));
  const call=(action:string,stableId="stable-a")=>handler.run({data:{action,stableId},auth:{uid:"boss"}} as any) as Promise<any>;
  await assert.rejects(call("fill","stable-b"));
  const fill=await call("fill");
  // إسطبلي: عدد الكتابات يشمل معاملتي التعبئة.
  assert.equal(fill.writes,db.counts.reduce((a,b)=>a+b,0));
  assert.equal(db.counts.length,2);
  await assert.rejects(call("fill"));
  // إسطبلي (س5): دخول زائر بعد التعبئة ينسخ خدماتها المعروضة له، والمسح يزيل النسخة مع خدمتها ولا يمس نسخة خدمة حقيقية.
  const sampleServices=[...db.rows.keys()].filter(k=>k.startsWith(base+"services/")).map(k=>k.split("/").at(-1)!);
  assert.ok(sampleServices.length>0);
  for(const id of sampleServices)db.rows.set(base+"visitorServices/"+id,{kind:"booking",name:"نسخة"});
  // Daily scheduler writes after filling may require multiple transactions to clear.
  for(let i=0;i<650;i++) db.rows.set(base+"inventoryTransactions/later-"+i,{movementKind:"feeding",mealTypeId:"sample-1-feed-alfalfa"});
  const cleared=await call("clear");
  assert.equal(cleared.removed,fill.created+650);assert.equal(cleared.kept,0);
  for(const [path,value] of before)assert.deepEqual(db.rows.get(path),value);
  assert.deepEqual([...db.rows.keys()].filter(k=>!before.has(k)).sort(),[base+"operationUpdates/ledger",stateKey]);
  const group=db.rows.get(stateKey)!.nameGroup;
  db.rows.set(base+"settings/main",{stableName:"إسطبل الريان",sampleData:false});
  await call("fill");
  assert.equal(db.rows.get(stateKey)!.nameGroup,group);
  const horse="sample-2-horse-ghaith",path=base+"horses/"+horse;
  const edited={...db.rows.get(path),name:"Edited"};
  db.rows.set(path,edited);
  const record=db.rows.get(stateKey)!;
  record.edited=editedSampleKeys(record,"user-edit-1",["horses/"+horse]);
  const result=await call("clear");
  assert.ok(result.kept>0);assert.deepEqual(db.rows.get(path),edited);
  assert.deepEqual([...db.rows.keys()].filter(k=>k.startsWith(base+"horses/")),[path]);
  assert.ok(db.rows.has(base+"services/sample-2-svc-exercise"));
  assert.equal(db.rows.get("stables/stable-b/owners/original")?.displayName,"Separate");
});

