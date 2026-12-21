// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// Isolated Firestore emulator only. Actual callable handler, files and transactions.
// إسطبلي: البلاغ يبقى داخل التطبيق، فحُذفت من الفحص أجزاء مزامنة GitHub والبريد، وأُضيف مسار مدير غير أساسي.
// المرحلة ٢: البلاغات داخل إسطبل (stables/{sid}/)، والمدير الأساسي صاحب primary في عضويته لا بريد ثابت،
// وكل حساب يدخل ببريد عضويته (كان الفحص يكتفي بالصفة؛ صار الخادم يتحقق من العضوية كاملة).
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const {createRequire}=require('node:module');
const backend=createRequire(path.resolve(__dirname,'../functions/package.json'));
const {initializeApp,deleteApp}=backend('firebase-admin/app');
const {getFirestore}=backend('firebase-admin/firestore');
const {feedbackFunctions}=require('../functions/lib/feedback-server');
const {businessDay}=require('../functions/lib/dates');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Emulator required');
 const app=initializeApp({projectId:'demo-stables'},'feedback-qa'),db=getFirestore(app);
 const SID='stable_feedback',S='stables/'+SID+'/';
 const {appFeedback}=feedbackFunctions(db,async request=>{if(!request.auth)throw new Error('Authentication required');return {identity:{email:request.auth.uid+'@example.test',emailVerified:true,signInProvider:'google.com',linkedProviders:['google.com']}};});
 const call=(data,uid='feedback-admin')=>appFeedback.run({data:{stableId:SID,...data},auth:{uid,token:{}}});
 const base={role:'admin',membershipApproved:true,disabled:false,displayName:'مدير تجريبي'};
 const read=async id=>(await db.doc(S+'appFeedback/'+id).get()).data();
 try{
  for(const name of ['stables','users','appFeedback','feedbackUsage'])await db.recursiveDelete(db.collection(name));
  await db.doc('stables/'+SID).set({name:'إسطبل فحص البلاغات',createdBy:'feedback-admin',createdAt:new Date().toISOString()});
  await db.doc(S+'users/feedback-admin').set({...base,email:'feedback-admin@example.test',primary:true});
  await db.doc(S+'users/feedback-manager').set({...base,email:'feedback-manager@example.test',displayName:'مدير ثانٍ'});
  await db.doc(S+'users/feedback-employee').set({...base,email:'feedback-employee@example.test',role:'employee'});
  await db.doc(S+'users/feedback-owner').set({...base,email:'feedback-owner@example.test',role:'owner',ownerRecordId:'horse-owner'});
  await db.doc(S+'users/feedback-disabled').set({...base,email:'feedback-disabled@example.test',disabled:true});
  await db.doc(S+'users/feedback-viewer').set({...base,role:'viewer',ownerRecordId:'horse-owner',email:'feedback-viewer@example.test'});
  await db.doc(S+'users/feedback-visitor').set({...base,role:'visitor',email:'feedback-visitor@example.test'});
  // إسطبلي: يُقبل طلب تغيير الحالة نفسه من المالك ونائبه، ويُرفض لبقية الأعضاء قبل أي كتابة.
  const local = db.doc(S+'appFeedback/member_report');
  await local.set({destination:'stable',status:'new',syncState:'queued',createdBy:'feedback-visitor'});
  for (const role of ['employee','owner','viewer','visitor']) {
    await assert.rejects(()=>call({action:'status',id:local.id,status:'discussion'},'feedback-'+role),
      error=>error.code==='permission-denied' && /لمالك الإسطبل ونائبه/.test(error.message));
    assert.equal((await local.get()).data().status,'new');
  }
  await call({action:'status',id:local.id,status:'discussion'},'feedback-admin');
  await call({action:'status',id:local.id,status:'new'},'feedback-manager');
  assert.deepEqual((await local.get()).data().statusHistory.map(entry=>[entry.to,entry.by]),
    [['discussion','feedback-admin'],['new','feedback-manager']]);
  const bytes=Buffer.alloc(384*1024+17,65),file={name:'فحص.txt',size:bytes.length,mime:'text/plain',sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
  const create={action:'create',id:'feedback_sample',text:'اختبار محلي فقط',version:'0.1.0',files:[file]};
  for(const uid of ['feedback-employee','feedback-owner'])await assert.rejects(()=>call(create,uid),/لمالك الإسطبل ونائبه فقط/);
  await assert.rejects(()=>call(create,'feedback-disabled'),/معطل/);
  await assert.rejects(()=>appFeedback.run({data:create}));
  const first=await call(create);assert.equal(first.syncState,'draft');
  await call(create);assert.equal((await db.doc(S+'feedbackUsage/feedback-admin_'+businessDay(new Date().toISOString())).get()).data().count,1);
  await assert.rejects(()=>call({...create,text:'different payload'}));
  await assert.rejects(()=>call({action:'submit',id:create.id}));
  const upload={action:'upload',id:create.id,file:0,chunk:0,base64:bytes.subarray(0,384*1024).toString('base64')};
  // Upload the tail first: reconstruction must follow chunk numbers, not document order.
  await call({...upload,chunk:1,base64:bytes.subarray(384*1024).toString('base64')});
  await call(upload);await call(upload);
  await assert.rejects(()=>call({...upload,chunk:2}));
  await assert.rejects(()=>call({...upload,base64:Buffer.alloc(384*1024,5).toString('base64')}));
  await call({action:'submit',id:create.id});await call({action:'submit',id:create.id});
  assert.equal((await call(create)).syncState,'queued');
  // A repeated submission (ambiguous retry) changes nothing and sends no second alert.
  const submittedAt=(await read(create.id)).submittedAt;assert.ok(submittedAt);
  await call({action:'submit',id:create.id});
  assert.equal((await read(create.id)).submittedAt,submittedAt);
  await assert.rejects(()=>call(upload));
  const download=await call({action:'download',id:create.id,file:0});assert.equal(download.base64,bytes.toString('base64'));
  await assert.rejects(()=>call({action:'download',id:create.id,file:0},'feedback-employee'));
  await call({action:'status',id:create.id,status:'discussion'});
  assert.equal((await read(create.id)).status,'discussion');
  await assert.rejects(()=>call({action:'status',id:create.id,status:'bad'}));
  // إسطبلي: لا رفع لمستودع خارجي، فلا عملية «إعادة الرفع».
  await assert.rejects(()=>call({action:'retry',id:create.id}),/عملية ملاحظة غير معروفة/);
  await assert.rejects(()=>call({action:'status',id:create.id,status:'resolved'},'feedback-manager'));
  // إسطبلي (الجولة ٥): النائب يعالج بلاغات الإسطبل، فيقرأ مرفقاتها مثل المدير. الموظف يبقى ممنوعًا (أعلاه).
  assert.equal((await call({action:'download',id:create.id,file:0},'feedback-manager')).base64,bytes.toString('base64'));
  await assert.rejects(()=>call({action:'status',id:create.id,status:'resolved'}));
  await call({action:'status',id:create.id,status:'resolved',resolution:'تم إصلاح سبب البلاغ'});
  const solved=await read(create.id);assert.equal(solved.status,'resolved');assert.equal(solved.statusHistory.length,2);
  // The reporter is thanked once, without the manager's resolution note.
  const thanks=async(uid=solved.createdBy)=>(await db.collection(S+'users/'+uid+'/staffAlerts').where('kind','==','feedback_resolved').get()).docs.map(d=>d.data());
  assert.equal((await thanks()).length,1);assert.equal((await thanks())[0].title,'تم حل بلاغك');
  assert.ok(!(await thanks())[0].body.includes('تم إصلاح سبب البلاغ'));assert.ok(solved.resolvedNotifiedAt);
  // The same status request again (ambiguous retry) adds no history.
  await call({action:'status',id:create.id,status:'resolved',resolution:'تم إصلاح سبب البلاغ'});
  assert.equal((await read(create.id)).statusHistory.length,2);
  await call({action:'status',id:create.id,status:'discussion'});await call({action:'status',id:create.id,status:'discussion'});
  const reopened=await read(create.id);assert.equal(reopened.status,'discussion');assert.equal(reopened.resolution,'');assert.equal(reopened.statusHistory.length,3);
  await call({action:'status',id:create.id,status:'resolved',resolution:'مرة ثانية'});assert.equal((await thanks()).length,1);
  // The submitted report stays in the app: no repository, sync or email state.
  const kept=await read(create.id);assert.equal(kept.syncState,'queued');
  for(const field of ['emailState','syncRequestId','statusSyncState','statusRequestId','issueUrl','issueNumber'])assert.equal(kept[field],undefined,field);
  assert.equal((await db.collection(S+'users/feedback-admin/staffAlerts').where('kind','==','app_feedback').get()).size,1);assert.equal((await db.collection(S+'users/feedback-manager/staffAlerts').get()).size,1);
  // إسطبلي: تصل بلاغات الإسطبل إلى مالك الإسطبل ونائبه.
  const note={action:'create',id:'feedback_manager',title:'ملاحظة مدير ثانٍ',text:'نص البلاغ',version:'0.1.0',files:[]};
  await assert.rejects(()=>call({...note,id:'feedback_invalid',text:'',files:[]},'feedback-manager'),/اكتب ملاحظة أو أرفق/);
  assert.equal((await call(note,'feedback-manager')).syncState,'draft');
  await assert.rejects(()=>call({action:'submit',id:note.id}));
  await call({action:'submit',id:note.id},'feedback-manager');
  const alerts=(await db.collection(S+'users/feedback-admin/staffAlerts').where('kind','==','app_feedback').get()).docs.map(d=>d.data());
  assert.equal(alerts.length,2);assert.ok(alerts.some(a=>a.feedbackId===note.id&&a.page==='feedback'&&a.body.includes('مدير ثانٍ')&&a.body.includes(note.title)));
  // إسطبلي: النائب يعالج بلاغه وبلاغ مدير آخر في الإسطبل نفسه.
  await call({action:'status',id:note.id,status:'discussion'},'feedback-manager');
  await call({action:'status',id:create.id,status:'new'},'feedback-manager');
  await call({action:'status',id:note.id,status:'resolved',resolution:'تمت المعالجة'});
  assert.equal((await thanks('feedback-manager')).length,1);assert.equal((await thanks('feedback-manager'))[0].feedbackId,note.id);
  await db.doc(S+'feedbackUsage/feedback-manager_'+businessDay(new Date().toISOString())).set({count:15});
  await assert.rejects(()=>call({...note,id:'feedback_quota'},'feedback-manager'),/حد الملاحظات اليوم/);
  // لا شيء من البلاغات أو مرفقاتها أو عداداتها يُكتب خارج الإسطبل.
  for(const name of ['appFeedback','feedbackUsage','users'])assert.equal((await db.collection(name).limit(1).get()).size,0,name);
  console.log('PASS feedback callable authorization, exact file integrity, missing chunks, immutable uploads, limits, idempotent submission and in-app status alerts');
 }finally{await deleteApp(app);}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
