import test from "node:test";
import assert from "node:assert/strict";
import { layerFunctions } from "../functions/src/layers";
import { LAYER_LIMITS } from "../functions/src/layer-text";
import type { Firestore } from "firebase-admin/firestore";

function fixture(displayName?: string) {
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
  const db = { doc: ref, collection: (p: string) => ({doc: (id:string) => ref(p + "/" + id), where: (f: string, _: string, v: unknown) => query(p, f, v)}),
    runTransaction: (fn: Function) => fn({
      get: (r: any) => r.path ? snap(r.path) : r,
      set: (r: any, d: any) => rows.set(r.path, d),
      create: (r: any, d: any) => { assert.ok(!rows.has(r.path)); rows.set(r.path, d); },
    }) };
  const email = (uid: string) => uid + "@example.test";
  const functions = layerFunctions(db as unknown as Firestore, {}, async r => {
    const uid = r.auth!.uid;
    return { u: {uid,email:email(uid),displayName}, identity: {email:email(uid),emailVerified:true,signInProvider:"google.com",linkedProviders:["google.com"]} };
  });
  function member(sid: string, uid: string, role: string, disabled = false) {
    rows.set("stables/"+sid+"/users/"+uid, {role, email:email(uid), disabled, membershipApproved:true});
    rows.set("users/"+uid+"/memberships/"+sid, {role,disabled});
  }
  const send = (uid: string, data: Record<string,unknown>) => functions.reportProblem.run({auth:{uid},data:{
    text:"اقتراح من حساب تجريبي",requestId:"request-0001",kind:"suggestion",...data,
  }} as any);
  const choices = (uid: string, stableId?: string) => functions.reportProblem.run({auth:{uid},data:{action:"memberships", stableId}} as any);
  return {rows,member,send,choices};
}

test("member reports use only the target stable inbox and approved managers with a shared daily quota", async () => {
  const { rows,member,send } = fixture(), a = "stable-a", b = "stable-b";
  for (const [uid,role] of [["employee","employee"],["primary","admin"],["deputy","admin"],["viewer","viewer"]]) member(a,uid,role);
  member(a,"disabled","admin",true);
  member(b,"other","admin");
  publish(rows, b);
  rows.get("stables/stable-a/users/deputy")!.language = "en";
  const route = {stableId:a,destination:"stable"};
  const first = await send("employee",route);
  assert.deepEqual(await send("employee",route), first);
  assert.equal([...rows.keys()].filter(p => p.includes("/appFeedback/")).length,1);
  assert.deepEqual([...rows.keys()].filter(p => p.includes("/staffAlerts/")).map(p => p.split("/")[3]).sort(),["deputy","primary"]);
  for (const [path, alert] of rows) {
    if (path.includes("/staffAlerts/")) {
      // إسطبلي: صندوق المستلم يقرأ العنوان والمتن المخزنين مباشرة.
      assert.deepEqual([alert.title, alert.body], alert.userId === "deputy"
        ? ["Report for stable management", "Open the reports inbox to review it."]
        : ["بلاغ لإدارة الإسطبل", "افتح صندوق البلاغات للاطلاع عليه."]);
    }
  }
  await assert.rejects(send("employee",{...route, stableId:b}));
  await assert.rejects(send("employee",{...route,kind:"other"}));
  assert.ok(![...rows.keys()].some(p=>p.startsWith("platformReports/") || p.startsWith("platformInbox/")));
  member(b,"employee","viewer");
  for(let i=1;i<LAYER_LIMITS.reportsPerAccountPerDay;i++) await send("employee",{...route,requestId:"request-other-"+i});
  await assert.rejects(send("employee",{...route,stableId:b,requestId:"request-over-limit"}),/حد البلاغات/);
  // إسطبلي (D-035، D-127): العضو يختار «إدارة التطبيق» كذلك (كان مرفوضًا)، وبالحد اليومي نفسه.
  await assert.rejects(send("employee",{destination:"platform",stableId:a,requestId:"request-platform-over"}),/حد البلاغات/);
});

