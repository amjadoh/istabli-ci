import test from "node:test";
import assert from "node:assert/strict";
import { layerFunctions } from "../functions/src/layers";
import { LAYER_LIMITS } from "../functions/src/layer-text";
import type { Firestore } from "firebase-admin/firestore";

function fixture() {
  const rows = new Map<string, Record<string, any>>();
  const ref = (path: string) => ({ path, collection: (group: string) => ({ doc: (id: string) => ref(path + "/" + group + "/" + id) }) });
  const snap = (path: string) => ({ ref: ref(path), id: path.split("/").at(-1), exists: rows.has(path), data: () => rows.get(path) });
  const query = (path: string, field: string, value: unknown) => {
    const hits = [...rows].filter(([p, data]) => p.slice(0, p.lastIndexOf("/")) === path && data[field] === value);
    const result = (n: number) => {
      const docs = hits.slice(0, n).map(([p]) => snap(p));
      return { docs, empty: docs.length === 0, size: docs.length };
    };
    return { ...result(hits.length), limit: result };
  };
  const db = { doc: ref, collection: (p: string) => ({where: (f: string, _: string, v: unknown) => query(p, f, v)}),
    runTransaction: (fn: Function) => fn({
      get: (r: any) => r.path ? snap(r.path) : r,
      set: (r: any, d: any) => rows.set(r.path, d),
      create: (r: any, d: any) => { assert.ok(!rows.has(r.path)); rows.set(r.path, d); },
    }) };
  const email = (uid: string) => uid + "@example.test";
  const functions = layerFunctions(db as unknown as Firestore, {}, async r => {
    const uid = r.auth!.uid;
    return { u: {uid,email:email(uid)}, identity: {email:email(uid),emailVerified:true,signInProvider:"google.com",linkedProviders:["google.com"]} };
  });
  function member(sid: string, uid: string, role: string, disabled = false) {
    rows.set("stables/"+sid+"/users/"+uid, {role, email:email(uid), disabled, membershipApproved:true});
    rows.set("users/"+uid+"/memberships/"+sid, {role,disabled});
  }
  const send = (uid: string, data: Record<string,unknown>) => functions.reportProblem.run({auth:{uid},data:{
    text:"اقتراح من حساب تجريبي",requestId:"request-0001",kind:"suggestion",...data,
  }} as any);
  return {rows,member,send};
}

test("member reports use only the target stable inbox and approved managers with a shared daily quota", async () => {
  const { rows,member,send } = fixture(), a = "stable-a", b = "stable-b";
  for (const [uid,role] of [["employee","employee"],["primary","admin"],["deputy","admin"],["viewer","viewer"]]) member(a,uid,role);
  member(a,"disabled","admin",true);
  member(b,"other","admin");
  rows.set("publicStables/"+b,{});
  const route = {stableId:a,destination:"stable"};
  const first = await send("employee",route);
  assert.deepEqual(await send("employee",route), first);
  assert.equal([...rows.keys()].filter(p => p.includes("/appFeedback/")).length,1);
  assert.deepEqual([...rows.keys()].filter(p => p.includes("/staffAlerts/")).map(p => p.split("/")[3]).sort(),["deputy","primary"]);
  await assert.rejects(send("employee",{...route, stableId:b}));
  await assert.rejects(send("employee",{destination:"platform"}));
  await assert.rejects(send("employee",{...route,kind:"other"}));
  assert.ok(![...rows.keys()].some(p=>p.startsWith("platformReports/") || p.startsWith("platformInbox/")));
  member(b,"employee","viewer");
  for(let i=1;i<LAYER_LIMITS.reportsPerAccountPerDay;i++) await send("employee",{...route,requestId:"request-other-"+i});
  await assert.rejects(send("employee",{...route,stableId:b,requestId:"request-over-limit"}),/حد البلاغات/);
});

test("unjoined accounts choose a published stable or platform, while a manager contacts the platform",async () => {
  const { rows,member,send } = fixture();
  rows.set("publicStables/stable-a",{});
  member("stable-a","deputy","admin");
  await assert.rejects(send("guest",{destination:"stable",stableId:"hidden-stable"}));
  await send("guest",{destination:"stable",stableId:"stable-a"});
  await send("guest",{destination:"platform",kind:"problem"});
  await send("deputy",{destination:"platform",stableId:"stable-a"});
  await assert.rejects(send("deputy",{destination:"stable",stableId:"stable-a"}));
  const platform = [...rows].filter(([p])=>p.startsWith("platformReports/")).map(([,d])=>d);
  assert.deepEqual(platform.map(d=>[d.uid,d.kind]),[["guest","problem"],["deputy","suggestion"]]);
});
