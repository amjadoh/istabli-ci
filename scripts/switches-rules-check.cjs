// Run only against the isolated Firestore emulator. No real credentials or production writes.
// إسطبلي (D-130، T-129): القراءة المباشرة تتبع المفاتيح: وثيقتها، وسجل العمليات، والمصروفات والتقارير، وقائمة الأعضاء للموظف، وصندوق البلاغات.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,Timestamp,collection,query,where,getDocs}=qa('firebase/firestore');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const S='stables/stable_controls/',env=await initializeTestEnvironment({projectId:'demo-stables',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 let checks=0;
 const allow=async(p,label)=>{try{await assertSucceeds(p);}catch(e){throw new Error('كان يجب أن يُقبل: '+label+' — '+e.message);}checks++;};
 const deny=async(p,label)=>{try{await assertFails(p);}catch(e){throw new Error('كان يجب أن يُرفض: '+label);}checks++;};
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-12-01T09:00:00Z'));
  const people={primary:['admin',{primary:true}],deputy:['admin',{}],employee:['employee',{}],owner:['owner',{ownerRecordId:'rec1'}],viewer:['viewer',{ownerRecordId:'rec1'}],visitor:['visitor',{}]};
  const write=(p,v)=>env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),p),v));
  for(const [uid,[role,extra]] of Object.entries(people)) await write(S+'users/'+uid,{email:uid+'@example.test',displayName:uid,role,disabled:false,membershipApproved:true,createdAt:stamp,...extra});
  // مالك إسطبل آخر: لا يقرأ مفاتيح هذا الإسطبل.
  await write('stables/stable_other/users/stranger',{email:'stranger@example.test',displayName:'stranger',role:'admin',primary:true,disabled:false,membershipApproved:true,createdAt:stamp});
  await write(S+'activities/a1',{ownerId:'rec1',action:'horse.save',createdAt:stamp});
  await write(S+'expenses/e1',{name:'راتب',cost:1,createdAt:stamp});
  await write(S+'appFeedback/f1',{status:'new'});
  const db=uid=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}}).firestore();
  const dbs=Object.fromEntries([...Object.keys(people),'stranger'].map(uid=>[uid,db(uid)]));
  const log=uid=>getDocs(['owner','viewer'].includes(uid)?query(collection(dbs[uid],S+'activities'),where('ownerId','==','rec1')):collection(dbs[uid],S+'activities'));
  const expense=uid=>getDoc(doc(dbs[uid],S+'expenses/e1'));
  const set=async(stable,general={})=>{await write(S+'switches/main',{version:1,values:stable});await write('platformPublic/switches',{version:1,values:general});};
  // ---- بلا وثائق: مثل اليوم ----
  for(const uid of ['primary','deputy','employee','owner','viewer']) await allow(log(uid),uid+' يقرأ السجل');
  for(const uid of ['primary','deputy']) await allow(expense(uid),uid+' يقرأ المصروفات');
  await deny(getDocs(collection(dbs.employee,S+'users')),'الموظف يستعرض الأعضاء');
  await deny(getDoc(doc(dbs.employee,S+'appFeedback/f1')),'الموظف يقرأ البلاغات');
  // ---- وثيقة المفاتيح ----
  await set({});
  for(const uid of ['primary','deputy','employee','owner','viewer']) await allow(getDoc(doc(dbs[uid],S+'switches/main')),uid+' يقرأ المفاتيح');
  await deny(getDoc(doc(dbs.visitor,S+'switches/main')),'الزائر يقرأ مفاتيح الإسطبل');
  await deny(getDoc(doc(dbs.stranger,S+'switches/main')),'مالك إسطبل آخر يقرأ المفاتيح');
  await deny(getDocs(collection(dbs.primary,'platformSwitchLog')),'سجل المنصة للخادم وحده');
  await allow(getDoc(doc(dbs.visitor,'platformPublic/switches')),'الزائر يقرأ العام');
  await deny(setDoc(doc(dbs.primary,S+'switches/main'),{values:{}}),'كتابة المفاتيح مباشرة');
  await deny(setDoc(doc(dbs.primary,'platformPublic/switches'),{values:{}}),'كتابة العام مباشرة');
  await deny(getDocs(collection(dbs.primary,S+'switchLog')),'قراءة السجل مباشرة');
  // ---- إيقاف وفتح ----
  await set({employee:{activityLog:false},deputy:{financeReports:false,messages:false},owner:{activityLog:false}});
  await deny(getDoc(doc(dbs.deputy,S+'appFeedback/f1')),'البلاغات متوقفة عن النائب');await allow(getDoc(doc(dbs.primary,S+'appFeedback/f1')),'المالك يقرأ البلاغات');
  await deny(log('employee'),'السجل متوقف عن الموظف');await deny(log('owner'),'السجل متوقف عن مالك الخيل');await deny(log('viewer'),'والوكيل يتبعه');
  await allow(log('deputy'),'النائب يقرأ السجل');await deny(expense('deputy'),'الرواتب متوقفة عن النائب');await allow(expense('primary'),'المالك يقرأ المصروفات');
  await set({employee:{membersManage:true,messages:true,publicPage:true}});
  await allow(getDoc(doc(dbs.employee,S+'files/cover')),'فُتحت الصفحة العامة للموظف فيقرأ غلافها');
  await allow(getDocs(collection(dbs.employee,S+'users')),'فُتحت الأعضاء للموظف');await allow(getDoc(doc(dbs.employee,S+'appFeedback/f1')),'وفُتحت له البلاغات');
  // ---- العام يوقف من تحته ----
  await set({deputy:{activityLog:true}},{primary:{activityLog:false,financeReports:false}});
  for(const uid of ['primary','deputy','employee','owner','viewer']) await deny(log(uid),'السجل متوقف من المنصة: '+uid);
  await deny(expense('primary'),'الرواتب متوقفة من المنصة');
  console.log(`PASS member controls rules (${checks} checks)`);
 }finally{await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exit(1);});
