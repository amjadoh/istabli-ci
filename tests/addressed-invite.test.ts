import test from "node:test";
import assert from "node:assert/strict";
import { Timestamp } from "firebase-admin/firestore";
import { layerFunctions } from "../functions/src/layers";
import { inviteTokenHash } from "../functions/src/layer-rules";

test("the notification handle requires its verified recipient even when the stable and invite IDs are known",async()=>{
  const sid="stable-a",id="a".repeat(64),token="addressed-"+id;
  const email="recipient@example.test",invitePath="invites/"+id,base="stables/"+sid;
  const rows=new Map<string,any>([
    [base,{name:"إسطبل تجريبي"}],
    [base+"/users/founder",{role:"admin",primary:true,membershipApproved:true,disabled:false}],
    [invitePath,{stableId:sid,createdBy:"founder",role:"viewer",status:"open",expiresAt:Timestamp.fromMillis(Date.now()+3600000)}],
  ]);
  const doc=(path:string)=>({path,id:path.split("/").at(-1),get:async()=>({exists:rows.has(path),data:()=>rows.get(path)})});
  const db:any={doc,runTransaction:(fn:any)=>fn({get:(ref:any)=>ref.get(),set:(ref:any,v:any)=>rows.set(ref.path,v),
    update:(ref:any,v:any)=>Object.assign(rows.get(ref.path),v),create:(ref:any,v:any)=>{assert.ok(!rows.has(ref.path));rows.set(ref.path,v);}})};
  const verified=async(r:any)=>{assert.ok(r.auth?.token.email_verified);return {u:{uid:r.auth.uid,email:r.auth.token.email},identity:{} as any};};
  const {inviteAccept,invitePreview}=layerFunctions(db,{},verified);
  const request=(uid:string)=>({data:{token},auth:{uid,token:{email:uid+"@example.test",email_verified:true}}} as any);
  assert.deepEqual(await invitePreview.run(request("recipient")),{valid:false});
  await assert.rejects(inviteAccept.run(request("recipient")),/لم يعد صالح/);
  rows.get(invitePath).recipientHash=inviteTokenHash(email);
  assert.deepEqual(await invitePreview.run(request("other")),{valid:false});
  await assert.rejects(inviteAccept.run(request("other")),/حساب آخر/);
  assert.equal(rows.size,3);
  assert.equal((await invitePreview.run(request("recipient"))).valid,true);
  assert.equal((await inviteAccept.run(request("recipient"))).joined,true);
  assert.equal((await inviteAccept.run(request("recipient"))).joined,false);
  assert.equal(rows.get(base+"/users/recipient").role,"viewer");
  assert.equal(rows.get(invitePath).usedBy,"recipient");
});
