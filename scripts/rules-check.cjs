// Run only against the isolated Firestore emulator. No real credentials or production writes.
// إسطبلي (المرحلة ٢): نفس الفحوص كما هي، وكل المسارات داخل إسطبل واحد (stables/{sid}/). عزل إسطبل عن آخر في isolation-rules-check.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,deleteDoc,Timestamp,collection,query,where,orderBy,limit,getDocs}=qa('firebase/firestore');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const projectId='demo-stables',S='stables/stable_main/';
 const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-10-18T12:00:00Z'));
  const staff={email:'staff@example.test',role:'admin',disabled:false,membershipApproved:true};
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await Promise.all([
    setDoc(doc(db,S+'users/staff'),staff),
    setDoc(doc(db,S+'users/other'),{...staff,email:'other@example.test',role:'employee'}),
    setDoc(doc(db,S+'users/owner'),{...staff,email:'owner@example.test',role:'owner'}),
    setDoc(doc(db,S+'users/disabled'),{...staff,email:'disabled@example.test',disabled:true}),
    // إسطبلي: المدير الأساسي يُعرف بحقل primary في عضويته (كان بريد حساب العرض).
    setDoc(doc(db,S+'users/founder'),{...staff,email:'founder@example.test',primary:true}),
    setDoc(doc(db,S+'users/admin2'),{...staff,email:'admin2@example.test'}),
    setDoc(doc(db,S+'users/other/staffAlerts/former-manager'),{read:false,kind:'app_feedback',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'users/other/staffAlerts/stock'),{read:false,kind:'stock_low',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'users/staff/staffAlerts/event'),{read:false,title:'test'}),
    setDoc(doc(db,S+'users/other/staffAlerts/event'),{read:false,title:'other'}),
    setDoc(doc(db,S+'users/owner/staffAlerts/update'),{read:false,title:'new app',kind:'app_update'}),
    setDoc(doc(db,S+'users/owner/staffAlerts/management'),{read:false,title:'management message',kind:'management_message'}),
    setDoc(doc(db,S+'users/owner/staffAlerts/former-staff-alert'),{read:false,title:'private finance',kind:'collection_due'}),
    // إسطبلي (D-127): حدث طلب لصاحبه، وتنبيه طلب للإدارة بقي في صندوق من تغيّرت عضويته، وقرار الصفحة العامة.
    setDoc(doc(db,S+'users/owner/staffAlerts/request'),{read:false,kind:'request_update',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'users/owner/staffAlerts/former-staff-request'),{read:false,kind:'staff_request',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'users/other/staffAlerts/request'),{read:false,kind:'staff_request',createdAt:'2026-10-17T12:00:00Z'}),
    setDoc(doc(db,S+'users/other/staffAlerts/page'),{read:false,kind:'page_rejected',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'mealTypes/feed'),{name:'feed',unit:'kg',pricePerUnit:2,currentStock:10,minThreshold:3,autoFeedingFrom:'2026-10-19'}),
    setDoc(doc(db,S+'horses/horse'),{name:'horse',ownerId:'owner',status:'private',feedingHistory:[],feeding:[],createdAt:stamp,updatedAt:stamp}),
    setDoc(doc(db,S+'incomes/locked_legacy'),{horseId:'horse',horseName:'horse',ownerId:'owner',amount:100,status:'void',dueDate:stamp,collectedAt:stamp,receiptAuditLocked:true}),
    setDoc(doc(db,S+'incomes/modern_receipt'),{horseId:'horse',horseName:'horse',ownerId:'owner',amount:100,status:'collected',dueDate:stamp,collectedAt:stamp,accountVersion:1}),
    setDoc(doc(db,S+'appFeedback/sample'),{text:'private note',syncState:'queued',createdBy:'staff',createdAt:'2026-10-18T12:00:00Z'}),
    setDoc(doc(db,S+'appFeedback/sample/files/0/chunks/0'),{base64:'c2FtcGxl'})
   ]);
  });
  const context=uid=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}}).firestore();
  const staffDB=context('staff'),ownerDB=context('owner'),otherDB=context('other'),disabledDB=context('disabled'),admin2DB=context('admin2');
  const founderDB=context('founder');
  // إسطبلي: جلسة الدخول سبعة أيام في القواعد أيضاً (auth_time)، لا في الخادم والتطبيق فقط.
  const aged=days=>env.authenticatedContext('staff',{email:'staff@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000)-days*86400,firebase:{sign_in_provider:'google.com'}}).firestore();
  await assertSucceeds(getDoc(doc(aged(6),S+'users/staff')));
  // إسطبلي: البريد وكلمة المرور مقبولان بشرط تأكيد البريد، وبنفس قاعدة الأيام السبعة؛ وكل طريقة دخول أخرى مرفوضة.
  const via=(provider,extra={})=>env.authenticatedContext('staff',{email:'staff@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:provider},...extra}).firestore();
  await assertSucceeds(getDoc(doc(via('password'),S+'users/staff')));
  await assertSucceeds(getDoc(doc(via('password'),S+'horses/horse')));
  await assertSucceeds(getDoc(doc(via('password',{auth_time:Math.floor(Date.now()/1000)-6*86400}),S+'users/staff')));
  for(const db of [via('password',{email_verified:false}),via('password',{auth_time:Math.floor(Date.now()/1000)-8*86400}),via('google.com',{email_verified:false}),via('anonymous'),via('phone'),via('custom'),via('apple.com')]){
    await assertFails(getDoc(doc(db,S+'users/staff')));
    await assertFails(getDoc(doc(db,S+'horses/horse')));
    await assertFails(getDocs(collection(db,S+'incomes')));
  }
  for(const db of [aged(8),env.authenticatedContext('staff',{email:'staff@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore()]){
    await assertFails(getDoc(doc(db,S+'users/staff')));
    await assertFails(getDoc(doc(db,S+'horses/horse')));
    await assertFails(getDocs(collection(db,S+'incomes')));
  }
  for(const db of [staffDB,otherDB,ownerDB]) for(const id of ['locked_legacy','modern_receipt']) {
    await assertFails(updateDoc(doc(db,S+'incomes/'+id),{amount:900,status:'collected'}));
    await assertFails(deleteDoc(doc(db,S+'incomes/'+id)));
  }
  await assertFails(setDoc(doc(staffDB,S+'incomes/forged_adjustment'),{horseId:'horse',amount:100,status:'collected',dueDate:stamp,reversalAt:'2026-10-20T09:00:00Z'}));
  await assertFails(setDoc(doc(staffDB,S+'expenses/forged_purchase_adjustment'),{name:'forged',cost:20,frequency:'once',horseIds:[],purchaseAdjustment:true,stockTransactionId:'purchase'}));
  await assertFails(setDoc(doc(staffDB,S+'inventoryTransactions/forged_purchase_correction'),{movementKind:'purchase_correction',amount:2,correctedTotal:200}));
  // إسطبلي: سجل النشاط (إيصالات منع التكرار) يكتبه الخادم وحده؛ لا يستطيع أي عضو تزوير نشاط أو حجز معرّف طلب.
  for(const db of [staffDB,otherDB,ownerDB]) await assertFails(setDoc(doc(db,S+'activities/forged_receipt'),{performedBy:'someone',action:'income.pay'}));
  // بلاغات الإسطبل متاحة لمالكه ونائبه.
  await assertSucceeds(getDoc(doc(staffDB,S+'appFeedback/sample')));
  await assertSucceeds(getDoc(doc(founderDB,S+'appFeedback/sample')));
  for(const db of [otherDB,ownerDB,disabledDB]) await assertFails(getDoc(doc(db,S+'appFeedback/sample')));
  // يبقى استعلام العضو الإداري عن بلاغاته هو مقبولًا أيضًا.
  await assertSucceeds(getDocs(query(collection(staffDB,S+'appFeedback'),where('createdBy','==','staff'),orderBy('createdAt','desc'),limit(100))));
  // إسطبلي: النائب يقرأ بلاغات إسطبله، والموظف لا يستطيع الاستعلام عنها.
  await assertFails(getDocs(collection(otherDB,S+'appFeedback')));
  await assertSucceeds(getDocs(query(collection(admin2DB,S+'appFeedback'),orderBy('createdAt','desc'),limit(100))));
  await assertSucceeds(getDocs(query(collection(founderDB,S+'appFeedback'),orderBy('createdAt','desc'),limit(100))));
  for(const db of [staffDB,otherDB,ownerDB,founderDB]){
    await assertFails(setDoc(doc(db,S+'appFeedback/forged'),{text:'forged'}));
    await assertFails(updateDoc(doc(db,S+'appFeedback/sample'),{issueUrl:'forged'}));
    await assertFails(getDoc(doc(db,S+'appFeedback/sample/files/0/chunks/0')));
    await assertFails(setDoc(doc(db,S+'feedbackUsage/forged'),{count:0}));
  }
  // إسطبلي: بعد انتقال المدير للتشغيل لا يقرأ تنبيه بلاغ إداري سابق.
  await assertFails(getDoc(doc(otherDB,S+'users/other/staffAlerts/former-manager')));
  const employeeInbox = collection(otherDB,S+'users/other/staffAlerts');
  const employeeRows = await assertSucceeds(getDocs(query(employeeInbox,where('kind','in',['app_update','management_message','feedback_resolved','request_update','stock_low','stock_empty','collection_due','staff_request']),orderBy('createdAt','desc'),limit(100))));
  assert.deepEqual(employeeRows.docs.map(row=>row.id),['stock','request']);
  // إسطبلي (D-127): قرار الصفحة العامة لمالك الإسطبل ونائبه وحدهما، وتنبيه طلبات الإدارة لا يقرؤه مالك الخيل ولو بقي في صندوقه.
  await assertFails(getDoc(doc(otherDB,S+'users/other/staffAlerts/page')));
  await assertFails(getDocs(query(employeeInbox,where('kind','==','page_rejected'))));
  // D-128 (P-058 وP-031): إشعار دعوة الموظف وإلغائه الرسوم لمالك الإسطبل ونائبه؛ لا يقرؤهما موظف كان نائبًا.
  for(const kind of ['employee_invite','employee_waiver','page_hidden','stable_suspended','invite_used' /* D-131 */]){
    await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),S+'users/other/staffAlerts/'+kind),{read:false,kind,createdAt:'2026-10-18T12:00:00Z'}));
    await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),S+'users/staff/staffAlerts/'+kind),{read:false,kind,createdAt:'2026-10-18T12:00:00Z'}));
    await assertFails(getDoc(doc(otherDB,S+'users/other/staffAlerts/'+kind)));
    await assertFails(getDocs(query(employeeInbox,where('kind','==',kind))));
    await assertFails(updateDoc(doc(otherDB,S+'users/other/staffAlerts/'+kind),{read:true}));
    await assertSucceeds(getDoc(doc(staffDB,S+'users/staff/staffAlerts/'+kind)));
  }
  // D-128 (P-038 وP-039): كشف الموظف من employeeLedger؛ القراءة المباشرة للمصروفات والدفعات والفترات والتقارير لم تتوسع.
  for(const name of ['expenses','expensePayments','income','incomes','financialPeriods','financialReports'])await assertFails(getDocs(collection(otherDB,S+name)));
  await assertFails(getDoc(doc(ownerDB,S+'users/owner/staffAlerts/former-staff-request')));
  await assertFails(updateDoc(doc(ownerDB,S+'users/owner/staffAlerts/former-staff-request'),{read:true}));
  await assertFails(getDocs(query(collection(ownerDB,S+'users/owner/staffAlerts'),where('kind','==','staff_request'))));
  const ownerRows=await assertSucceeds(getDocs(query(collection(ownerDB,S+'users/owner/staffAlerts'),where('kind','in',['app_update','management_message','feedback_resolved','request_update']),orderBy('createdAt','desc'),limit(100))));
  assert.deepEqual(ownerRows.docs.map(row=>row.id),['request']);
  await assertSucceeds(updateDoc(doc(ownerDB,S+'users/owner/staffAlerts/request'),{read:true}));
  await assertFails(getDoc(doc(otherDB,S+'users/owner/staffAlerts/request')));
  await assertFails(getDocs(query(employeeInbox,where('kind','==','app_feedback'))));
  await assertSucceeds(getDoc(doc(staffDB,S+'users/staff/staffAlerts/event')));
  await assertSucceeds(updateDoc(doc(staffDB,S+'users/staff/staffAlerts/event'),{read:true}));
  await assertFails(updateDoc(doc(staffDB,S+'users/staff/staffAlerts/event'),{title:'changed'}));
  await assertFails(setDoc(doc(staffDB,S+'users/staff/staffAlerts/forged'),{read:false}));
  await assertFails(getDoc(doc(otherDB,S+'users/staff/staffAlerts/event')));
  await assertFails(getDoc(doc(ownerDB,S+'users/staff/staffAlerts/event')));
  await assertFails(getDoc(doc(disabledDB,S+'users/staff/staffAlerts/event')));
  await assertSucceeds(getDoc(doc(ownerDB,S+'users/owner/staffAlerts/update')));
  await assertSucceeds(getDoc(doc(ownerDB,S+'users/owner/staffAlerts/management')));
  await assertFails(getDoc(doc(ownerDB,S+'users/owner/staffAlerts/former-staff-alert')));
  await assertSucceeds(updateDoc(doc(ownerDB,S+'users/owner/staffAlerts/update'),{read:true}));
  await assertSucceeds(updateDoc(doc(ownerDB,S+'users/owner/staffAlerts/management'),{read:true}));
  await assertFails(setDoc(doc(ownerDB,S+'users/owner/staffAlerts/forged'),{kind:'app_update'}));
  for(const collection of ['pushDevices','stockAlertState','staffAlertEvents','appUpdateState'])await assertFails(setDoc(doc(staffDB,S+collection+'/forged'),{userId:'staff'}));
  await assertFails(updateDoc(doc(staffDB,S+'mealTypes/feed'),{currentStock:99}));
  await assertFails(updateDoc(doc(staffDB,S+'mealTypes/feed'),{autoFeedingFrom:'2026-01-01'}));
  for(const field of ['feedBatches','batchCostFrom','legacyFeedPrice'])await assertFails(updateDoc(doc(staffDB,S+'mealTypes/feed'),{[field]:field==='feedBatches'?[]:1}));
  await assertFails(updateDoc(doc(staffDB,S+'mealTypes/feed'),{pricePerUnit:99}));
  // إسطبلي: أصناف العلف تُكتب عبر الخادم فقط، حتى حد التنبيه (كان مسموحاً للموظف مباشرة).
  await assertFails(updateDoc(doc(staffDB,S+'mealTypes/feed'),{minThreshold:4}));
  await assertFails(setDoc(doc(staffDB,S+'inventoryTransactions/feeding_feed_2026-10-19'),{movementKind:'manual'}));
  await assertFails(setDoc(doc(staffDB,S+'inventoryTransactions/forged'),{movementKind:'feeding',feedingDate:'2026-10-19'}));
  await assertFails(updateDoc(doc(staffDB,S+'horses/horse'),{feeding:[],feedingHistory:[{from:'2026-01-01'}]}));
  await assertFails(updateDoc(doc(staffDB,S+'horses/horse'),{status:'archived'}));
  // إسطبلي: الاسم والجوال والصورة عبر profile.save في الخادم فقط؛ من التطبيق رقم الجولة وحده (رقم صحيح بين 0 و1000).
  for(const change of [{displayName:'updated'},{displayName:{boom:1}},{phoneNumber:'x'.repeat(5000)},{photoURL:'https://tracker.example/p.png'},{tourVersion:-1},{tourVersion:1001},{tourVersion:'2'},{tourVersion:2,displayName:'x'}])
    await assertFails(updateDoc(doc(staffDB,S+'users/staff'),change));
  await assertSucceeds(updateDoc(doc(staffDB,S+'users/staff'),{tourVersion:2}));
  // إسطبلي: لا أحد يمنح نفسه صفة المدير الأساسي أو يغيّر صفته أو اعتماده من التطبيق؛ الخادم وحده يكتبها.
  for(const forged of [{primary:true},{role:'viewer'},{membershipApproved:false},{disabled:true},{email:'x@example.test'},{ownerRecordId:'another'},{deleted:true}])
    for(const [db,uid] of [[staffDB,'staff'],[otherDB,'other'],[ownerDB,'owner'],[admin2DB,'admin2']]) await assertFails(updateDoc(doc(db,S+'users/'+uid),forged));
  await assertFails(setDoc(doc(staffDB,S+'users/forged'),{...staff,primary:true}));
  await assertFails(deleteDoc(doc(staffDB,S+'users/founder')));
  console.log('PASS staff inbox isolation, revoked access, protected automatic stock and feeding history, and server-only push records');
 }finally{await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
