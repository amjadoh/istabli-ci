// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// منقول من فحص push-delivery-check.cjs (الجزء الخاص برسالة الإدارة داخل التطبيق فقط؛
// أجزاء الإرسال الفوري لأجهزة أندرويد لم تُنقل لأن إسطبلي تطبيق ويب).
// يشغّل معالج الخادم الحقيقي على سجلات معزولة في الذاكرة. لا حسابات حقيقية ولا اتصال شبكة.
// إسطبلي (المرحلة ٢): الرسالة داخل إسطبل واحد (stables/{stableId}/)، والمرسل مديره الأساسي (primary في عضويته) لا بريد ثابت.
const assert=require('node:assert/strict');const {notificationFunctions}=require('../functions/lib/notification-server');
class DB{constructor(){this.rows=new Map();}doc(path){const db=this;return {path,id:path.split('/').pop(),get:async()=>db.snap(path),update:async v=>{assert.ok(db.rows.has(path));db.rows.set(path,{...db.rows.get(path),...structuredClone(v)});},delete:async()=>db.rows.delete(path)};}snap(path){return {exists:this.rows.has(path),id:path.split('/').pop(),ref:this.doc(path),data:()=>structuredClone(this.rows.get(path))};}collection(path){const db=this;let filters=[],sort=null,cap=Infinity;return{where(f,op,v){filters.push([f,op,v]);return this;},orderBy(f,dir){sort=[f,dir];return this;},limit(n){cap=n;return this;},get:async()=>{const docs=[...db.rows.keys()].filter(p=>p.startsWith(path+'/')&&p.split('/').length===path.split('/').length+1).map(p=>db.snap(p)).filter(s=>filters.every(([f,op,v])=>op==='=='?s.data()[f]===v:v.includes(s.data()[f])));if(sort)docs.sort((a,b)=>String(a.data()[sort[0]]).localeCompare(String(b.data()[sort[0]]))*(sort[1]==="desc"?-1:1));return {docs:docs.slice(0,cap),size:Math.min(cap,docs.length)};}};}async runTransaction(fn){return fn({get:async r=>r.path?this.snap(r.path):r.get(),update:(r,v)=>r.update(v),set:(r,v)=>this.rows.set(r.path,structuredClone(v)),create:(r,v)=>{assert.ok(!this.rows.has(r.path));this.rows.set(r.path,structuredClone(v));}});}}
(async()=>{
const A='stable_aaaa',B='stable_bbbb',member=(email,role,extra={})=>({email,role,disabled:false,membershipApproved:true,...extra});
const db=new DB();
db.rows.set(`stables/${A}/users/primary`,member('primary@example.test','admin',{primary:true}));db.rows.set(`stables/${A}/users/owner`,member('owner@example.test','owner'));db.rows.set(`stables/${A}/users/off`,member('off@example.test','employee',{disabled:true}));db.rows.set(`stables/${A}/users/second`,member('second@example.test','admin'));
// إسطبل ثانٍ: مديره الأساسي حساب آخر، و«second» مدير أساسي فيه (ومدير عادي في الأول).
db.rows.set(`stables/${B}/users/second`,member('second@example.test','admin',{primary:true}));db.rows.set(`stables/${B}/users/other-owner`,member('other-owner@example.test','owner'));
const identity=email=>async()=>({identity:{email,emailVerified:true,signInProvider:'google.com',linkedProviders:['google.com']}});
const options={region:'us-central1',maxInstances:1};
const manual=notificationFunctions(db,'isolated',options,identity('primary@example.test'));
const alertsOf=(stable,uid)=>[...db.rows.keys()].filter(p=>p.startsWith(`stables/${stable}/users/${uid}/staffAlerts/`));
const request={auth:{uid:'primary'},data:{stableId:A,recipientIds:['owner'],body:'رسالة تجريبية',requestId:'manual_123'}};let result=await manual.sendManagementMessage.run(request);assert.equal(result.recipients,1);assert.equal(result.duplicate,false);const alerts=alertsOf(A,'owner');assert.equal(alerts.length,1);assert.equal(db.rows.get(alerts[0]).body,'رسالة تجريبية');result=await manual.sendManagementMessage.run(request);assert.equal(result.duplicate,true);assert.equal(alertsOf(A,'owner').length,1);console.log('PASS primary manager creates one idempotent inbox message for only the selected member');
await assert.rejects(()=>manual.sendManagementMessage.run({auth:{uid:'primary'},data:{stableId:A,recipientIds:['off'],body:'رسالة',requestId:'manual_456'}}),e=>e.code==='failed-precondition'&&/غير نشط/.test(e.message));assert.equal(alertsOf(A,'off').length,0);console.log('PASS a disabled member receives no management message, and the manager sees the Arabic reason');
// إسطبلي (الجولة ٥): المدير بلا primary هو «نائب مالك الإسطبل» ويرسل رسائل الإدارة. مالك الخيل والموظف لا يرسلانها.
const denied=notificationFunctions(db,'isolated',options,identity('second@example.test'));result=await denied.sendManagementMessage.run({auth:{uid:'second'},data:{stableId:A,recipientIds:['owner'],body:'رسالة النائب',requestId:'deputy_123'}});assert.equal(result.recipients,1);assert.equal(alertsOf(A,'owner').length,2);console.log('PASS the deputy manager can send a management message');
const ownerSender=notificationFunctions(db,'isolated',options,identity('owner@example.test'));await assert.rejects(()=>ownerSender.sendManagementMessage.run({auth:{uid:'owner'},data:{stableId:A,recipientIds:['primary'],body:'رسالة',requestId:'owner_123'}}),/متاح لمالك الإسطبل ونائبه/);assert.equal(alertsOf(A,'primary').length,0);console.log('PASS a horse owner cannot call the management sender');
// عزل الإسطبلات: المدير الأساسي لإسطبل لا يرسل في إسطبل آخر ولا لأعضائه، وكل شيء يُكتب داخل الإسطبل المطلوب فقط.
const before=JSON.stringify([...db.rows]);
await assert.rejects(()=>manual.sendManagementMessage.run({auth:{uid:'primary'},data:{...request.data,stableId:B,requestId:'cross_1'}}),e=>e.code==='failed-precondition'&&/غير مسجل لدى الإسطبل/.test(e.message));
await assert.rejects(()=>manual.sendManagementMessage.run({auth:{uid:'primary'},data:{...request.data,stableId:'stable_none',requestId:'cross_2'}}),e=>e.code==='failed-precondition'&&/غير مسجل لدى الإسطبل/.test(e.message));
await assert.rejects(()=>manual.sendManagementMessage.run({auth:{uid:'primary'},data:{...request.data,recipientIds:['other-owner'],requestId:'cross_3'}}),/غير نشط/);
for(const stableId of [undefined,'','x','../'+B,A+'/users',{id:A}])await assert.rejects(()=>manual.sendManagementMessage.run({auth:{uid:'primary'},data:{...request.data,stableId,requestId:'cross_4'}}),e=>e.code==='invalid-argument');
assert.equal(JSON.stringify([...db.rows]),before);
result=await denied.sendManagementMessage.run({auth:{uid:'second'},data:{stableId:B,recipientIds:['other-owner'],body:'رسالة الإسطبل الثاني',requestId:'manual_123'}});
assert.equal(result.recipients,1);assert.equal(result.duplicate,false,'نفس معرّف الطلب في إسطبل آخر طلب مستقل');
assert.equal(alertsOf(B,'other-owner').length,1);assert.equal(alertsOf(A,'owner').length,2);
assert.ok([...db.rows.keys()].every(p=>p.startsWith('stables/')),'لا شيء يُكتب خارج الإسطبلات');
// إسطبلي: التاريخ للمدير في الإسطبل المطلوب، ولا يخرج منه معرّف أي مستلم.
const history=(client,uid,stableId)=>client.sendManagementMessage.run({auth:{uid},data:{action:"history",stableId}});
const h=await history(denied,"second",B);
assert.deepEqual(h.items.map(x=>x.body),["رسالة الإسطبل الثاني"]);
assert.deepEqual(Object.keys(h.items[0]).sort(),["body","createdAt","id","recipientCount"]);
await assert.rejects(()=>history(manual,"primary",B),/غير مسجل/);
await assert.rejects(()=>history(ownerSender,"owner",A),/لمالك الإسطبل/);
console.log('PASS management messages stay inside the requested stable: a primary manager of one stable is nobody in another');})().catch(e=>{console.error(e);process.exitCode=1;});
