// Run only against the isolated Firestore emulator. No real credentials or production writes.
// إسطبلي (M2، أمر أمجد ٥ ديسمبر): الموظف لا يقرأ من عضويات الإسطبل (البريد والجوال) إلا مالكي الخيل والزوار،
// وهم من تحتاجهم شاشاته (خيارات مالك الخيل، بريد صاحب طلب الإيواء، جوال صاحب الحجز). عضويات مالك الإسطبل ونائبه
// والموظفين الآخرين ووكلاء الملاك لا تصله: لا وثيقة مباشرة، ولا استعراض بلا قيد، ولا استعلام بغير مالكي الخيل والزوار،
// ولا collectionGroup. مالك الإسطبل ونائبه يقرآن الكل كما كانا، وكل عضو يقرأ وثيقته.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,Timestamp,collection,collectionGroup,query,where,getDocs}=qa('firebase/firestore');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const projectId='demo-stables',S='stables/stable_members/';
 const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 let checks=0;
 const allow=async(p,label)=>{try{await assertSucceeds(p);}catch(e){throw new Error('كان يجب أن يُقبل: '+label+' — '+e.message);}checks++;};
 const deny=async(p,label)=>{try{await assertFails(p);}catch(e){throw new Error('تسرب بيانات عضو: '+label);}checks++;};
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-12-01T09:00:00Z'));
  const member=(uid,role,extra={})=>({email:uid+'@example.test',phoneNumber:'0500000000',displayName:uid,role,disabled:false,membershipApproved:true,createdAt:stamp,...extra});
  const people={admin:['admin',{primary:true}],deputy:['admin',{primary:false}],employee:['employee'],employee2:['employee'],
   owner:['owner',{ownerRecordId:'rec1'}],agent:['viewer',{ownerRecordId:'rec1'}],visitor:['visitor']};
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await Promise.all(Object.entries(people).map(([uid,[role,extra]])=>setDoc(doc(db,S+'users/'+uid),member(uid,role,extra))));
  });
  const context=uid=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}}).firestore();
  const dbs=Object.fromEntries(Object.keys(people).map(uid=>[uid,context(uid)]));
  const users=db=>collection(db,S+'users');

  // ---- مالك الإسطبل ونائبه: كل العضويات كما كانا ----
  for(const uid of ['admin','deputy']){
   for(const other of Object.keys(people)) await allow(getDoc(doc(dbs[uid],S+'users/'+other)),`${uid} يقرأ عضوية ${other}`);
   await allow(getDocs(users(dbs[uid])),`${uid} يستعرض العضويات`);
  }
  // ---- كل عضو يقرأ وثيقته ----
  for(const uid of Object.keys(people)) await allow(getDoc(doc(dbs[uid],S+'users/'+uid)),`${uid} يقرأ وثيقته`);

  // ---- الموظف: مالكو الخيل والزوار فقط ----
  const e=dbs.employee;
  for(const other of ['owner','visitor']) await allow(getDoc(doc(e,S+'users/'+other)),`الموظف يقرأ عضوية ${other}`);
  await allow(getDocs(query(users(e),where('role','in',['owner','visitor']))),'الموظف يستعلم مالكي الخيل والزوار');
  await allow(getDocs(query(users(e),where('role','==','visitor'))),'الموظف يستعلم الزوار');
  for(const other of ['admin','deputy','employee2','agent'])
   await deny(getDoc(doc(e,S+'users/'+other)),`الموظف يقرأ عضوية ${other}`);
  await deny(getDocs(users(e)),'الموظف يستعرض العضويات بلا قيد');
  for(const role of ['admin','employee','viewer'])
   await deny(getDocs(query(users(e),where('role','==',role))),`الموظف يستعلم عضويات ${role}`);
  await deny(getDocs(query(users(e),where('role','in',['owner','visitor','admin']))),'الموظف يستعلم بقائمة فيها مالك الإسطبل');
  await deny(getDocs(query(users(e),where('email','==','deputy@example.test'))),'الموظف يبحث بالبريد');
  await deny(getDocs(collectionGroup(e,'users')),'الموظف collectionGroup users');
  await deny(getDocs(query(collectionGroup(e,'users'),where('role','in',['owner','visitor']))),'الموظف collectionGroup users بقيد');

  // ---- بقية الأعضاء كما كانوا: لا استعراض ولا عضوية غيرهم ----
  for(const uid of ['owner','agent','visitor']){
   await deny(getDocs(users(dbs[uid])),`${uid} يستعرض العضويات`);
   await deny(getDoc(doc(dbs[uid],S+'users/employee')),`${uid} يقرأ عضوية الموظف`);
  }
  console.log(`PASS member privacy (${checks} checks): employee reads only horse owners and visitors; admin and deputy read all; each member reads own`);
 }finally{await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
