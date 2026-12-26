// Run only against the isolated Firestore emulator. No real credentials or production writes.
// إسطبلي (مراجعة الأمان التمهيدية ٥ ديسمبر، T1-T4): العزل بين ملاك الإسطبل الواحد في القواعد.
// مالكان (o1 و o2) ووكيل مربوط بسجل o2 في الإسطبل نفسه: لا أحد منهم يقرأ خيل الآخر ولا دفعاته ولا سجل نشاطه
// ولا طلباته ولا وجبات خيله ولا سجل تغذيتها: لا وثيقة مباشرة، ولا استعلام مفلتر بسجل الآخر، ولا استعراض بلا قيد،
// ولا collectionGroup. وضابط: كلٌّ يقرأ ما له فعلًا، فالرفض سببه العزل لا خطأ في البيانات.
// M1: أصناف العلف (التكلفة والرصيد وقيم الدفعات) للموظف ومالك الإسطبل وحدهما.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,Timestamp,collection,collectionGroup,query,where,getDocs}=qa('firebase/firestore');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const projectId='demo-stables',S='stables/stable_owners/';
 const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 let checks=0;
 const allow=async(p,label)=>{try{await assertSucceeds(p);}catch(e){throw new Error('كان يجب أن يُقبل: '+label+' — '+e.message);}checks++;};
 const deny=async(p,label)=>{try{await assertFails(p);}catch(e){throw new Error('تسرب بين الملاك: '+label);}checks++;};
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-12-01T09:00:00Z'));
  const member=(email,role,extra={})=>({email,displayName:email,role,disabled:false,membershipApproved:true,createdAt:stamp,...extra});
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   const perOwner=rec=>[
    setDoc(doc(db,S+`horses/h_${rec}`),{name:'خيل '+rec,ownerId:rec,status:'boarding',feeding:[],feedingHistory:[],createdAt:stamp,updatedAt:stamp}),
    setDoc(doc(db,S+`horses/h_${rec}/meals/m1`),{mealTypeId:'feed',quantity:2}),
    setDoc(doc(db,S+`feedingLogs/f_${rec}`),{horseId:`h_${rec}`,mealTypeId:'feed',quantity:2,date:'2026-12-01'}),
    setDoc(doc(db,S+`incomes/i_${rec}`),{horseId:`h_${rec}`,ownerId:rec,amount:900,status:'collected',dueDate:stamp,collectedAt:stamp}),
    setDoc(doc(db,S+`income/j_${rec}`),{horseId:`h_${rec}`,ownerId:rec,amount:900,status:'collected'}),
    setDoc(doc(db,S+`activities/a_${rec}`),{ownerId:rec,action:'income.pay',performedBy:'admin'}),
    setDoc(doc(db,S+`registrationRequests/r_${rec}`),{ownerId:rec,horseName:'طلب '+rec,status:'awaiting_owner_approval'}),
   ];
   await Promise.all([
    setDoc(doc(db,S+'users/admin'),member('admin@example.test','admin',{primary:true})),
    setDoc(doc(db,S+'users/employee'),member('employee@example.test','employee')),
    setDoc(doc(db,S+'users/o1'),member('o1@example.test','owner',{ownerRecordId:'rec1'})),
    setDoc(doc(db,S+'users/o2'),member('o2@example.test','owner',{ownerRecordId:'rec2'})),
    setDoc(doc(db,S+'users/agent'),member('agent@example.test','viewer',{ownerRecordId:'rec2'})),
    setDoc(doc(db,S+'users/visitor'),member('visitor@example.test','visitor')),
    setDoc(doc(db,S+'users/linkedVisitor'),member('linkedVisitor@example.test','visitor',{ownerRecordId:'rec1'})),
    setDoc(doc(db,S+'registrationRequests/r_linkedVisitor'),{ownerId:'linkedVisitor',horseName:'طلب الزائر',status:'pending'}),
    setDoc(doc(db,S+'owners/rec1'),{displayName:'المالك الأول',phoneNumber:'0500000001'}),
    setDoc(doc(db,S+'owners/rec2'),{displayName:'المالك الثاني',phoneNumber:'0500000002'}),
    setDoc(doc(db,S+'mealTypes/feed'),{name:'شعير',unit:'kg',pricePerUnit:2,currentStock:10,minThreshold:3,feedBatches:[{valueCents:5000}]}),
    setDoc(doc(db,S+'users/deputy'),member('deputy@example.test','admin',{primary:false})),
    // فاتورة شراء علف وحركة صرف بقيمتها؛ horseIds يحمل معرّفي المالك والوكيل عمدًا (كان شرط القراءة القديم للمالك).
    setDoc(doc(db,S+'expenses/feed_purchase'),{name:'شراء شعير',cost:500,quantity:250,unitPrice:2,frequency:'once',horseIds:['o1','o2','agent'],stockTransactionId:'tx1'}),
    setDoc(doc(db,S+'inventoryTransactions/tx1'),{mealTypeId:'feed',type:'add',quantity:250,unitPrice:2,batchCostCents:50000}),
    ...perOwner('rec1'),...perOwner('rec2'),
   ]);
  });
  const context=uid=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}}).firestore();
  const dbs=Object.fromEntries(['admin','employee','o1','o2','agent','visitor','linkedVisitor'].map(uid=>[uid,context(uid)]));
  // [المجموعة، معرّف وثيقة كل سجل مالك]
  const owned=[['horses',r=>`h_${r}`],['incomes',r=>`i_${r}`],['income',r=>`j_${r}`],['activities',r=>`a_${r}`],['registrationRequests',r=>`r_${r}`]];

  // ---- ضابط: كل مالك ووكيله يقرؤون ما لهم ----
  for(const [uid,rec] of [['o1','rec1'],['o2','rec2'],['agent','rec2']]){
   const db=dbs[uid];
   for(const [p,id] of owned){
    await allow(getDoc(doc(db,S+p+'/'+id(rec))),`${uid} يقرأ ${p}/${id(rec)}`);
    await allow(getDocs(query(collection(db,S+p),where('ownerId','==',rec))),`${uid} يستعلم ${p} بسجله`);
   }
   // T-153: المجموعتان القديمتان فيهما أيام المالك السابق، فهما للإدارة والموظف وحدهم، ولو كان الخيل له.
   await deny(getDoc(doc(db,S+`horses/h_${rec}/meals/m1`)),`${uid} يقرأ وجبات خيله القديمة`);
   await deny(getDocs(collection(db,S+`horses/h_${rec}/meals`)),`${uid} يستعرض وجبات خيله القديمة`);
   await deny(getDoc(doc(db,S+`feedingLogs/f_${rec}`)),`${uid} يقرأ سجل تغذية خيله القديم`);
   await deny(getDocs(query(collection(db,S+'feedingLogs'),where('horseId','==',`h_${rec}`))),`${uid} يستعلم سجل تغذية خيله القديم`);
  }
  for(const uid of ['admin','employee']){
   await allow(getDoc(doc(dbs[uid],S+'horses/h_rec1/meals/m1')),`${uid} يقرأ الوجبات القديمة`);
   await allow(getDocs(collection(dbs[uid],S+'feedingLogs')),`${uid} يستعرض سجل التغذية القديم`);
  }
  // T-153: زائر بقي على عضويته سجل مالك: لا يقرأ من بياناته شيئًا، ويقرأ طلبه بحسابه.
  const linked=dbs.linkedVisitor;
  for(const [p,id] of owned){
   await deny(getDoc(doc(linked,S+p+'/'+id('rec1'))),`الزائر المربوط يقرأ ${p}/${id('rec1')}`);
   await deny(getDocs(query(collection(linked,S+p),where('ownerId','==','rec1'))),`الزائر المربوط يستعلم ${p} بسجل المالك`);
  }
  await allow(getDoc(doc(linked,S+'registrationRequests/r_linkedVisitor')),'الزائر المربوط يقرأ طلبه');
  await allow(getDocs(query(collection(linked,S+'registrationRequests'),where('ownerId','==','linkedVisitor'))),'الزائر المربوط يستعلم طلباته بحسابه');
  await deny(getDocs(collection(linked,S+'registrationRequests')),'الزائر المربوط يستعرض الطلبات بلا قيد');

  // ---- العزل: مالك (أو وكيل) أمام سجل مالك آخر في الإسطبل نفسه ----
  for(const [uid,other] of [['o1','rec2'],['o2','rec1'],['agent','rec1']]){
   const db=dbs[uid];
   for(const [p,id] of owned){
    await deny(getDoc(doc(db,S+p+'/'+id(other))),`${uid} يقرأ ${p}/${id(other)}`);
    await deny(getDocs(query(collection(db,S+p),where('ownerId','==',other))),`${uid} يستعلم ${p} بسجل ${other}`);
    await deny(getDocs(collection(db,S+p)),`${uid} يستعرض ${p} بلا قيد`);
    await deny(getDocs(query(collectionGroup(db,p),where('ownerId','==',other))),`${uid} collectionGroup ${p}`);
   }
   await deny(getDoc(doc(db,S+`horses/h_${other}/meals/m1`)),`${uid} يقرأ وجبات خيل ${other}`);
   await deny(getDocs(collection(db,S+`horses/h_${other}/meals`)),`${uid} يستعرض وجبات خيل ${other}`);
   await deny(getDocs(collectionGroup(db,'meals')),`${uid} collectionGroup meals`);
   await deny(getDoc(doc(db,S+`feedingLogs/f_${other}`)),`${uid} يقرأ سجل تغذية ${other}`);
   await deny(getDocs(collection(db,S+'feedingLogs')),`${uid} يستعرض سجل التغذية`);
   // T2: سجل الملاك وعضويات الآخرين وحركات المخزون والمصروفات ليست للمالك ولا لوكيله.
   await deny(getDoc(doc(db,S+'owners/'+other)),`${uid} يقرأ سجل المالك ${other}`);
   await deny(getDocs(collection(db,S+'owners')),`${uid} يستعرض سجل الملاك`);
   await deny(getDocs(collection(db,S+'users')),`${uid} يستعرض العضويات`);
   await deny(getDoc(doc(db,S+(uid==='o1'?'users/o2':'users/o1'))),`${uid} يقرأ عضوية مالك آخر`);
   await deny(getDocs(collection(db,S+'inventoryTransactions')),`${uid} يستعرض حركات المخزون`);
   await deny(getDocs(collection(db,S+'expenses')),`${uid} يستعرض المصروفات`);
   await deny(getDocs(collectionGroup(db,'users')),`${uid} collectionGroup users`);
  }
  // الزائر لا يرى شيئًا من سجلات الملاك.
  for(const [p,id] of owned) for(const rec of ['rec1','rec2']) await deny(getDoc(doc(dbs.visitor,S+p+'/'+id(rec))),`الزائر يقرأ ${p}/${id(rec)}`);

  // ---- M1: أصناف العلف (التكلفة والرصيد وقيم الدفعات) للموظف ومالك الإسطبل وحدهما ----
  for(const uid of ['admin','employee']){
   await allow(getDoc(doc(dbs[uid],S+'mealTypes/feed')),`${uid} يقرأ صنف العلف`);
   await allow(getDocs(collection(dbs[uid],S+'mealTypes')),`${uid} يستعرض أصناف العلف`);
  }
  for(const uid of ['o1','o2','agent','visitor']){
   await deny(getDoc(doc(dbs[uid],S+'mealTypes/feed')),`${uid} يقرأ تكلفة صنف العلف`);
   await deny(getDocs(collection(dbs[uid],S+'mealTypes')),`${uid} يستعرض أصناف العلف`);
  }
  // ---- أمر ٥ ديسمبر: تكلفة التغذية والمستلزمات (فواتير الشراء وحركات المخزون وأصنافه) لا يراها مالك الخيل ولا وكيله ----
  const deputy=context('deputy');
  for(const [db,who] of [[dbs.admin,'admin'],[deputy,'deputy']]){
   await allow(getDoc(doc(db,S+'expenses/feed_purchase')),`${who} يقرأ فاتورة شراء العلف`);
   await allow(getDoc(doc(db,S+'mealTypes/feed')),`${who} يقرأ تكلفة صنف العلف`);
   await allow(getDoc(doc(db,S+'inventoryTransactions/tx1')),`${who} يقرأ قيمة حركة المخزون`);
  }
  await allow(getDocs(collection(dbs.employee,S+'inventoryTransactions')),'الموظف يستعرض حركات المخزون بقيمها');
  for(const uid of ['o1','o2','agent']){
   await deny(getDoc(doc(dbs[uid],S+'expenses/feed_purchase')),`${uid} يقرأ فاتورة شراء العلف`);
   await deny(getDocs(query(collection(dbs[uid],S+'expenses'),where('horseIds','array-contains',uid))),`${uid} يستعلم المصروفات بمعرّفه`);
   await deny(getDocs(collectionGroup(dbs[uid],'expenses')),`${uid} collectionGroup expenses`);
   await deny(getDoc(doc(dbs[uid],S+'inventoryTransactions/tx1')),`${uid} يقرأ قيمة حركة المخزون`);
   await deny(getDocs(collectionGroup(dbs[uid],'inventoryTransactions')),`${uid} collectionGroup inventoryTransactions`);
  }
  console.log(`PASS owner-to-owner isolation inside one stable (${checks} checks): horses, receipts, activities, requests, meals, feeding logs, collectionGroup; feed items, purchases and stock values staff-only`);
 }finally{await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
