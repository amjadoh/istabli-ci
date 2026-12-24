import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyState,applyCommand,type Actor,type State} from "../functions/src/domain";
import {agreedSchedule,dayServices,recordDueServices,readSchedule} from "../functions/src/service-schedule";
import {accountRevision,horseAccount} from "../functions/src/accounts";
import {serviceRevenue} from "../functions/src/services";
import {closePeriods,refreshPeriod} from "../functions/src/periods";
import {refreshScheduledServices} from "../functions/src/scheduled-period";
import {consumeScheduledFeeding} from "../functions/src/feeding-stock";
const admin:Actor={uid:"manager",role:"admin",displayName:"مدير"};
const emp:Actor={uid:"employee",role:"employee",displayName:"موظف"};
const owner:Actor={uid:"o",role:"owner",displayName:"مالك"};
const day="2026-11-20", before=day+"T05:59:00Z", after=day+"T06:01:00Z";
const plan={mode:"auto" as const,days:[5],time:"09:00"};
function fixture(mode:"auto"|"confirm",billing="per_use"){
 const s=emptyState();
 s.horses=[{id:"h",name:"خيل",status:"boarding",ownerId:"o",entryDate:day,dueDate:day,boardingFee:0,paymentTiming:"start",
 services:[{serviceId:"walk",name:"تمشية",billing,unit:"session",history:[{month:"2026-11",price:125.5}],...agreedSchedule({...plan,mode},before)}]}];
 return s;
}
const command=(s:State,a:Actor,action:string,id:string,data:Record<string,unknown>,rid:string)=>applyCommand(s,a,{action,id,data,requestId:rid},after);
test("ينتظر إقفال نوفمبر اكتمال دفعتَي الخصم وتسجيل الخدمة",()=>{
 const s=fixture("auto"), instant="2026-12-01T12:00:00Z";
 s.mealTypes.push({id:"item",name:"صنف تجريبي",unit:"وحدة",currentStock:10,pricePerUnit:1.25,autoFeedingFrom:"2026-11-21"});
 s.horses[0].feeding=[{mealTypeId:"item",frequency:"daily",quantity:1}];
 refreshPeriod(s,"2026-11-20");
 const first=consumeScheduledFeeding(s,"2026-11-30",instant);
 assert.equal(refreshScheduledServices(s,first,instant),false);
 assert.equal(first.inventoryTransactions.length,7);
 assert.ok(!first.financialPeriods.find(p=>p.id==="2026-11")?.closed);
 const second=consumeScheduledFeeding(first,"2026-11-30",instant);
 assert.equal(refreshScheduledServices(first,second,instant),true);
 const closed=second.financialPeriods.find(p=>p.id==="2026-11");
 assert.equal(closed?.closed,true);
 assert.equal(closed?.summary.services,251);
 assert.equal(closed?.summary.consumption.feed,12.5);
 assert.equal(second.inventoryTransactions.length,10);
 assert.equal(dayServices(second,day).length,1);
});
test("موعد الرياض يُسجّل مرة، ولا رسوم للموعد القادم، وإلغاء المنفذ بعد السداد يحفظ المقدم",()=>{
 const s=fixture("auto");
 recordDueServices(s,before);assert.equal(dayServices(s,day).length,0);
 recordDueServices(s,after);recordDueServices(s,after);
 let [x]=dayServices(s,day);assert.equal(x.record.pending,false);assert.equal(x.record.amount,125.50);
 assert.equal(serviceRevenue(x.horse,"2026-11"),125.5);
 const paid=command(s,admin,"income.pay","h",{method:"cash",amount:125.5,paidAt:day,paymentType:"partial",expectedRevision:accountRevision(s,x.horse)},"payment_test");
 const data={chargeId:x.record.id,decision:"skip",reason:"توقف الجهاز",version:0};
 // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٢): «لم تتم» على موعد نُفّذ آليًا وسُدّد مبلغه 125.50 تصحيح يغيّر مبلغًا مسجلًا، فهو لمالك
 // الإسطبل أو نائبه؛ الموظف يُرفض بالرسالة والمبلغ. كان الموظف يحفظه. والتحققات السابقة نفسها انتقلت إلى حالة مالك الإسطبل.
 assert.throws(()=>command(paid,emp,"service.performance","h",data,"skip_by_staff"),
   (e:Error)=>e.message==="تصحيح هذه الخدمة يغيّر مبلغًا مسجّلًا (125.50 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.");
 const skipped=command(paid,admin,"service.performance","h",data,"skip_once");
 assert.equal(serviceRevenue(skipped.horses[0],"2026-11"),0);
 assert.equal(horseAccount(skipped,skipped.horses[0],day).credit,125.5);
 assert.deepEqual(command(skipped,admin,"service.performance","h",data,"skip_once"),skipped);
 assert.throws(()=>command(skipped,admin,"service.performance","h",data,"skip_again"),/تغيّرت/);
 assert.throws(()=>command(s,owner,"service.performance","h",data,"owner_skip"),/للإدارة/);
 assert.throws(()=>command(emptyState(),admin,"service.performance","h",data,"outside_scope"),/غير موجود/);
 const corrected=command(skipped,admin,"service.performance","h",{...data,version:1,decision:"done",quantity:2,reason:"تصحيح العدد"},"correct_service");
 assert.equal(serviceRevenue(corrected.horses[0],"2026-11"),251);
});
test("المعلّق وحده يحتاج تأكيدًا، والشهري لا يُحصّل مرة ثانية، وسعر العقد مستقل عن الدليل",()=>{
 const s=fixture("confirm");recordDueServices(s,after);
 const [x]=dayServices(s,day);assert.ok(x.record.pending);assert.equal(serviceRevenue(x.horse,"2026-11"),0);
 const done=command(s,emp,"service.performance","h",{chargeId:x.record.id,decision:"done",version:0,quantity:1},"confirmed_service");
 assert.equal(serviceRevenue(done.horses[0],"2026-11"),125.5);
 const monthly=fixture("auto","monthly");recordDueServices(monthly,after);
 assert.equal(dayServices(monthly,day)[0].record.amount,0);assert.equal(serviceRevenue(monthly.horses[0],"2026-11"),125.5);
 const absent=fixture("auto");absent.horses[0].exitDate="2026-11-19";recordDueServices(absent,after);assert.equal(dayServices(absent,day).length,0);
});
test("التفعيل بعد الموعد لا يفرض رسمًا سابقًا، ويحتفظ الشهر المغلق بموعده عند لحاق المزامنة",()=>{
 assert.equal(agreedSchedule(plan,after).nextServiceDay,"2026-11-21");
 assert.throws(()=>readSchedule({...plan,days:[9]}),/أيام/);
 const s=fixture("auto");refreshPeriod(s,day);recordDueServices(s,"2026-12-01T03:00:00Z");closePeriods(s,"2026-12-01");
 assert.equal(s.financialPeriods.find(p=>p.id==="2026-11")?.summary.services,251);
});

test("اتفاق إضافة الخدمة ينسخ المواعيد التي راجعها المالك وحدها",()=>{
 const s=fixture("auto");s.horses[0].services=[];s.services=[{id:"walk",kind:"horse",name:"تمشية",billing:"per_use",unit:"session",price:125.5,schedule:plan,active:true}];
 const send=(expectedSchedule:unknown)=>applyCommand(s,owner,{id:"h",action:"service.add.request",requestId:"request_calendar",data:{serviceId:"walk",expectedPrice:125.5,expectedSchedule}},before);
 assert.throws(()=>send(null),/تغيّر جدول/);
 const accepted=applyCommand(send(plan),admin,{id:"request_calendar",action:"service.add.review",requestId:"approve_calendar",data:{decision:"approve",price:125.5}},before);
 accepted.services[0].schedule={...plan,days:[2]};recordDueServices(accepted,after);
 assert.equal(dayServices(accepted,day)[0].record.amount,125.5);
});
