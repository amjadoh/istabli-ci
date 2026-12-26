import {test} from "node:test";
import assert from "node:assert/strict";
import {layerFunctions} from "../functions/src/layers";
import {publicDocument,readReception} from "../functions/src/layer-text";

test("حالة الاستقبال والسعر العام مستقلان عن أسعار الملاك وأرصدتهم",()=>{
  const fields={name:"إسطبل تجريبي",city:"مدينة",district:"",description:"إيواء",whatsapp:"",website:"",logo:false,cover:false,
    boardingPrice:900,reception:"open" as const,receptionDate:"2026-11-10",owners:["خاص"],balance:500};
  const page=publicDocument(fields,1,[],[],0);
  assert.equal(page.boardingPrice,900);assert.equal(page.reception,"open");assert.equal(page.receptionDate,"2026-11-10");
  assert.ok(!("owners" in page));assert.ok(!("balance" in page));
  assert.equal(readReception("full"),"full");assert.throws(()=>readReception("anything"));
});

test("معالج استفسار الدليل يقيّد الكتابة بالإسطبل المنشور ويمنع التكرار والإرسال للصفحة المسحوبة",async()=>{
  const sid="stable_alpha", other="stable_bravo",uid="member";
  const rows=new Map<string,Record<string,any>>([
    ["publicStables/"+sid,{name:"تجربة"}],["stables/"+sid,{}],["stables/"+other,{}],
    ["stables/"+other+"/users/"+uid,{email:"member@example.test",membershipApproved:true,role:"owner"}],
    ["stables/"+sid+"/users/manager",{role:"admin",membershipApproved:true,disabled:false}]
  ]);
  const writes:string[]=[];
  const doc=(path:string)=>({path,collection:(key:string)=>collection(path+"/"+key)});
  const collection=(base:string)=>({doc:(id:string)=>doc(base+"/"+id),where:(field:string,op:string,value:string)=>({base,field,op,value})});
  const snap=(p:string)=>({id:p.split("/").pop(),ref:doc(p),exists:rows.has(p),data:()=>rows.get(p)});
  const write=(ref:{path:string},value:Record<string,any>)=>{writes.push(ref.path);rows.set(ref.path,value)};
  const db={doc,collection,runTransaction:(fn:(tx:any)=>unknown)=>fn({
    get:(ref:any)=>ref.path?snap(ref.path):{docs:[...rows.keys()].filter(p=>p.startsWith(ref.base+"/") && p.split("/").length===ref.base.split("/").length+1 && rows.get(p)?.[ref.field]===ref.value).map(snap)},
    set:write,create:write
  })};
  const api=layerFunctions(db as any,{},async()=>({u:{uid,displayName:"عضو تجريبي"},identity:{email:"member@example.test",emailVerified:true,signInProvider:"google.com",linkedProviders:["google.com"]}} as any));
  const call=(stableId:string)=>api.reportProblem.run({auth:{uid},data:{action:"inquiry",kind:"note",destination:"stable",stableId,text:"أود الاستفسار عن الإيواء",requestId:"question_12345"}} as any);
  const a=await call(sid), count=writes.length;
  assert.deepEqual(await call(sid),a);assert.equal(writes.length,count);
  assert.equal(writes.filter(p=>p.includes("/appFeedback/")).length,1);
  assert.equal(writes.filter(p=>p.includes("/staffAlerts/")).length,1);
  assert.ok(writes.every(p=>p.startsWith("stables/"+sid+"/") || p.startsWith("platformReportUsage/")));
  await assert.rejects(()=>call(other),/غير متاح/);
  rows.set("stables/"+sid+"/users/"+uid,{disabled:true});await assert.rejects(()=>call(sid),/موقوفة/);
  assert.equal(writes.length,count);
  const png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+lmSYAAAAASUVORK5CYII=";
  rows.set("stables/"+sid+"/users/"+uid,{email:"member@example.test",role:"owner",membershipApproved:true,disabled:false});
  const photo=(image:string)=>api.reportProblem.run({auth:{uid},data:{stableId:sid,kind:"note",destination:"stable",requestId:"report_photo_01",text:"ملاحظة مع صورة",image}} as any);
  await assert.rejects(()=>photo("data:text/plain;base64,aGVsbG8="));
  await photo(png);
  const chunk=writes.find(p=>p.includes("/files/0/chunks/0"))!;
  assert.ok(chunk.startsWith("stables/"+sid+"/appFeedback/"));assert.equal(rows.get(chunk)?.base64,png.split(",")[1]);
  assert.equal(rows.get(chunk.split("/files/")[0])?.files[0].mime,"image/png");
});

test("تظهر شارة إسطبلك للعضوية الحالية وحدها ولو امتلك الحساب خيلًا في إسطبلين",async()=>{
  const {isCurrentOwnerStable}=await import("../src/layer-links");
  const memberships=[{id:"first",role:"owner"},{id:"second",role:"owner"},{id:"third",role:"visitor"}];
  assert.equal(isCurrentOwnerStable("first","first",memberships),true);
  assert.equal(isCurrentOwnerStable("second","first",memberships),false);
  assert.equal(isCurrentOwnerStable("third","third",memberships),false);
  assert.equal(isCurrentOwnerStable("first",null,memberships),false);
});