test("unjoined accounts choose a published stable or platform, while a manager contacts the platform",async () => {
  const { rows,member,send } = fixture();
  publish(rows);
  member("stable-a","deputy","admin");
  await assert.rejects(send("guest",{destination:"stable",stableId:"hidden-stable"}));
  await send("guest",{destination:"stable",stableId:"stable-a"});
  await send("guest",{destination:"platform",kind:"problem"});
  await send("deputy",{destination:"platform",stableId:"stable-a"});
  await assert.rejects(send("deputy",{destination:"stable",stableId:"stable-a"}));
  const platform = [...rows].filter(([p])=>p.startsWith("platformReports/")).map(([,d])=>d);
  assert.deepEqual(platform.map(d=>[d.uid,d.kind]),[["guest","problem"],["deputy","suggestion"]]);
});

const guestRoute = { destination: "stable", stableId: "stable-a" };
function publish(rows: Map<string, Record<string, any>>, sid = "stable-a") {
  rows.set("stables/" + sid, { status: "active" });
  rows.set("publicStables/" + sid, {});
}

test("a guest can send two reports per stable per day, and replay the receipt after the limit", async () => {
  const { rows, send } = fixture();
  publish(rows); publish(rows, "stable-b");
  const receipt = await send("guest", guestRoute);
  await send("guest", { ...guestRoute, requestId: "request-0002" });
  const before = [...rows];
  await assert.rejects(send("guest", { ...guestRoute, requestId: "request-0003" }), /غد/);
  assert.deepEqual(await send("guest", guestRoute), receipt);
  assert.deepEqual([...rows], before);
  await send("guest", { ...guestRoute, stableId: "stable-b" });
});

test("twenty guest reports exhaust only that stable's guest allowance", async () => {
  const { rows, send, member } = fixture();
  publish(rows); publish(rows, "stable-b");
  member("stable-a", "boss", "admin");
  for (let i = 0; i < 20; i++) await send("guest-" + i, guestRoute);
  const before = [...rows];
  await assert.rejects(send("extra", guestRoute), /غد/);
  assert.deepEqual([...rows], before);
  assert.equal(before.filter(([p]) => p.includes("/staffAlerts/")).length, 20);
  member("stable-a", "employee", "employee");
  await send("employee", guestRoute);
  await send("extra", { ...guestRoute, stableId: "stable-b" });
});

for (const leftBySelf of [false, true]) test("removed or departed member gets guest limits: " + leftBySelf, async () => {
  const { rows, send, member } = fixture();
  publish(rows);
  member("stable-a","former","owner",true);
  Object.assign(rows.get("stables/stable-a/users/former")!, { deleted:true, leftBySelf });
  rows.delete("users/former/memberships/stable-a");
  await send("former", guestRoute);
  await send("former",{ ...guestRoute, requestId:"request-0002" });
  await assert.rejects(send("former",{ ...guestRoute, requestId:"request-0003" }), /غد/);
});

test("a disabled membership blocks stable reports with an explanation and still permits platform contact", async () => {
  const { rows, send, member } = fixture();
  publish(rows); member("stable-a", "disabled", "viewer", true);
  const before = [...rows];
  await assert.rejects(send("disabled", guestRoute), /عضويتك.*موقوفة/);
  assert.deepEqual([...rows], before);
  await send("disabled", { destination:"platform" });
});

test("orphan membership indexes never prevent platform contact", async () => {
  const { rows, send } = fixture();
  for (const sid of ["stable-a","stable-b","stable-c"]) rows.set("users/orphan/memberships/"+sid, {disabled:false,role:"owner"});
  await send("orphan", {destination:"platform"});
  assert.equal([...rows.keys()].filter(p => p.startsWith("platformReports/")).length, 1);
});

