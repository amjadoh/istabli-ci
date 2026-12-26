// عزل الإسطبلات في قواعد قاعدة البيانات (المرحلة ٢). على محاكي Firestore المعزول فقط، وببيانات مصطنعة.
// إسطبلان «أ» و«ب» فيهما نفس المجموعات ونفس معرّفات الوثائق. لكل مجموعة (القائمة مولّدة من مجموعات الخادم نفسها):
// مدير «ب» لا يقرأ ولا يستعرض شيئاً من «أ»، وأعضاء «أ» الخمسة لا يقرؤون شيئاً من «ب»، ومن ليس عضواً في أي إسطبل
// لا يقرأ شيئاً، وفهرس عضويات كل حساب خاص به. وثائق «ب» تحمل عمداً معرّفات أعضاء «أ» في حقولها (المالك، الزائر،
// كاتب البلاغ...) كي لا يمنعهم إلا شرط العضوية في الإسطبل نفسه.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,updateDoc,deleteDoc,collection,query,where,limit,Timestamp,setLogLevel}=qa('firebase/firestore');
// آلاف الطلبات المرفوضة عمداً: لا نطبع تحذير المكتبة لكل رفض.
setLogLevel('silent');
const {collections}=require('../functions/lib/domain'),{storageCollection}=require('../functions/lib/records');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const env=await initializeTestEnvironment({projectId:'demo-stables',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 const counts={denied:0,allowed:0,groups:{}};
 let group='';
 const section=name=>{group=name;counts.groups[name]=0;};
 const deny=async(promise,label)=>{try{await assertFails(promise);}catch(e){throw new Error('كان يجب أن يُرفض: '+label);}counts.denied++;counts.groups[group]++;};
 const allow=async(promise,label)=>{try{await assertSucceeds(promise);}catch(e){throw new Error('كان يجب أن يُقبل: '+label+' ('+e.message+')');}counts.allowed++;counts.groups[group]++;};
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-11-10T12:00:00Z'));
  const A='stable_aaaa',B='stable_bbbb';
  const adminOf={[A]:'adminA',[B]:'adminB'};
  const member=(uid,role,extra={})=>({uid,email:uid+'@example.test',displayName:uid,role,disabled:false,membershipApproved:true,createdAt:stamp,...extra});
  const members={
   [A]:{adminA:member('adminA','admin',{primary:true}),employeeA:member('employeeA','employee'),ownerA:member('ownerA','owner',{ownerRecordId:'o1'}),
     viewerA:member('viewerA','viewer',{ownerRecordId:'o2'}),visitorA:member('visitorA','visitor'),dual:member('dual','visitor')},
   // في «ب»: مديره، وحساب «dual» موظف فيه. ولكل عضو من «أ» وثيقة في «ب» ناقصة شرطاً واحداً من شروط العضوية:
   // معطلة، غير معتمدة، بريد لا يطابق، محذوفة. (مدير «أ» بلا أي وثيقة في «ب».)
   [B]:{adminB:member('adminB','admin',{primary:true}),dual:member('dual','employee'),
     ownerA:member('ownerA','admin',{disabled:true}),viewerA:member('viewerA','admin',{membershipApproved:false}),
     visitorA:member('visitorA','admin',{email:'someone-else@example.test'}),employeeA:member('employeeA','admin',{deleted:true})},
  };
  // كل مسارات بيانات الإسطبل: مجموعات الخادم (domain.collections عبر storageCollection) وما حولها.
  const domainPaths=collections.map(storageCollection);
  const extraPaths=sid=>[`users/${adminOf[sid]}/staffAlerts`,'appFeedback','appFeedback/x1/files/0/chunks','stockAlertState','staffAlertEvents','feedbackUsage','guestReportUsage',
   'pushDevices','appUpdateState','memberInvitations','commandReceipts','notifications','feedingLogs','horses/x1/meals','income','sampleData','page','visitorServices'];
  const allPaths=sid=>[...domainPaths,...extraPaths(sid)];
  // ما لا يقرؤه أحد من التطبيق حتى مدير الإسطبل نفسه (للخادم وحده).
  const serverOnly=new Set(['appFeedback/x1/files/0/chunks','stockAlertState','staffAlertEvents','feedbackUsage','guestReportUsage','pushDevices','appUpdateState','memberInvitations','commandReceipts','sampleData','page']);
  for(const required of ['users','settings','incomes','activities','horses','bookings','visitorAccounts'])assert.ok(domainPaths.includes(required),required);
  // وثيقتان في كل مجموعة. حقولها تطابق شروط القراءة لأعضاء «أ» داخل إسطبلهم (مالك o1، الزائر visitorA، كاتب البلاغ adminA...).
  const record=(sid,id)=>({name:'سجل '+id,horseName:'خيل',ownerId:'o1',who:id==='x1'?'owner':'visitor',visitorId:'visitorA',userId:adminOf[sid],
   createdBy:'adminA',kind:'management_message',horseId:'x1',horseIds:['ownerA','viewerA'],serviceId:'x1',date:'2026-11-10',time:'17:00',status:'boarding',
   read:false,stableName:'إسطبل '+sid,createdAt:stamp,updatedAt:stamp,dueDate:stamp,amount:10,cost:10,frequency:'once',unit:'kg',pricePerUnit:1,currentStock:5,minThreshold:1});
  const docIds=(sid,p)=>p==='users'?Object.keys(members[sid]):['x1','x2'];
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore(),writes=[];
   for(const sid of [A,B]){
    writes.push(setDoc(doc(db,`stables/${sid}`),{name:'إسطبل '+sid,createdBy:adminOf[sid],createdAt:'2026-11-10T12:00:00Z'}));
    for(const [uid,data] of Object.entries(members[sid])){
     writes.push(setDoc(doc(db,`stables/${sid}/users/${uid}`),data));
     // الفهرس كما يكتبه الخادم: للعضويات الفعلية فقط.
     if(data.membershipApproved&&!data.disabled&&!data.deleted&&data.email===uid+'@example.test')
      writes.push(setDoc(doc(db,`users/${uid}/memberships/${sid}`),{stableName:'إسطبل '+sid,role:data.role,disabled:false,primary:data.primary===true}));
    }
    for(const p of allPaths(sid))if(p!=='users')for(const id of ['x1','x2'])writes.push(setDoc(doc(db,`stables/${sid}/${p}/${id}`),record(sid,id)));
    // صندوق تنبيهات باسم مدير الإسطبل الآخر داخل هذا الإسطبل: لا يقرؤه لأنه ليس عضواً هنا.
    const foreign=sid===A?'adminB':'adminA';
    writes.push(setDoc(doc(db,`stables/${sid}/users/${foreign}/staffAlerts/x1`),{...record(sid,'x1'),userId:foreign}));
   }
   // مسارات ما قبل العزل (إسطبل واحد لكل مشروع): لو بقيت فيها بيانات قديمة فلا يقرؤها أحد.
   for(const p of [...domainPaths,'appFeedback','stockAlertState','staffAlertEvents','feedbackUsage','guestReportUsage'])
    writes.push(setDoc(doc(db,`${p}/${p==='users'?'adminA':p==='settings'?'main':'x1'}`),p==='users'?members[A].adminA:record(A,'x1')));
   writes.push(setDoc(doc(db,'users/adminA/staffAlerts/x1'),record(A,'x1')));
   writes.push(setDoc(doc(db,`stables/${A}/services/visit_on`),{kind:'booking',active:true,visitorVisible:true,name:'زيارة'}));
   writes.push(setDoc(doc(db,`stables/${A}/services/visit_off`),{kind:'booking',active:false,visitorVisible:false,name:'موقوفة'}));
   writes.push(setDoc(doc(db,`stables/${A}/services/horse_svc`),{kind:'horse',active:true,visitorVisible:false,name:'تدريب',price:100}));
   writes.push(setDoc(doc(db,`stables/${A}/services/horse_reg`),{kind:'horse',active:true,inRegistration:true,visitorVisible:true,name:'مسبح',price:80}));
   await Promise.all(writes);
  });
  const token=uid=>({email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}});
  const context=uid=>env.authenticatedContext(uid,token(uid)).firestore();
  const dbs=Object.fromEntries(['adminA','employeeA','ownerA','viewerA','visitorA','adminB','dual','nobody'].map(uid=>[uid,context(uid)]));
  const anonymous=env.unauthenticatedContext().firestore();
  section('رموز الأجهزة والتذكيرات للخادم فقط');
  for (const db of [dbs.adminA,dbs.employeeA,anonymous]) {
    await deny(getDocs(collection(db,'pushDevices')), 'تعداد الأجهزة');
    await deny(setDoc(doc(db,'pushDevices/other'),{userId:'other'}),'تسجيل جهاز مباشرة');
    await deny(getDocs(collection(db,'stables/'+B+'/pushReminders')), 'قراءة تذكيرات إسطبل آخر');
    await deny(getDocs(collection(db,'stables/'+A+'/pushDeliveries')), 'قراءة سجل إرسال الأجهزة');
    await deny(getDoc(doc(db,'stables/'+B+'/operationUpdates/ledger')), 'قراءة تحديثات مالية من إسطبل آخر');
  }
  // إسطبلي: الدخول بالبريد وكلمة المرور صار مقبولاً بشرط تأكيد البريد (كان الفحص يرفض كل دخول غير Google):
  // passwordAdmin مدير «أ» بكلمة مرور وبريد مؤكَّد يقرأ إسطبله وحده؛ وبريد غير مؤكَّد (بأي طريقة) لا يقرأ حتى إسطبله؛
  // وكل طريقة دخول أخرى مرفوضة ولو كان بريدها مؤكَّداً والمعرّف معرّف مدير «أ».
  const passwordAdmin=env.authenticatedContext('adminA',{...token('adminA'),firebase:{sign_in_provider:'password'}}).firestore();
  const unverifiedAdmin=env.authenticatedContext('adminA',{...token('adminA'),email_verified:false}).firestore();
  const unverifiedPassword=env.authenticatedContext('adminA',{...token('adminA'),email_verified:false,firebase:{sign_in_provider:'password'}}).firestore();
  const noClaimPassword=(()=>{const t={...token('adminA'),firebase:{sign_in_provider:'password'}};delete t.email_verified;return env.authenticatedContext('adminA',t).firestore();})();
  const agedPassword=env.authenticatedContext('adminA',{...token('adminA'),auth_time:Math.floor(Date.now()/1000)-8*86400,firebase:{sign_in_provider:'password'}}).firestore();
  const otherProviders=['anonymous','phone','custom','apple.com','facebook.com','oidc.other',''].map(p=>['دخول بطريقة '+JSON.stringify(p),env.authenticatedContext('adminA',{...token('adminA'),firebase:{sign_in_provider:p}}).firestore()]);
  const aMembers=['adminA','employeeA','ownerA','viewerA','visitorA'];
  const read=(db,sid,p,id)=>getDoc(doc(db,`stables/${sid}/${p}/${id}`));
  const list=(db,sid,p)=>getDocs(collection(db,`stables/${sid}/${p}`));
  // استعلامات بنفس قيود شاشات التطبيق (المالك بخيله، الزائر بحجوزاته...) تُجرَّب أيضاً على الإسطبل الآخر.
  const filtered=(db,sid,p,uid)=>[
   query(collection(db,`stables/${sid}/${p}`),where('ownerId','==','o1')),
   query(collection(db,`stables/${sid}/${p}`),where('who','==','visitor'),where('visitorId','==',uid)),
   query(collection(db,`stables/${sid}/${p}`),where('createdBy','==',uid)),
   query(collection(db,`stables/${sid}/${p}`),where('kind','in',['app_update','management_message','feedback_resolved','request_update'])),
   query(collection(db,`stables/${sid}/${p}`),limit(1)),
  ];

  // ---- ٠) إسطبلي (T-091): فترات الملاك السابقين للخيل: للإدارة والموظف، ولا يقرؤها مالك خيل ولا وكيله ولا زائر في إسطبلهم نفسه ----
  section('فترات الملاك السابقين: لا يقرؤها مالك الخيل');
  await allow(read(dbs.employeeA,A,'ownerPeriods','x1'),'employeeA يقرأ فترات الملاك السابقين');
  for(const who of ['ownerA','viewerA','visitorA']){
   await deny(read(dbs[who],A,'ownerPeriods','x1'),`${who} يقرأ فترات الملاك السابقين لخيله`);
   await deny(list(dbs[who],A,'ownerPeriods'),`${who} يستعرض فترات الملاك السابقين`);
   await deny(getDocs(query(collection(dbs[who],`stables/${A}/ownerPeriods`),where('ownerId','==','o1'))),`${who} يستعلم فترات الملاك السابقين بمعرّف مالكه`);
  }

  // ---- ١) ضابط: أعضاء كل إسطبل يقرؤون إسطبلهم فعلاً (فالرفض بعده سببه العزل لا خطأ في البيانات) ----
  section('ضابط: كل عضو يقرأ إسطبله');
  for(const sid of [A,B]){
   const admin=dbs[adminOf[sid]];
   await allow(getDoc(doc(admin,`stables/${sid}`)),`${adminOf[sid]} وثيقة إسطبله`);
   for(const p of allPaths(sid)){
    const id=docIds(sid,p)[0];
    if(serverOnly.has(p)){await deny(read(admin,sid,p,id),`${adminOf[sid]} ${p} (للخادم وحده)`);await deny(list(admin,sid,p),`${adminOf[sid]} استعراض ${p} (للخادم وحده)`);}
    else{
     await allow(read(admin,sid,p,id),`${adminOf[sid]} يقرأ ${sid}/${p}/${id}`);
     // الإشعارات القديمة تُستعرض بقيد صاحبها فقط (القاعدة على حقل userId).
     await allow(p==='notifications'?getDocs(query(collection(admin,`stables/${sid}/${p}`),where('userId','==',adminOf[sid]))):list(admin,sid,p),`${adminOf[sid]} يستعرض ${sid}/${p}`);
    }
   }
  }
  for (const group of ['financialReports','financialPeriods','expenses','expensePayments','incomes','income']) {
    await deny(read(dbs.employeeA,A,group,'x1'), 'موظف يقرأ وثيقة مالية مباشرة '+group);
    await deny(list(dbs.employeeA,A,group), 'موظف يستعرض كل الماليات '+group);
  }
  await deny(updateDoc(doc(dbs.employeeA,'stables/'+A+'/users/adminA'),{primary:false}),'تعديل مالك الإسطبل مباشرة');
  await allow(list(dbs.employeeA,A,'horses'),'موظف «أ» يستعرض خيل إسطبله');
  await allow(getDocs(query(collection(dbs.ownerA,`stables/${A}/horses`),where('ownerId','==','o1'))),'مالك «أ» يستعرض خيله');
  await allow(getDocs(query(collection(dbs.viewerA,`stables/${A}/horses`),where('ownerId','==','o2'))),'عضو «أ» الجديد يستعرض خيله');
  await allow(getDocs(query(collection(dbs.visitorA,`stables/${A}/bookings`),where('who','==','visitor'),where('visitorId','==','visitorA'))),'زائر «أ» يستعرض حجوزاته');
  for(const uid of aMembers){await allow(getDoc(doc(dbs[uid],`stables/${A}`)),uid+' وثيقة إسطبله');await allow(read(dbs[uid],A,'users',uid),uid+' عضويته');}
  // إسطبلي: الإعدادات (الجوال والعنوان وواتساب غير المنشور وإعداد المحاسبة) لأعضاء الإسطبل عدا الزائر.
  for(const uid of aMembers.filter(u=>u!=='visitorA'))await allow(read(dbs[uid],A,'settings','x1'),uid+' إعدادات إسطبله');
  for(const db of [dbs.visitorA,dbs.dual]){await deny(read(db,A,'settings','x1'),'زائر «أ» يقرأ الإعدادات');await deny(list(db,A,'settings'),'زائر «أ» يستعرض الإعدادات');}
  await allow(list(dbs.dual,B,'horses'),'موظف «ب» (حساب بصفتين) يستعرض خيل «ب»');
  // إسطبلي (س5): وثائق الخدمات محجوبة عن الزائر كلها (فيها سعر مالك الخيل وتاريخ الأسعار)، ويقرأ نسخته التي يكتبها الخادم في visitorServices.
  for(const db of [dbs.dual,dbs.visitorA]){
   for(const id of ['visit_on','horse_reg'])await deny(read(db,A,'services',id),'زائر «أ» يقرأ وثيقة خدمة '+id);
   await deny(getDocs(query(collection(db,`stables/${A}/services`),where('visitorVisible','==',true))),'زائر «أ» يستعرض الخدمات بقيده السابق');
   await allow(read(db,A,'visitorServices','x1'),'زائر «أ» يقرأ نسخته من خدمة');
   await allow(list(db,A,'visitorServices'),'زائر «أ» يستعرض نسخته من الخدمات');
  }
  await deny(getDocs(query(collection(dbs.visitorA,`stables/${A}/services`),where('kind','==','booking'))),'زائر «أ» يستعلم بغير قيده');
  for(const id of ['x1','visit_off','horse_svc'])await deny(read(dbs.visitorA,A,'services',id),'زائر «أ» يقرأ خدمة '+id);
  await deny(list(dbs.visitorA,A,'services'),'زائر «أ» يستعرض كل الخدمات');
  await allow(read(dbs.ownerA,A,'services','horse_svc'),'مالك «أ» يقرأ خدمات الخيل');

  // ---- ٢) مدير «ب» لا يقرأ ولا يستعرض أي مجموعة في «أ» ----
  section('مدير «ب» أمام كل مجموعات «أ»');
  await deny(getDoc(doc(dbs.adminB,`stables/${A}`)),'مدير «ب» وثيقة الإسطبل «أ»');
  for(const p of allPaths(A)){
   for(const id of docIds(A,p))await deny(read(dbs.adminB,A,p,id),`مدير «ب» يقرأ ${A}/${p}/${id}`);
   await deny(list(dbs.adminB,A,p),`مدير «ب» يستعرض ${A}/${p}`);
   for(const q of filtered(dbs.adminB,A,p,'adminB'))await deny(getDocs(q),`مدير «ب» يستعلم ${A}/${p}`);
  }
  await deny(read(dbs.adminB,A,'users/adminB/staffAlerts','x1'),'مدير «ب» صندوق باسمه داخل «أ»');
  await deny(list(dbs.adminB,A,'users/adminB/staffAlerts'),'مدير «ب» يستعرض صندوقاً باسمه داخل «أ»');

  // ---- ٣) أعضاء «أ» الخمسة لا يقرؤون ولا يستعرضون أي مجموعة في «ب» ----
  section('أعضاء «أ» الخمسة أمام كل مجموعات «ب»');
  for(const uid of aMembers){
   await deny(getDoc(doc(dbs[uid],`stables/${B}`)),`${uid} وثيقة الإسطبل «ب»`);
   for(const p of allPaths(B)){
    for(const id of docIds(B,p))await deny(read(dbs[uid],B,p,id),`${uid} يقرأ ${B}/${p}/${id}`);
    await deny(list(dbs[uid],B,p),`${uid} يستعرض ${B}/${p}`);
    for(const q of filtered(dbs[uid],B,p,uid))await deny(getDocs(q),`${uid} يستعلم ${B}/${p}`);
   }
   await deny(read(dbs[uid],B,`users/${uid}/staffAlerts`,'x1'),`${uid} صندوق باسمه داخل «ب»`);
  }

  // إسطبلي (س5): نسخة الزائر من الخدمات في «ب»: لا يقرؤها زائر «أ» ولا غير العضو ولا من بلا دخول، ولا يكتبها أحد منهم.
  for(const [who,db] of [['زائر «أ»',dbs.visitorA],['حساب بلا إسطبل',dbs.nobody],['بلا دخول',anonymous]]){
   const copy=doc(db,`stables/${B}/visitorServices/x1`);
   await deny(getDoc(copy),`${who} يقرأ نسخة خدمة في «ب»`);
   await deny(list(db,B,'visitorServices'),`${who} يستعرض نسخ الخدمات في «ب»`);
   await deny(getDocs(query(collection(db,`stables/${B}/visitorServices`),where('visitorVisible','==',true))),`${who} يستعلم نسخ الخدمات في «ب»`);
   await deny(setDoc(doc(db,`stables/${B}/visitorServices/forged`),{visitorPrice:0}),`${who} ينشئ نسخة خدمة في «ب»`);
   await deny(updateDoc(copy,{visitorPrice:0}),`${who} يعدّل نسخة خدمة في «ب»`);
   await deny(deleteDoc(copy),`${who} يحذف نسخة خدمة في «ب»`);
  }

  // ---- ٤) من ليس عضواً في أي إسطبل، وغير المسجل، ودخول غير Google: لا يقرؤون شيئاً ----
  section('بلا عضوية أو بلا حساب بريده مؤكَّد');
  for(const [who,db] of [['حساب بلا إسطبل',dbs.nobody],['بلا دخول',anonymous]])for(const sid of [A,B]){
   await deny(getDoc(doc(db,`stables/${sid}`)),`${who} وثيقة ${sid}`);
   for(const p of allPaths(sid)){await deny(read(db,sid,p,docIds(sid,p)[0]),`${who} يقرأ ${sid}/${p}`);await deny(list(db,sid,p),`${who} يستعرض ${sid}/${p}`);}
  }
  for(const [who,db] of [['كلمة مرور ببريد غير مؤكَّد',unverifiedPassword],['كلمة مرور بلا علامة تأكيد',noClaimPassword],['كلمة مرور بجلسة أقدم من سبعة أيام',agedPassword],['بريد غير موثّق',unverifiedAdmin],...otherProviders]){
   await deny(getDoc(doc(db,`stables/${A}`)),`${who} وثيقة إسطبله`);
   for(const p of allPaths(A)){await deny(read(db,A,p,docIds(A,p)[0]),`${who} يقرأ ${A}/${p}`);await deny(list(db,A,p),`${who} يستعرض ${A}/${p}`);}
   await deny(getDocs(collection(db,'users/adminA/memberships')),`${who} يستعرض فهرس إسطبلاته`);
   await deny(getDoc(doc(db,`users/adminA/memberships/${A}`)),`${who} يقرأ فهرس إسطبلاته`);
  }
  // كلمة مرور ببريد مؤكَّد: مدير «أ» يقرأ إسطبله وفهرسه كما يقرؤهما بحساب Google، ولا يقرأ من «ب» شيئاً.
  await allow(getDoc(doc(passwordAdmin,`stables/${A}`)),'كلمة مرور مؤكَّدة: وثيقة إسطبله');
  await allow(getDocs(collection(passwordAdmin,'users/adminA/memberships')),'كلمة مرور مؤكَّدة: فهرس إسطبلاته');
  for(const p of allPaths(A)){
   let viaGoogle=true;try{await assertSucceeds(read(dbs.adminA,A,p,docIds(A,p)[0]));}catch{viaGoogle=false;}
   await (viaGoogle?allow:deny)(read(passwordAdmin,A,p,docIds(A,p)[0]),`كلمة مرور مؤكَّدة تقرأ ${A}/${p} كما يقرؤه حساب Google`);
  }
  await deny(getDoc(doc(passwordAdmin,`stables/${B}`)),'كلمة مرور مؤكَّدة: وثيقة إسطبل آخر');
  for(const p of allPaths(B)){await deny(read(passwordAdmin,B,p,docIds(B,p)[0]),`كلمة مرور مؤكَّدة تقرأ ${B}/${p}`);await deny(list(passwordAdmin,B,p),`كلمة مرور مؤكَّدة تستعرض ${B}/${p}`);}
  for(const db of [dbs.adminA,dbs.adminB,dbs.nobody,anonymous]){
   await deny(getDocs(collection(db,'stables')),'استعراض قائمة الإسطبلات');
   await deny(getDocs(query(collection(db,'stables'),where('createdBy','==','adminA'))),'البحث في الإسطبلات بمنشئها');
  }

  // ---- ٥) الصفة من عضوية كل إسطبل: حساب واحد موظف في «ب» وزائر في «أ» ----
  section('حساب واحد بصفتين في إسطبلين');
  for(const p of ['horses','owners','incomes','expenses','users','mealTypes','inventoryTransactions','expensePayments','financialPeriods','financialReports','visitorAccounts','registrationRequests','activities']){
   // إسطبلي: الصفة الممنوحة في «ب» لا تتيح قراءة المجموعات المالية مباشرة.
   const check = ['incomes','expenses','expensePayments','financialPeriods','financialReports'].includes(p) ? deny : allow;
   // إسطبلي (M2، ٥ ديسمبر): الموظف يستعرض العضويات بقيد مالكي الخيل والزوار فقط (كما يستعلمها التطبيق)، وبلا قيد يُرفض.
   if(p==='users'){
    await allow(getDocs(query(collection(dbs.dual,`stables/${B}/users`),where('role','in',['owner','visitor']))),'قراءة الموظف في «ب» users بقيد مالكي الخيل والزوار');
    await deny(list(dbs.dual,B,p),'قراءة الموظف في «ب» users بلا قيد');
   } else
   await check(list(dbs.dual,B,p),`قراءة الموظف في «ب» ${p}`);
   await deny(list(dbs.dual,A,p),`زائر «أ» (موظف في «ب») يستعرض ${A}/${p}`);
   await deny(read(dbs.dual,A,p,docIds(A,p)[0]),`زائر «أ» (موظف في «ب») يقرأ ${A}/${p}`);
  }
  await deny(list(dbs.dual,B,'appFeedback'),'موظف «ب» ليس مديراً: لا بلاغات');
  // المدير الأساسي في «أ» يقرأ كل بلاغات «أ» فقط؛ صفته لا تنتقل إلى «ب».
  // إسطبلي: صندوق الاقتراحات والبلاغات خاص بالإدارة حتى إن كان العضو هو المرسل.
  for (const uid of ['employeeA','ownerA','viewerA','visitorA','adminB','nobody'])
    await deny(getDoc(doc(dbs[uid],`stables/${A}/appFeedback/x1`)),'لا يصل بلاغ إسطبل أ إلى '+uid);
  await allow(getDocs(query(collection(dbs.adminA,`stables/${A}/appFeedback`),limit(100))),'المدير الأساسي لـ«أ» يستعرض كل بلاغات إسطبله');
  await deny(getDocs(query(collection(dbs.adminA,`stables/${B}/appFeedback`),where('createdBy','==','adminA'))),'المدير الأساسي لـ«أ» يستعلم بلاغات «ب» باسمه');

  // ---- ٦) فهرس عضويات الحساب خاص بصاحبه، والخادم وحده يكتبه ----
  section('فهرس العضويات ووثيقة الإسطبل');
  for(const uid of [...aMembers,'adminB','dual']){
   await allow(getDocs(collection(dbs[uid],`users/${uid}/memberships`)),uid+' يستعرض فهرس عضوياته');
   const own=uid==='adminB'?B:A;
   await allow(getDoc(doc(dbs[uid],`users/${uid}/memberships/${own}`)),uid+' يقرأ عضويته في الفهرس');
   for(const other of [...aMembers,'adminB','dual','nobody'].filter(x=>x!==uid)){
    await deny(getDocs(collection(dbs[other],`users/${uid}/memberships`)),`${other} يستعرض فهرس ${uid}`);
    await deny(getDoc(doc(dbs[other],`users/${uid}/memberships/${own}`)),`${other} يقرأ فهرس ${uid}`);
   }
   await deny(getDocs(collection(anonymous,`users/${uid}/memberships`)),'بلا دخول يستعرض فهرس '+uid);
   // إسطبلي: كلمة المرور المؤكَّدة تقرأ فهرس صاحبها وحده (فُحص أعلاه)؛ وغير المؤكَّدة لا تقرأ فهرس أحد.
   if(uid!=='adminA')await deny(getDocs(collection(passwordAdmin,`users/${uid}/memberships`)),'دخول بكلمة مرور يستعرض فهرس '+uid);
   await deny(getDocs(collection(unverifiedPassword,`users/${uid}/memberships`)),'كلمة مرور غير مؤكَّدة تستعرض فهرس '+uid);
   for(const sid of [A,B,'stable_cccc']){
    await deny(setDoc(doc(dbs[uid],`users/${uid}/memberships/${sid}`),{stableName:'x',role:'admin',disabled:false}),uid+' يكتب فهرسه');
    await deny(deleteDoc(doc(dbs[uid],`users/${uid}/memberships/${sid}`)),uid+' يحذف من فهرسه');
    // إسطبلي (الجولة ٣٢، D-06): «مالك الإسطبل» (primary) في الفهرس يكتبه الخادم وحده؛ العميل لا يكتبه بإنشاء ولا بتعديل.
    await deny(setDoc(doc(dbs[uid],`users/${uid}/memberships/${sid}`),{stableName:'x',role:'admin',disabled:false,primary:true}),uid+' يكتب primary في فهرسه');
    await deny(updateDoc(doc(dbs[uid],`users/${uid}/memberships/${sid}`),{primary:true}),uid+' يعدّل primary في فهرسه');
   }
  }
  assert.equal((await getDocs(collection(dbs.dual,'users/dual/memberships'))).size,2);
  for(const uid of [...aMembers,'adminB','dual','nobody'])for(const sid of [A,B,'stable_cccc']){
   await deny(setDoc(doc(dbs[uid],`stables/${sid}`),{name:'مخترق',createdBy:uid}),uid+' يكتب وثيقة إسطبل '+sid);
   await deny(updateDoc(doc(dbs[uid],`stables/${sid}`),{name:'مخترق'}),uid+' يعدّل وثيقة إسطبل '+sid);
   await deny(deleteDoc(doc(dbs[uid],`stables/${sid}`)),uid+' يحذف وثيقة إسطبل '+sid);
   // لا أحد ينشئ عضوية لنفسه في إسطبل (ولو جديد) ولا يمنح نفسه صفة.
   await deny(setDoc(doc(dbs[uid],`stables/${sid}/users/${uid}`),member(uid,'admin',{primary:true,forged:true})),uid+' ينشئ عضوية لنفسه في '+sid);
  }

  // ---- ٧) الكتابة: لا عضو يكتب بيانات الإسطبل من التطبيق، لا في إسطبله ولا في غيره ----
  // إسطبلي: كانت القواعد تسمح لعضو الإسطبل بكتابة الخيل والدخل والمصروفات وطلبات التسجيل وغيرها مباشرة،
  // وكان هذا الفحص يتأكد أن مدير «ب» يكتبها في إسطبله. في إسطبلي يصير أي حساب Google زائراً بنقرة، فصارت الكتابة
  // كلها عبر الخادم؛ المسموح من التطبيق: رقم الجولة في وثيقة العضو، وعلامة القراءة على تنبيهاته فقط.
  section('الكتابة المباشرة مرفوضة لكل صفة');
  const horse={name:'خيل',ownerId:'o1',status:'boarding',createdAt:stamp,updatedAt:stamp};
  const writesFor=(db,sid,uid)=>[
   ['إعدادات',()=>setDoc(doc(db,`stables/${sid}/settings/main`),{stableName:'اسم جديد'})],
   ['تاريخ بداية المحاسبة',()=>setDoc(doc(db,`stables/${sid}/settings/x1`),{accountingStartDate:'2020-01-01'},{merge:true})],
   // إسطبلي (الجولة ٢٧): نسخة موعد استحقاق رسوم الإيواء في وثيقة الإسطبل يكتبها الخادم وحده («جهّز إسطبلك»).
   ['موعد استحقاق رسوم الإيواء',()=>setDoc(doc(db,`stables/${sid}`),{boardingDueTiming:'start'},{merge:true})],
   ['خيل جديد',()=>setDoc(doc(db,`stables/${sid}/horses/new_horse`),horse)],
   ['تعديل خيل',()=>updateDoc(doc(db,`stables/${sid}/horses/x1`),{name:'معدّل',updatedAt:stamp})],
   ['حذف خيل',()=>deleteDoc(doc(db,`stables/${sid}/horses/x2`))],
   ['صنف علف',()=>setDoc(doc(db,`stables/${sid}/mealTypes/new_meal`),{name:'علف',unit:'kg',pricePerUnit:1,currentStock:1,minThreshold:1})],
   ['تعديل صنف علف',()=>updateDoc(doc(db,`stables/${sid}/mealTypes/x1`),{currentStock:999})],
   ['حركة مخزون',()=>setDoc(doc(db,`stables/${sid}/inventoryTransactions/new_move`),{movementKind:'manual',amount:1})],
   ['مصروف',()=>setDoc(doc(db,`stables/${sid}/expenses/new_expense`),{name:'مصروف',cost:5,frequency:'once',createdAt:stamp})],
   ['تعديل مصروف',()=>updateDoc(doc(db,`stables/${sid}/expenses/x1`),{cost:1})],
   ['حذف مصروف',()=>deleteDoc(doc(db,`stables/${sid}/expenses/x2`))],
   ['إيصال تحصيل',()=>setDoc(doc(db,`stables/${sid}/incomes/new_income`),{horseId:'x1',amount:500,dueDate:stamp,status:'collected',ownerId:'o1'})],
   ['تعديل إيصال',()=>updateDoc(doc(db,`stables/${sid}/incomes/x1`),{amount:1})],
   ['طلب تسجيل',()=>setDoc(doc(db,`stables/${sid}/registrationRequests/new_request`),{ownerId:uid==='ownerA'?'o1':uid,horseName:'خيل',status:'awaiting_owner_approval',requestType:'private',boardingFee:-99999,createdAt:stamp,updatedAt:stamp})],
   ['قبول طلب مباشرة',()=>updateDoc(doc(db,`stables/${sid}/registrationRequests/x1`),{status:'approved',updatedAt:stamp})],
   ['حذف طلب',()=>deleteDoc(doc(db,`stables/${sid}/registrationRequests/x2`))],
   ['إشعار',()=>setDoc(doc(db,`stables/${sid}/notifications/new_note`),{userId:'x',read:false})],
   ['سجل تغذية',()=>setDoc(doc(db,`stables/${sid}/feedingLogs/new_log`),{horseId:'x1'})],
   ['وجبة خيل',()=>setDoc(doc(db,`stables/${sid}/horses/x1/meals/new_meal`),{quantity:1})],
   ['اسم غير نصي',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{displayName:{boom:1}})],
   ['اسم نصي',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{displayName:'مدير الإسطبل'})],
   ['جوال',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{phoneNumber:'x'.repeat(5000)})],
   ['صورة',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{photoURL:'https://tracker.example/x.png'})],
   ['لغة الحساب يكتبها الخادم',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{language:'en'})],
   ['رقم جولة غير صحيح',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{tourVersion:'9'})],
   ['رقم جولة مع حقل آخر',()=>updateDoc(doc(db,`stables/${sid}/users/${uid}`),{tourVersion:2,role:'owner',displayName:'x'})],
  ];
  // في إسطبله: كل صفة من «أ»، ومدير «ب» في «ب».
  for(const uid of aMembers)for(const [label,run] of writesFor(dbs[uid],A,uid))await deny(run(),`${uid} في إسطبله: ${label}`);
  for(const [label,run] of writesFor(dbs.adminB,B,'adminB'))await deny(run(),'مدير «ب» في إسطبله: '+label);
  // ...ولا في الإسطبل الآخر.
  for(const [label,run] of writesFor(dbs.adminB,A,'adminB'))await deny(run(),'مدير «ب» في «أ»: '+label);
  for(const uid of ['adminA','employeeA'])for(const [label,run] of writesFor(dbs[uid],B,uid))await deny(run(),`${uid} في «ب»: ${label}`);
  // ضابط: المسموح من التطبيق فعلاً يبقى مسموحاً (رقم الجولة، وعلامة قراءة التنبيه).
  for(const uid of aMembers)await allow(updateDoc(doc(dbs[uid],`stables/${A}/users/${uid}`),{tourVersion:3}),uid+' يحفظ رقم الجولة');
  await allow(updateDoc(doc(dbs.adminB,`stables/${B}/users/adminB/staffAlerts/x1`),{read:true}),'مدير «ب» يعلّم تنبيهه مقروءاً');
  await deny(updateDoc(doc(dbs.adminB,`stables/${B}/users/adminB/staffAlerts/x1`),{read:true,kind:'x'}),'مدير «ب» يغيّر غير علامة القراءة');
  await deny(updateDoc(doc(dbs.adminB,`stables/${A}/users/adminA/staffAlerts/x1`),{read:true}),'مدير «ب» يعلّم تنبيه «أ»');
  for(const p of allPaths(A)){
   await deny(setDoc(doc(dbs.adminB,`stables/${A}/${p}/forged`),record(A,'forged')),`مدير «ب» ينشئ في ${A}/${p}`);
   await deny(deleteDoc(doc(dbs.adminB,`stables/${A}/${p}/${docIds(A,p)[0]}`)),`مدير «ب» يحذف من ${A}/${p}`);
   // ولا أي عضو من «أ» ينشئ أو يحذف في أي مسار من إسطبله.
   for(const uid of aMembers){
    await deny(setDoc(doc(dbs[uid],`stables/${A}/${p}/forged_${uid}`),record(A,'forged')),`${uid} ينشئ في ${A}/${p}`);
    if(p!=='users')await deny(deleteDoc(doc(dbs[uid],`stables/${A}/${p}/${docIds(A,p)[0]}`)),`${uid} يحذف من ${A}/${p}`);
   }
  }
  await deny(updateDoc(doc(dbs.adminB,`stables/${A}/users/adminB`),{tourVersion:1}),'مدير «ب» يعدّل عضوية باسمه في «أ»');
  await deny(updateDoc(doc(dbs.ownerA,`stables/${B}/users/ownerA`),{tourVersion:1}),'عضو معطل في «ب» يعدّل ملفه فيه');

  // ---- ٨) مسارات ما قبل العزل مغلقة تماماً (ومنها الإعدادات التي كانت مقروءة للعامة) ----
  section('المسارات القديمة خارج الإسطبلات');
  for(const db of [dbs.adminA,dbs.adminB,dbs.nobody,anonymous]){
   for(const p of [...domainPaths,'appFeedback','stockAlertState','staffAlertEvents','feedbackUsage','guestReportUsage']){
    await deny(getDoc(doc(db,`${p}/${p==='users'?'adminA':p==='settings'?'main':'x1'}`)),'قراءة المسار القديم '+p);
    await deny(getDocs(collection(db,p)),'استعراض المسار القديم '+p);
   }
   await deny(getDoc(doc(db,'users/adminA/staffAlerts/x1')),'تنبيهات المسار القديم');
   // إسطبلي: طلب حذف الحساب للخادم وحده حتى لصاحب الحساب.
   await deny(setDoc(doc(db,'users/adminA'),{deleting:true,scopes:[]}),'تزوير طلب حذف حساب');
   await deny(deleteDoc(doc(db,'users/adminA')),'إلغاء معالجة طلب الحذف');
   await deny(setDoc(doc(db,'settings/main'),{stableName:'x'}),'كتابة الإعدادات القديمة');
  }
  // لم يتغير شيء في «أ» بعد كل محاولات الكتابة المرفوضة.
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   assert.equal((await getDoc(doc(db,`stables/${A}`))).data().name,'إسطبل '+A);
   assert.equal((await getDoc(doc(db,`stables/${A}/settings/main`))).exists(),false);
   assert.equal((await getDoc(doc(db,`stables/${A}/horses/x1`))).data().name,'سجل x1');
   for(const p of allPaths(A))assert.equal((await getDocs(collection(db,`stables/${A}/${p}`))).size,p==='users'?Object.keys(members[A]).length:p==='services'?6:2,p);
   // وفي «ب» أيضاً: لم يُكتب شيء رغم أن مديره حاول في إسطبله.
   assert.equal((await getDoc(doc(db,`stables/${B}/horses/x1`))).data().name,'سجل x1');
   assert.equal((await getDoc(doc(db,`stables/${B}/registrationRequests/new_request`))).exists(),false);
   assert.equal(typeof (await getDoc(doc(db,`stables/${B}/users/adminB`))).data().displayName,'string');
  });
  for(const [name,n] of Object.entries(counts.groups))console.log(`  ${String(n).padStart(4)} فحص · ${name}`);
  console.log(`PASS stable isolation rules: ${counts.denied} denied + ${counts.allowed} allowed assertions over ${allPaths(A).length} collections in two stables`);
 }finally{await env.clearFirestore().catch(()=>{});await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
