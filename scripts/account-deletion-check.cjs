// إسطبلي: حذف ذاتي على محاكي قاعدة البيانات، باستخدام معالج التطبيق نفسه ودليل حسابات مصطنع.
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const api = createRequire(require.resolve("../functions/package.json"));
async function main() {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^(127\.0\.0\.1|localhost):\d+$/);
  process.env.GCLOUD_PROJECT = "demo-stables";
  const f = require("../functions/lib/index");
  const {finishDeletion} = require("../functions/lib/account-deletion");
  const db = api("firebase-admin/firestore").getFirestore();
  const auth = api("firebase-admin/auth").getAuth();
  const uid = "delete-self", other = "delete-other", ownerId = "delete-owner-file";
  const email = uid+"@example.test";
  auth.getUser = async id => ({uid:id,email,emailVerified:true,providerData:[{providerId:"google.com"}]});
  const deleted = [];
  auth.deleteUser = async id => { deleted.push(id); };
  const identity = {uid,token:{email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:"google.com"}}};
  const call = (data, auth = identity) => f.deleteAccount.run({auth,data});
  const ref = p => db.doc(p);
  const a = "stables/delete_first", b = "stables/delete_second", foreign = "stables/delete_foreign";
  const member = {uid,email,displayName:"اسم التجربة",membershipApproved:true,disabled:false};
  await ref(a).set({status:"active",name:"إسطبل التجربة"});
  await ref(a+"/users/"+uid).set({...member,role:"admin",primary:true});
  await ref(a+"/users/"+other).set({...member,uid:other,role:"admin",primary:false});
  await ref(b+"/users/"+uid).set({...member,role:"owner",ownerRecordId:ownerId});
  await ref(b+"/owners/"+ownerId).set({displayName:"اسم التجربة",email,linkedUserId:uid});
  await ref("users/"+uid+"/memberships/delete_second").set({role:"owner"});
  await assert.rejects(call({confirmation:"حذف"},null),/الدخول/);
  await assert.rejects(call({confirmation:"نعم"}),/للتأكيد/);
  // إسطبلي (الجولة ٢٥، 7881a8f): الرسالة صادقة عن الإجراء المتاح: «أنت مالك الإسطبل وفيه أعضاء آخرون. أزِلهم أولًا…». الرفض نفسه لم يتغير.
  await assert.rejects(call({confirmation:"حذف"}),/أنت مالك الإسطبل وفيه أعضاء آخرون\. أزِلهم أولًا من «الأعضاء»/);
  assert.ok((await ref(b+"/users/"+uid).get()).exists);
  assert.equal((await ref("users/"+uid).get()).exists,false);
  await ref(a+"/users/"+other).delete();
  const horse = {ownerId,ownerName:"اسم التجربة",amount:300};
  await ref(b+"/horses/horse").set(horse);
  await ref(b+"/incomes/receipt").set(horse);
  await ref(foreign+"/incomes/receipt").set(horse);
  await ref(b+"/financialReports/month").set({summary:{horses:[{id:"horse",ownerName:"اسم التجربة",amount:300}]}});
  // إسطبلي: يحتفظ التقرير القديم باسم المالك السابق للخيل نفسها.
  const previous = {id:"horse",ownerName:"اسم مالك سابق",amount:160};
  await ref(b+"/financialReports/previous").set({summary:{horses:[previous]}});
  const c = "stables/delete_proxy";
  await ref(c+"/users/"+uid).set({...member,role:"viewer",ownerRecordId:ownerId});
  await ref(c+"/owners/"+ownerId).set({displayName:"اسم المالك",linkedUserId:other});
  await ref(c+"/horses/horse").set(horse);
  const guest = "stables/delete_visitor";
  await ref(guest+"/users/"+uid).set({...member,role:"visitor"});
  await ref(guest+"/registrationRequests/old").set({ownerId:uid,ownerName:"زائر التجربة",notes:"ملاحظة الزائر",boardingFee:160});
  // إسطبلي (D-127): تنبيه الإدارة بحجزه فيه اسمه نصًا فيُحذف مع حسابه، وتنبيه غيره يبقى. واسمه في سجل العمليات يُعلَّم.
  for (const [id,subjectId] of [["mine",uid],["others",other]]) await ref(guest+"/users/boss/staffAlerts/"+id).set({kind:"staff_request",subjectId,body:"زائر"});
  await ref(guest+"/users/boss").set({role:"admin",membershipApproved:true,disabled:false});
  await ref(guest+"/activities/paid").set({action:"visitor.payment",ownerId:uid,personName:"زائر التجربة",amount:50});
  await ref("pushDevices/delete-device").set({userId:uid});
  // إسطبلي: تغيّر عمدًا. يتحقق الخادم من كل الموانع في كل الإسطبلات أولًا، ثم يطلب اسم الإسطبل الفارغ آخر شيء، بغض النظر عن ترتيب الإسطبلات.
  const data={confirmation:"حذف",stableNames:{delete_first:"إسطبل التجربة"}};
  // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب في رسائل الخادم.
  await assert.rejects(call({confirmation:"حذف"}),/إخراج الخيل المسجلة/);
  await assert.rejects(call(data),/إخراج الخيل المسجلة/);
  await ref(b+"/horses/horse").update({status:"archived",previousStatus:"boarding",exitDate:"2026-01-01"});
  await ref(b+"/bookings/late").set({ownerId,status:"confirmed"});
  await assert.rejects(call(data),/حجز لم يُحسم/);
  await ref(b+"/bookings/late").update({status:"cancelled"});
  await assert.rejects(call({confirmation:"حذف"}),/اسم الإسطبل/);
  await assert.rejects(call({confirmation:"حذف",stableNames:{delete_first:"اسم خطأ"}}),/اسم الإسطبل/);
  await call({...data,uid:other,stableId:"delete_foreign"});
  await call(data);
  await finishDeletion(db,auth,uid);
  await finishDeletion(db,auth,uid);
  assert.deepEqual(deleted,[uid]);
  // إسطبلي: قد يسبق طلب الزائر القديم إنشاء سجل مالك له.
  assert.deepEqual((await ref(guest+"/registrationRequests/old").get()).data(),{ownerId:uid,ownerName:"زائر التجربة (حساب محذوف)",notes:"",boardingFee:160});
  assert.deepEqual((await db.collection(guest+"/users/boss/staffAlerts").get()).docs.map(d=>d.id),["others"]);
  assert.equal((await ref(guest+"/activities/paid").get()).get("personName"),"زائر التجربة (حساب محذوف)");
  assert.equal((await ref(a).get()).exists,false);
  for (const p of [b+"/users/"+uid,"users/"+uid,"users/"+uid+"/memberships/delete_second","pushDevices/delete-device"])
    assert.equal((await ref(p).get()).exists,false,p);
  assert.deepEqual((await ref(b+"/incomes/receipt").get()).data(),{...horse,ownerName:"اسم التجربة (حساب محذوف)"});
  assert.deepEqual((await ref(b+"/financialReports/month").get()).get("summary.horses"),[{id:"horse",ownerName:"اسم التجربة (حساب محذوف)",amount:300}]);
  assert.deepEqual((await ref(b+"/financialReports/previous").get()).get("summary.horses"),[previous]);
  assert.deepEqual((await ref(foreign+"/incomes/receipt").get()).data(),horse);
  assert.deepEqual((await ref(c+"/horses/horse").get()).data(),horse);
  assert.equal((await ref(c+"/owners/"+ownerId).get()).get("linkedUserId"),other);
  const archive=await ref("users/"+uid+"/deletionArchive/retention").get();
  assert.ok(archive.exists);
  const purge=require("../functions/lib/account-deletion").purgeExpiredAccounts;
  await purge(db,auth,new Date(Date.parse(archive.get("expiresAt"))-1).toISOString());
  assert.ok((await archive.ref.get()).exists);
  await purge(db,auth,archive.get("expiresAt"));
  assert.equal((await archive.ref.get()).exists,false);
  assert.equal((await ref(b+"/incomes/receipt").get()).get("ownerName"),"حساب محذوف");
  assert.equal((await ref(foreign+"/incomes/receipt").get()).get("ownerName"),"اسم التجربة");
  await api("firebase-admin/app").deleteApp(api("firebase-admin/app").getApp());
  console.log("نجح فحص حذف الحساب وعزل الإسطبلات وحفظ المبالغ");
}
main().catch(e => { console.error(e); process.exit(1); });