test("hidden and suspended stables reject guest reports including a stale published page", async () => {
  const { rows, send } = fixture();
  rows.set("stables/stable-a",{ status:"active" });
  await assert.rejects(send("guest", guestRoute), /غير متاح/);
  rows.set("stables/stable-a",{ status:"suspended" }); rows.set("publicStables/stable-a",{});
  const before = [...rows];
  await assert.rejects(send("guest", guestRoute), /غير متاح/);
  assert.deepEqual([...rows], before);
});

test("report names are bounded and stripped of direction controls", async () => {
  const { rows, send, member } = fixture();
  member("stable-a","employee","employee");
  rows.get("stables/stable-a/users/employee")!.displayName = " أ\u202e\n" + "ب".repeat(100);
  await send("employee", guestRoute);
  const stored = [...rows].find(([p]) => p.includes("/appFeedback/"))![1];
  assert.equal(stored.createdByName, "أ " + "ب".repeat(LAYER_LIMITS.personNameMax - 2));
});

test("an old client without a destination must update before sending", async () => {
  const {rows,send} = fixture();
  await assert.rejects(send("guest", {}), /حدّث التطبيق/);
  assert.equal(rows.size, 0);
});

test("public form checks its own memberships, ignoring stale entries and recognizing a former stable", async () => {
  const { rows, member, send, choices } = fixture();
  publish(rows);
  rows.set("users/former/memberships/stable-x", {disabled:false, role:"owner"});
  assert.deepEqual(await choices("former"), { members:[], pageStatus:"none" });
  member("stable-b","former","viewer");
  member("stable-a","former","owner",true);
  rows.get("stables/stable-a/users/former")!.deleted = true;
  rows.set("users/other/memberships/stable-x", {disabled:false, role:"admin"});
  const before = [...rows];
  assert.deepEqual(await choices("former","stable-a"), { members:[{id:"stable-b",role:"viewer",name:""}], pageStatus:"former" });
  assert.deepEqual([...rows], before);
  await send("former", guestRoute);
});

test("guest allowances renew at the start of a Riyadh calendar day", async t => {
  const {rows, send} = fixture();
  publish(rows);
  t.mock.timers.enable({apis:["Date"], now:new Date("2026-11-26T20:59:00Z")});
  await send("guest", guestRoute);
  await send("guest", {...guestRoute, requestId:"before-midnight"});
  await assert.rejects(send("guest", {...guestRoute, requestId:"before-midnight-over"}), /غد/);
  t.mock.timers.tick(60_000);
  await send("guest", {...guestRoute, requestId:"after-midnight"});
  assert.deepEqual([...rows].filter(([p]) => /\/guestReportUsage\/\d{4}-/.test(p)).map(([,v]) => v.count), [2,1]);
});

test("a guest's account name is cleaned and an invalid stored name uses the cleaned fallback", async () => {
  const { rows, member, send } = fixture("  اسم\nتجريبي\u202e " + "س".repeat(100));
  publish(rows);
  await send("guest", guestRoute);
  member("stable-a","viewer","viewer");
  rows.get("stables/stable-a/users/viewer")!.displayName = { invalid:true };
  await send("viewer", guestRoute);
  const names = [...rows].filter(([p]) => p.includes("/appFeedback/")).map(([,r]) => r.createdByName);
  assert.deepEqual(names, Array(2).fill(("اسم تجريبي " + "س".repeat(100)).slice(0,LAYER_LIMITS.personNameMax)));
});

test("an explicit destination still works without a stable id for a single active membership", async () => {
  const {rows,member,send} = fixture();
  member("stable-a","manager","admin");
  member("stable-a","employee","employee");
  await send("manager",{destination:"platform"});
  await send("employee",{destination:"stable"});
  assert.equal([...rows].filter(([p])=>p.startsWith("platformReports/")).length, 1);
  assert.equal([...rows].filter(([p])=>p.startsWith("stables/stable-a/appFeedback/")).length, 1);
  member("stable-b","employee","owner");
  await assert.rejects(send("employee",{destination:"stable"}), /اختر إسطبلك/);
});
