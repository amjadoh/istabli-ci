import test from "node:test";
import assert from "node:assert/strict";
import { pushDestination } from "../src/push-navigation";

test("a tap waits for the correct account, stable and screen access before opening", () => {
  const session = { uid: "u", current: "s", memberships: [{ id: "s" }], ready: true, role: "owner" };
  const target = { userId: "u", stableId: "s", page: "bookings" };
  assert.equal(pushDestination(target, {...session, uid: ""}).action, "wait");
  assert.equal(pushDestination(target, {...session, uid: "other"}).action, "discard");
  assert.equal(pushDestination(target, {...session, current: "other"}).action, "switch");
  assert.equal(pushDestination(target, {...session, memberships: []}).action, "wait");
  assert.equal(pushDestination(target, {...session, ready: false}).action, "wait");
  assert.deepEqual(pushDestination(target, session), {action:"open", page:"services", tab:"mine"});
  assert.deepEqual(pushDestination(target, {...session,role:"visitor"}), {action:"open", page:"bookings"});
  assert.deepEqual(pushDestination({...target,page:"schedule"}, {...session,role:"employee"}), {action:"open",page:"services",tab:"bookings"});
  for (const [page, role] of [["members","admin"], ["requests","employee"], ["income","owner"]]) {
    assert.equal(pushDestination({...target,page}, {...session, role}).action, "open");
    assert.equal(pushDestination({...target,page}, {...session, role:"visitor"}).action, "discard");
  }
  assert.equal(pushDestination({...target,page:"feedback"}, {...session,role:"admin",messages:true}).action,"feedback");
  // إسطبلي (D-143): صندوق البلاغات بمفتاحه: يفتح لموظف أُتيح له، ولا يفتح لنائب توقف عنه.
  assert.equal(pushDestination({...target,page:"feedback"}, {...session,role:"employee",messages:true}).action,"feedback");
  assert.equal(pushDestination({...target,page:"feedback"}, {...session,role:"admin",messages:false}).action,"discard");
  assert.equal(pushDestination({...target,page:"feedback"}, {...session,role:"owner",messages:true}).action,"discard");
  assert.equal(pushDestination({...target,page:"feedback"}, {...session,role:"employee"}).action,"discard");
  const inviteToken = "a".repeat(43);
  assert.deepEqual(pushDestination({...target,page:"invite",inviteToken}, {...session,memberships:[]}), {action:"invite",path:"/i/"+inviteToken});
  assert.equal(pushDestination({...target,page:"invite",inviteToken:"../bad"},session).action,"discard");
});

test("a slow device registration finishes before logout removes the installation",async()=>{
  const {changePushDevice}=await import("../src/native-push");
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve;});
  const steps:string[]=[];
  const add=changePushDevice(async()=>{await pending;steps.push("registered");});
  const remove=changePushDevice(async()=>{steps.push("removed");});
  await Promise.resolve();
  assert.deepEqual(steps,[]);
  release();await Promise.all([add,remove]);
  assert.deepEqual(steps,["registered","removed"]);
});
