import test from "node:test";
import assert from "node:assert/strict";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

test("the employee income refresh reads no expenses or salary payments and checks stable membership first",async t=>{
  process.env.GCLOUD_PROJECT="demo-stables";
  process.env.FIREBASE_CONFIG=JSON.stringify({projectId:"demo-stables"});
  const {ensureProfile}=await import("../functions/src/index");
  const db=getFirestore(),email="employee@example.test",uid="staff";
  const member={email,role:"employee",disabled:false,membershipApproved:true};
  t.mock.method(getAuth(),"getUser",async()=>({uid,email,emailVerified:true,providerData:[{providerId:"google.com"}]}));
  const reads:string[]=[];
  // إسطبلي: لا يحصل الموظف على أي مبلغ من الفترات المحفوظة، وتُقرأ أسماء العلف فقط.
  const projected:string[]=[];
  const collection=(path:string)=>({
    limit:()=>({path}),
    select:(...fields:string[])=>{projected.push(path+":"+fields.join(","));return {path};},
    orderBy:(field:string)=>{assert.equal(field,"basis");return {startAfter:(v:unknown)=>{assert.equal(v,null);return {select:(...fields:string[])=>{projected.push(path+":"+fields.join(","));return {path};}};}};},
  });
  t.mock.method(db,"doc",(path:string)=>({path,collection:(child:string)=>collection(path+"/"+child)}));
  t.mock.method(db,"collection",collection);
  t.mock.method(db,"runTransaction",async(fn:any)=>fn({get:async(ref:{path:string})=>{
    reads.push(ref.path);
    if(ref.path.endsWith("/users/"+uid))return {exists:ref.path.startsWith("stables/stable-a/"),data:()=>member};
    return {size:0,docs:[]};
  }}));
  const call=(stableId:string,part:string)=>ensureProfile.run({auth:{uid,token:{auth_time:Math.floor(Date.now()/1000),
    email_verified:true,firebase:{sign_in_provider:"google.com"}}},data:{stableId,view:"employeeLedger",part}} as any);
  assert.deepEqual(await call("stable-a","income"),{income:[]});
  assert.deepEqual(reads,["stables/stable-a/users/staff","stables/stable-a/incomes"]);
  reads.length=0;
  const costs=await call("stable-a","costs") as any;
  assert.match(costs.historyReview.month,/^\d{4}-\d{2}$/);
  // إسطبلي (الجولة ٣١، الإصلاح الرابع B والخامس الحكم ٣): الرد يحمل معرّفات الأشهر المقفلة والمفتوحة وحدها (closedMonths وopenMonths).
  // ولا رقم من التقارير: القراءة بحقلي closed وreopened وحدهما (projected أدناه)، والمفاتيح كما هي بلا ملخص ولا basis.
  // إسطبلي (D-134، الحكم 6): شهر مفتوح للتعديل يُعدّ محفوظًا كالمقفل في «راجع الفترات السابقة»، فأُضيف حقل reopened.
  assert.deepEqual(costs,{expenses:[],expensePayments:[],historyReview:{month:costs.historyReview.month,needed:false},closedMonths:[],openMonths:[]});
  assert.ok(!/summary|basis|revenue|total/.test(JSON.stringify(costs)),"لا رقم من التقارير في رد الموظف");
  assert.deepEqual(projected,["stables/stable-a/financialPeriods:closed,reopened","stables/stable-a/mealTypes:name"]);
  assert.deepEqual(reads,["stables/stable-a/users/staff","stables/stable-a/expenses","stables/stable-a/expensePayments","stables/stable-a/financialPeriods","stables/stable-a/mealTypes"]);
  reads.length=0;
  await assert.rejects(call("stable-b","income"));
  assert.deepEqual(reads,["stables/stable-b/users/staff"]);
});
