import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyState,applyCommand,type Actor,type State} from "../functions/src/domain";
import {serviceRevenue} from "../functions/src/services";
import {pushMessage} from "../functions/src/push-events";
const owner:Actor={uid:"own",ownerRecordId:"o",role:"owner",displayName:"مالك"};
const admin:Actor={uid:"boss",role:"admin",displayName:"مدير"};
const day="2026-11-20T09:00:00Z";
const run=(s:State,a:Actor,action:string,id:string,data:Record<string,unknown>,requestId="action_request")=>applyCommand(s,a,{action,id,data,requestId},day);
function initial(){
 const s=emptyState();s.horses=[{id:"horse",name:"خيل",ownerId:"o",status:"boarding",entryDate:"2026-11-01",dueDate:"2026-11-01",boardingFee:0}];
 s.services=[{id:"walk",name:"تمشية",kind:"horse",billing:"monthly",price:125.5}];
 return s;
}
const ask=(s:State,a=owner)=>run(s,a,"service.add.request","horse",{serviceId:"walk",expectedPrice:125.5},"ask_service");
test("طلب خدمة لخيل المالك وحده، والعرض المعدل لا يفعّل قبل موافقته",()=>{
 // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب في رسائل الخادم.
 const s=initial();assert.throws(()=>ask(s,{...owner,ownerRecordId:"other"}),/ضمن الخيل المسجلة/);
 const pending=ask(s);assert.throws(()=>run(pending,admin,"service.add.review","ask_service",{decision:"approve",price:185}),/موافقة المالك/);
 assert.throws(()=>run(pending,admin,"request.review","ask_service",{status:"rejected"}),/إضافة الخدمة/);
 // D-128 (P-017): كان الموظف يُرفض؛ صار يوافق. ومالك الخيل لا يوافق على طلبه.
 assert.equal(run(pending,{...admin,uid:"staff",role:"employee"},"service.add.review","ask_service",{decision:"approve",price:125.5}).registrationRequests[0].status,"approved");
 assert.throws(()=>run(pending,owner,"service.add.review","ask_service",{decision:"approve",price:125.5}),/للإدارة والموظف فقط/);
 const offer=run(pending,admin,"service.add.review","ask_service",{decision:"offer",price:145.75},"offer_service");
 assert.equal(serviceRevenue(offer.horses[0],"2026-11"),0);
 assert.throws(()=>run(offer,{...owner,ownerRecordId:"other"},"service.add.respond","ask_service",{decision:"accept",expectedPrice:145.75}),/غير متاح/);
 const accepted=run(offer,owner,"service.add.respond","ask_service",{decision:"accept",expectedPrice:145.75},"accept_service");
 assert.equal(accepted.horses.length,1);assert.equal(serviceRevenue(accepted.horses[0],"2026-11"),145.75);
 assert.equal(accepted.registrationRequests[0].status,"approved");
 assert.deepEqual(run(accepted,owner,"service.add.respond","ask_service",{decision:"accept",expectedPrice:145.75},"accept_service"),accepted);
 const other=initial();other.registrationRequests=[];
 assert.throws(()=>run(other,admin,"service.add.review","ask_service",{decision:"approve",price:125.5}),/غير موجود/);
 assert.match(pushMessage({kind:"boarding_offer",serviceAddition:true,stableId:"stable_alpha"},"o","tag").notification.title,/خدمة/);
});
test("تفعيل السعر المطلوب أو رفض الطلب لا ينشئ خيلًا جديدًا",()=>{
 const pending=ask(initial());
 const approved=run(pending,admin,"service.add.review","ask_service",{decision:"approve",price:125.5});
 assert.equal(serviceRevenue(approved.horses[0],"2026-11"),125.5);
 const denied=run(pending,admin,"service.add.review","ask_service",{decision:"reject"});
 assert.equal(denied.registrationRequests[0].status,"rejected");assert.equal(serviceRevenue(denied.horses[0],"2026-11"),0);
});