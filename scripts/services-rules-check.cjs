// Services and bookings rules, only against the isolated Firestore emulator. No production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const qa=createRequire(path.resolve(process.env.QA_BACKEND_MODULES,'_qa.cjs'));
const {initializeTestEnvironment,assertSucceeds,assertFails}=qa('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,updateDoc,collection,query,where,Timestamp}=qa('firebase/firestore');
async function main(){
 assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Firestore emulator is required');
 const env=await initializeTestEnvironment({projectId:'demo-stables',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
  await env.clearFirestore();
  const stamp=Timestamp.fromDate(new Date('2026-11-09T12:00:00Z'));
  // إسطبلي (المرحلة ٢): نفس الفحوص كما هي، وكل المسارات داخل إسطبل واحد (stables/{sid}/).
  const S='stables/stable_main/';
  const member=(email,role,extra={})=>({email,role,disabled:false,membershipApproved:true,...extra});
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await Promise.all([
    setDoc(doc(db,S+'users/staff'),member('staff@example.test','admin')),
    setDoc(doc(db,S+'users/owner'),member('owner@example.test','owner',{ownerRecordId:'o1'})),
    setDoc(doc(db,S+'users/owner2'),member('owner2@example.test','owner',{ownerRecordId:'o2'})),
    setDoc(doc(db,S+'users/visitor'),member('visitor@example.test','visitor')),
    setDoc(doc(db,S+'users/visitor2'),member('visitor2@example.test','visitor')),
    // إسطبلي (س5): وثيقة الخدمة فيها سعر مالك الخيل وتاريخ الأسعار؛ والزائر يقرأ نسخته في visitorServices وحدها.
    setDoc(doc(db,S+'services/ride'),{kind:'booking',name:'ride',visitorPrice:150,ownerPrice:100,priceHistory:[{price:90}],active:true,visitorVisible:true}),
    setDoc(doc(db,S+'visitorServices/ride'),{kind:'booking',name:'ride',visitorPrice:150,active:true,visitorVisible:true}),
    setDoc(doc(db,S+'bookingSlots/ride_2026-11-10'),{serviceId:'ride',date:'2026-11-10',counts:{'17:00':2}}),
    setDoc(doc(db,S+'bookings/b_owner'),{who:'owner',ownerId:'o1',horseId:'h1',serviceId:'ride',date:'2026-11-10',time:'17:00'}),
    setDoc(doc(db,S+'bookings/b_visitor'),{who:'visitor',visitorId:'visitor',serviceId:'ride',date:'2026-11-10',time:'17:00'}),
    setDoc(doc(db,S+'visitorAccounts/visitor'),{visitorId:'visitor',displayName:'v',charges:[],payments:[]}),
    setDoc(doc(db,S+'horses/h1'),{name:'h',ownerId:'o1',status:'boarding',createdAt:stamp,updatedAt:stamp,services:[],serviceCharges:[]}),
    // إسطبلي: زائر قُبل طلب إيوائه فصار مالكاً (هويته كمالك = حسابه)، وله زيارة حجزها كزائر وحساب زائر وحجز بخيله.
    setDoc(doc(db,S+'users/promoted'),member('promoted@example.test','owner')),
    setDoc(doc(db,S+'bookings/b_promoted_visit'),{who:'visitor',visitorId:'promoted',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'bookings/b_promoted_horse'),{who:'owner',ownerId:'promoted',horseId:'h9',serviceId:'ride',date:'2026-11-11',time:'18:00'}),
    setDoc(doc(db,S+'visitorAccounts/promoted'),{visitorId:'promoted',displayName:'p',charges:[],payments:[]}),
    // مالك مربوط بسجل مالك (o3) وكان زائراً، ومشاهد كان زائراً، وعضو موقوف كان زائراً، وزائر هاتفي بلا حساب.
    setDoc(doc(db,S+'users/linked'),member('linked@example.test','owner',{ownerRecordId:'o3'})),
    setDoc(doc(db,S+'bookings/b_linked_visit'),{who:'visitor',visitorId:'linked',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'bookings/b_record_named'),{who:'visitor',visitorId:'o3',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'users/watcher'),member('watcher@example.test','viewer',{ownerRecordId:'o1'})),
    setDoc(doc(db,S+'bookings/b_watcher_visit'),{who:'visitor',visitorId:'watcher',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'users/stopped'),{...member('stopped@example.test','owner'),disabled:true}),
    setDoc(doc(db,S+'bookings/b_stopped_visit'),{who:'visitor',visitorId:'stopped',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'visitorAccounts/stopped'),{visitorId:'stopped',displayName:'s',charges:[],payments:[]}),
    setDoc(doc(db,S+'bookings/b_phone'),{who:'visitor',visitorId:'guest_966551234567',serviceId:'ride',date:'2026-11-10',time:'18:00'}),
    setDoc(doc(db,S+'visitorAccounts/guest_966551234567'),{visitorId:'guest_966551234567',displayName:'g',phone:'966551234567',charges:[],payments:[]}),
   ]);
  });
  const context=uid=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}}).firestore();
  const staff=context('staff'),owner=context('owner'),owner2=context('owner2'),visitor=context('visitor'),visitor2=context('visitor2');
  // Catalogue and slot counts are readable by members only and written only by the server.
  for(const db of [staff,owner,visitor]){
    await (db===visitor?assertFails:assertSucceeds)(getDoc(doc(db,S+'services/ride')));
    await (db===visitor?assertFails:assertSucceeds)(getDocs(collection(db,S+'services')));
    await assertSucceeds(getDocs(collection(db,S+'visitorServices')));
    await assertFails(setDoc(doc(db,S+'visitorServices/ride'),{visitorPrice:0}));
    await assertSucceeds(getDocs(query(collection(db,S+'bookingSlots'),where('date','>=','2026-11-09'))));
    await assertFails(setDoc(doc(db,S+'services/forged'),{kind:'booking',visitorPrice:0}));
    await assertFails(setDoc(doc(db,S+'bookingSlots/ride_2026-11-10'),{counts:{'17:00':0}}));
    await assertFails(setDoc(doc(db,S+'bookings/forged'),{who:'visitor',visitorId:'visitor'}));
    await assertFails(updateDoc(doc(db,S+'visitorAccounts/visitor'),{payments:[{amount:999}]}));
  }
  await assertFails(getDocs(query(collection(visitor,S+'services'),where('visitorVisible','==',true))));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),S+'services/ride')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),S+'visitorServices/ride')));
  // Each booker reads only their own bookings and account.
  await assertSucceeds(getDocs(query(collection(owner,S+'bookings'),where('who','==','owner'),where('ownerId','==','o1'))));
  await assertFails(getDocs(query(collection(owner2,S+'bookings'),where('who','==','owner'),where('ownerId','==','o1'))));
  await assertFails(getDoc(doc(owner,S+'bookings/b_visitor')));
  await assertSucceeds(getDocs(query(collection(visitor,S+'bookings'),where('who','==','visitor'),where('visitorId','==','visitor'))));
  await assertFails(getDocs(query(collection(visitor2,S+'bookings'),where('who','==','visitor'),where('visitorId','==','visitor'))));
  await assertFails(getDoc(doc(visitor,S+'bookings/b_owner')));
  await assertSucceeds(getDocs(query(collection(visitor,S+'visitorAccounts'),where('visitorId','==','visitor'))));
  await assertFails(getDoc(doc(visitor2,S+'visitorAccounts/visitor')));
  await assertFails(getDoc(doc(owner,S+'visitorAccounts/visitor')));
  await assertSucceeds(getDocs(collection(staff,S+'bookings')));
  await assertSucceeds(getDocs(collection(staff,S+'visitorAccounts')));
  // Visitors never read horses; staff cannot edit horse service charges from the client.
  await assertFails(getDoc(doc(visitor,S+'horses/h1')));
  await assertFails(updateDoc(doc(staff,S+'horses/h1'),{serviceCharges:[{amount:1}]}));
  await assertFails(updateDoc(doc(staff,S+'horses/h1'),{services:[{serviceId:'x'}]}));
  // إسطبلي: الزائر الذي صار مالكاً يقرأ زياراته هو وحساب الزائر الخاص به وحجوزات خيله، ولا يقرأ زيارة غيره أبداً.
  const promoted=context('promoted'),linked=context('linked'),watcher=context('watcher'),stopped=context('stopped');
  let own=0;
  const visitsOf=(db,uid)=>getDocs(query(collection(db,S+'bookings'),where('who','==','visitor'),where('visitorId','==',uid)));
  const accountsOf=(db,uid)=>getDocs(query(collection(db,S+'visitorAccounts'),where('visitorId','==',uid)));
  const yes=async run=>{await assertSucceeds(run);own++;},no=async run=>{await assertFails(run);own++;};
  assert.deepEqual((await assertSucceeds(visitsOf(promoted,'promoted'))).docs.map(d=>d.id),['b_promoted_visit']);own++;
  await yes(getDoc(doc(promoted,S+'bookings/b_promoted_visit')));
  await yes(getDocs(query(collection(promoted,S+'bookings'),where('who','==','owner'),where('ownerId','==','promoted'))));
  assert.deepEqual((await assertSucceeds(accountsOf(promoted,'promoted'))).docs.map(d=>d.id),['promoted']);own++;
  await yes(getDoc(doc(promoted,S+'visitorAccounts/promoted')));
  for(const [db,uid,booking] of [[linked,'linked','b_linked_visit'],[watcher,'watcher','b_watcher_visit']]){
    assert.deepEqual((await assertSucceeds(visitsOf(db,uid))).docs.map(d=>d.id),[booking]);own++;
    await yes(getDoc(doc(db,S+'bookings/'+booking)));
    await yes(accountsOf(db,uid));
  }
  // زيارات الآخرين وحساباتهم: لا بالقراءة المباشرة ولا بالاستعلام، مهما كانت صفة القارئ.
  const others={promoted:['b_visitor','b_linked_visit','b_watcher_visit','b_stopped_visit','b_phone','b_record_named','b_owner'],
    linked:['b_visitor','b_promoted_visit','b_record_named','b_phone','b_owner','b_promoted_horse'],
    watcher:['b_visitor','b_promoted_visit','b_linked_visit','b_phone','b_promoted_horse'],
    owner:['b_promoted_visit','b_linked_visit','b_watcher_visit','b_phone','b_promoted_horse'],
    owner2:['b_promoted_visit','b_visitor','b_phone'],
    visitor:['b_promoted_visit','b_promoted_horse','b_linked_visit','b_phone'],
    visitor2:['b_promoted_visit','b_visitor','b_phone']};
  for(const [uid,list] of Object.entries(others)) for(const id of list) await no(getDoc(doc(context(uid),S+'bookings/'+id)));
  for(const [uid,target] of [['promoted','visitor'],['promoted','linked'],['promoted','guest_966551234567'],['linked','o3'],['linked','promoted'],['watcher','promoted'],['owner','promoted'],['owner','o1'],['owner2','promoted'],['visitor','promoted'],['visitor2','promoted']]){
    await no(visitsOf(context(uid),target));
    await no(accountsOf(context(uid),target));
    await no(getDoc(doc(context(uid),S+'visitorAccounts/'+(target==='o3'||target==='o1'?'promoted':target))));
  }
  for(const db of [promoted,linked,watcher,owner]){
    await no(getDocs(collection(db,S+'bookings')));
    await no(getDocs(collection(db,S+'visitorAccounts')));
    await no(getDocs(query(collection(db,S+'bookings'),where('who','==','visitor'))));
    await no(setDoc(doc(db,S+'bookings/b_promoted_visit'),{status:'cancelled'},{merge:true}));
    await no(updateDoc(doc(db,S+'visitorAccounts/promoted'),{charges:[]}));
  }
  // عضو موقوف لا يقرأ حتى زياراته، ومن بلا دخول ومن ليس عضواً لا يقرآن شيئاً.
  await no(visitsOf(stopped,'stopped'));
  await no(getDoc(doc(stopped,S+'bookings/b_stopped_visit')));
  await no(getDoc(doc(stopped,S+'visitorAccounts/stopped')));
  await no(getDoc(doc(env.unauthenticatedContext().firestore(),S+'bookings/b_promoted_visit')));
  await no(getDoc(doc(context('stranger'),S+'bookings/b_promoted_visit')));
  await no(visitsOf(context('stranger'),'stranger'));
  // الإدارة تقرأ الكل كما كانت.
  await yes(getDoc(doc(staff,S+'bookings/b_promoted_visit')));
  await yes(getDoc(doc(staff,S+'visitorAccounts/promoted')));
  console.log(`PASS own visitor bookings after promotion: ${own} assertions (own visits and visitor account readable whatever the role, other people's never)`);
  console.log('PASS services rules: server-only writes, own bookings and visitor accounts only');
 } finally { await env.cleanup(); }
}
main().catch(e=>{console.error(e);process.exit(1);});
