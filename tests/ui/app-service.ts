// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// Used exclusively by vite.qa.config.ts, never by the production build.
import {
  emptyState,
  applyCommand,
  visibleState,
  type State,
  type Actor,
} from "../../functions/src/domain";
import {agreedSchedule,recordDueServices} from "../../functions/src/service-schedule";
import { accountRevision } from "../../functions/src/accounts";
import { horseFinance } from "../../functions/src/finance";
import { businessDay } from "../../functions/src/dates";
import { consumeScheduledFeeding } from '../../functions/src/feeding-stock';
import { DEMO_ACTORS, demoState } from "./demo-state";
import { onQaSwitches, qaMemberSwitches } from "./switches-fixture";
export { staff, bill, money, nextMonth } from "../../functions/src/domain";
export type {
  Actor,
  State,
  Row,
  Command,
  Role,
} from "../../functions/src/domain";
let s = emptyState();
// إسطبلي: الخدمات الحقيقية تعيد مسار الإسطبل المفتوح؛ هنا إسطبل فحص ثابت.
const feedbackFixtureServices={db:{},stableId:"qa_stable",path:(...segments:string[])=>["stables","qa_stable",...segments]};
export const layerHandles = () => ({ functions:null });
export function getNotificationServices(){return new URLSearchParams(location.search).get('scenario')==='feedback-status'?feedbackFixtureServices as any:null as any;}
const qaFeedback = new Map<string,any>(), qaFeedbackCalls: any[] = [];
export const feedbackListeners=new Set<()=>void>();
export const feedbackNotes=()=>[...qaFeedback.values()];
// إسطبلي: البلاغ المرسل يبقى «queued» داخل التطبيق (لا مزامنة مع GitHub ولا بريد).
if(new URLSearchParams(location.search).get('scenario')==='feedback-status') {
  qaFeedback.set('status_ui_fixture',{id:'status_ui_fixture',destination:'stable',text:'بلاغ اختبار الحالة',files:[],createdByName:'مدير تجريبي',createdAt:'2026-10-30T00:00:00Z',version:'0.1.0',syncState:'queued',status:'new'});
}
let lostFeedbackAcknowledgement=false;
(window as any).__feedbackQA=()=>({notes:[...qaFeedback.values()].map(n=>({id:n.id,syncState:n.syncState,files:n.files})),calls:qaFeedbackCalls.map(c=>({action:c.action,id:c.id,file:c.file,chunk:c.chunk}))});
export async function feedbackCommand(data:Record<string,any>){
  if(!['feedback','feedback-status'].includes(new URLSearchParams(location.search).get("scenario")||''))throw new Error("البلاغات غير مفعلة في بيانات الفحص المحلية");
  if(a.role!=="admin")throw new Error("لمالك الإسطبل ونائبه فقط");
  qaFeedbackCalls.push(data);
  if(data.action==="create"){
    if(!qaFeedback.has(data.id))qaFeedback.set(data.id,{...data,syncState:"draft"});
    return {ok:true,syncState:qaFeedback.get(data.id).syncState};
  }
  const note=qaFeedback.get(data.id);if(!note)throw new Error("ملاحظة مفقودة");
  if(data.action==='status'){Object.assign(note,{status:data.status,resolution:data.resolution||''});feedbackListeners.forEach(fn=>fn());return{ok:true};}
  if(data.action==="upload"){if(note.syncState!=="draft")throw new Error("الملاحظة مرسلة");return{ok:true};}
  if(data.action==="submit"){
    note.syncState="queued";
    if(!lostFeedbackAcknowledgement){lostFeedbackAcknowledgement=true;throw new Error("انقطع تأكيد الشبكة التجريبي بعد حفظ الملاحظة");}
    return{ok:true};
  }
  return{ok:true};
}
const a: Actor = {
  uid: "qa",
  displayName: "مدير تجريبي",
  role: "admin",
  dataReady: true,
  // Only the tour scenarios start the first-run tour; the other checks see a member who already took it.
  tourVersion: /^tour/.test(new URLSearchParams(location.search).get("scenario") || "") ? 0 : 99,
};
// Visitors' tour is remembered on the phone; only the tour scenarios start it.
if (!/^tour/.test(new URLSearchParams(location.search).get("scenario") || "")) try { localStorage.setItem("stables.tour.guest", "99"); } catch {}
const qaTourSaves: number[] = [];
(window as any).__tourQA = () => [...qaTourSaves];
/** أشهر الموظف المحفوظة تصل هنا مع الحالة نفسها (visibleState: staffMonths)، فلا تُطلب. */
export async function loadStaffMonth(_month: string) {}
export function recheckStaffMonths() {}
export async function saveTourVersion(_uid: string, version: number) { qaTourSaves.push(version); a.tourVersion = version; }
s.settings = [{ id: "main", stableName: "إسطبلي · فحص محلي" }];
s.users = [
  {
    id: "qa",
    displayName: a.displayName,
    email: "qa@example.test",
    role: "admin",
  },
];
// إسطبلي: المدير الأساسي هو صاحب الحقل primary في عضويته (كان يُعرف ببريد ثابت).
if(new URLSearchParams(location.search).get("primary")==="1")s.users[0].primary=true;
if (new URLSearchParams(location.search).get("scenario") === "primary-notifications") {
  s.users = [
    { id: "qa", displayName: a.displayName, email: "qa@example.test", role: "admin", primary: new URLSearchParams(location.search).get("secondary") !== "1", disabled: false, membershipApproved: true },
    { id: "employee", displayName: "موظف تجريبي", email: "employee@example.test", role: "employee", disabled: false, membershipApproved: true },
    { id: "owner-user", displayName: "مالك تجريبي", email: "owner@example.test", role: "owner", disabled: false, membershipApproved: true },
    { id: "disabled", displayName: "عضو معطل", email: "disabled@example.test", role: "viewer", disabled: true, membershipApproved: true },
    // إسطبلي: الزائر لا تصله رسائل الإدارة (شرط الخادم)، فلا يظهر في قائمة المستلمين.
    { id: "visitor-user", displayName: "زائر تجريبي", email: "visitor@example.test", role: "visitor", disabled: false, membershipApproved: true },
  ];
}
s.owners = [{ id: "owner", displayName: "مالك تجريبي" }];
s.mealTypes = [
  {
    id: "feed",
    name: "مركزات",
    unit: "كيس 40 كجم",
    pricePerUnit: 80,
    currentStock: 5,
    minThreshold: 1,
  },
];
s.horses = [
  {
    id: "horse",
    name: "خيل تجريبي",
    ownerId: "owner",
    ownerName: "مالك تجريبي",
    entryDate: "2026-06-01",
    dueDate: "2026-09-20",
    status: "boarding",
    boardingFee: 700,
    feeding: [{ mealTypeId: "feed", quantity: 3 }],
  },
  {
    id: "private",
    // إسطبلي (الجولة ٢٥): اسم الخيل يظهر في صور التعليمات، فصار «ملك الإسطبل» بدل «ملك خاص» الملغاة في القاموس.
    name: "خيل ملك الإسطبل تجريبي",
    ownerId: "qa",
    ownerName: "الإسطبل",
    entryDate: "2026-10-01",
    status: "private",
    boardingFee: 0,
    feeding: [{ mealTypeId: "feed", quantity: 3 }],
  },
];
s.expenses = [
  {
    id: "salary",
    name: "راتب العامل",
    cost: 1800,
    frequency: "monthly",
    expenseCategory: "salary",
    expenseKind: "operating",
    allocationScope: "all_active",
  },
  {
    id: "vet",
    name: "زيارة طبيب",
    cost: 300,
    frequency: "once",
    incurredAt: "2026-10-16",
    expenseKind: "operating",
    expenseCategory: "other",
    allocationScope: "all_active",
    chargedTo: "stable",
  },
];
if (new URLSearchParams(location.search).get("scenario") === "inventory-plan") {
  if (new URLSearchParams(location.search).has("reportStart")) s.settings.push({id:"qa_start",accountingStartDate:"2025-10-15"});
  s.mealTypes = [
    {id:"rhodes",name:"الرودس",unit:"ربطة",currentStock:10,pricePerUnit:30,minThreshold:2},
    {id:"feed",name:"المركزات",unit:"كيس 40 كجم",currentStock:4.75,pricePerUnit:80,minThreshold:1},
    {id:"extra",name:"صنف إضافي",unit:"كجم",currentStock:5,pricePerUnit:18,minThreshold:1},
  ];
  s.horses = Array.from({length:8},(_,i)=>({id:`h${i}`,name:`خيل تجريبي ${i+1}`,status:"private",entryDate:"2026-09-01",feeding:[
    {mealTypeId:"rhodes",quantity:.2,frequency:"daily"},
    {mealTypeId:"feed",quantity:2,frequency:"daily"},
    {mealTypeId:"extra",quantity:.5,frequency:"monthly",timesPerMonth:2,schedule:[{weekday:2,ordinal:4},{weekday:0,ordinal:4}]}, // إسطبلي: الثلاثاء الرابع (27 أكتوبر) ليقع الموعدان داخل نافذة الفحص 22–31 أكتوبر
  ]}));
}
if (
  new URLSearchParams(location.search).get("scenario") === "closed-expenses"
) {
  s = applyCommand(
    s,
    a,
    { action: "finance.rollover", requestId: "qa_september" },
    "2026-09-16T12:00:00Z",
  );
  s = applyCommand(
    s,
    a,
    {
      action: "expense.save",
      id: "salary",
      requestId: "qa_october_change",
      data: {
        ...s.expenses[0],
        name: "تشغيل جديد",
        // راتب له أشهر محفوظة يبقى راتبًا (الخادم يرفض تغيير نوعه)؛ يتغير اسمه ومبلغه.
        cost: 2000,
        chargedTo: "stable",
      },
    },
    "2026-10-16T12:00:00Z",
  );
}
if (["tour-empty", "tour-owner-empty"].includes(new URLSearchParams(location.search).get("scenario") || "")) {
  // A brand-new stable (or owner) right after the first sign-in: nothing recorded yet.
  s = emptyState();
  s.settings = [{ id: "main", stableName: "إسطبلي · إسطبل جديد" }];
  s.users = [{ id: a.uid, displayName: a.displayName, email: "qa@example.test", role: "admin" }];
}
if (new URLSearchParams(location.search).get("scenario") === "tour-owner-empty") {
  a.uid = "owner"; a.ownerRecordId = "owner"; a.role = "owner"; a.displayName = "مالك جديد";
}
if (new URLSearchParams(location.search).get("scenario") === "follow-up") {
  // Real command-generated receipts and payments, isolated in memory. The test
  // freezes the browser at 2026-10-21; no production service is involved.
  s = emptyState();
  s.settings = [{id:"main", stableName:"إسطبلي · فحص المتابعة"}];
  s.users = [{id:a.uid, displayName:a.displayName, email:"qa@example.test", role:"admin"}];
  s.owners = [{id:"owner", displayName:"مالك تجريبي"}];
  s.mealTypes = [{id:"rhodes", name:"الرودس", unit:"ربطة", feedingUnit:"ربطة", feedingUnitsPerPurchaseUnit:1, pricePerUnit:30, currentStock:0, minThreshold:1}];
  const common = {ownerId:"owner", ownerName:"مالك تجريبي", status:"boarding", entryDate:"2026-10-01", feeding:[{mealTypeId:"rhodes",quantity:.2,frequency:"daily"}]};
  s.horses = [
    // Start-of-period owners: October was due on the 1st, so both are overdue by the 21st.
    {id:"overdue",name:new URLSearchParams(location.search).has("taskWidth") ? "ريح الشمال" : "خيل دفعة جزئية",...common,boardingFee:1000,dueDate:"2026-10-20",paymentTiming:"start"},
    {id:"due-today",name:"خيل استحقاق اليوم",...common,boardingFee:800,dueDate:"2026-10-21",paymentTiming:"start"},
    {id:"prepaid",name:"خيل دفع مقدم",...common,boardingFee:600,dueDate:"2026-10-26"},
    {id:"private",name:"خيل ملك الإسطبل بلا تغذية",ownerId:"qa",ownerName:"الإسطبل",status:"private",entryDate:"2026-10-01",boardingFee:0,feeding:[]},
  ];
  s.registrationRequests = [{id:"request",horseName:"طلب تجريبي",status:"pending",ownerId:"owner",createdAt:"2026-10-21T09:00:00Z"}];
  const now = "2026-10-21T12:00:00Z";
  let request = 0;
  const command = (action:string,id:string|undefined,data:Record<string,any>) => {
    s = applyCommand(s,a,{action,id,data,requestId:`follow_up_fixture_${++request}`},now);
  };
  command("expense.save",undefined,{name:"راتب العامل",cost:1800,frequency:"monthly",startMonth:"2026-10",expenseKind:"operating",expenseCategory:"salary",allocationScope:"all_active",chargedTo:"stable",horseIds:[]});
  const salaryId = s.expenses.at(-1)!.id;
  command("expense.save",undefined,{name:"زيارة الطبيب",cost:300,frequency:"once",incurredAt:"2026-10-21",expenseKind:"operating",expenseCategory:"other",allocationScope:"selected",chargedTo:"owner",horseIds:["overdue"]});
  const vetId = s.expenses.at(-1)!.id;
  command("stock.purchase","rhodes",{amount:7,total:210,paidAt:"2026-10-21",method:"bank"});
  command("stock.move","rhodes",{type:"remove",amount:5.6,reason:"استهلاك سابق تجريبي موثق"});
  command("expense.pay",salaryId,{amount:600,period:"2026-10",paidAt:"2026-10-21",expectedRemaining:1800});
  command("expense.pay",vetId,{amount:100,period:"2026-10",paidAt:"2026-10-21",expectedRemaining:300});
  for(const [horseId,amount] of [["overdue",250],["prepaid",1000]] as const) {
    command("income.pay",horseId,{amount,paymentType:"partial",paidAt:"2026-10-21",method:"bank",periods:[],expectedRevision:accountRevision(s,s.horses.find(h=>h.id===horseId)!)});
  }
  if(new URLSearchParams(location.search).get("incomplete") === "1") {
    // Historical recurring bill with no saved September basis: the UI must
    // label its cash forecast as incomplete even when the card is collapsed.
    s.expenses.find(expense=>expense.id===salaryId)!.startMonth="2026-09";
  }
  if (new URLSearchParams(location.search).has("review")) {
    s.mealTypes.push({id:"unpriced", name:"صنف بلا سعر", unit:"كجم", currentStock:2, pricePerUnit:0});
    s.expenses.push({id:"review-expense", name:"مصروف للمراجعة", cost:-1, frequency:"once", incurredAt:"2026-10-21", horseIds:[]});
  }
  if (new URLSearchParams(location.search).has("clean")) s = emptyState();
  if (new URLSearchParams(location.search).get("role") === "employee") a.role = "employee";
}
type StartupProgress = { stage: "session" | "access" | "data" | "maintenance" | "ready"; completed: number; total: number };
export type StableMembership = { id: string; name: string; role: string };
export type StableSession = { membershipsReady?: boolean; list: StableMembership[]; current: string | null; email: string; uid?: string; name?: string };
let emit: (s: State, a: Actor | null, error?: string, phase?: import("../../src/auth-recovery").AuthPhase, progress?: StartupProgress, stables?: StableSession) => void = () => {};
// بوابة الإسطبل في بيانات الفحص: stable-create (حساب بلا إسطبل) و stable-pick (حساب في إسطبلين ببيانات مختلفة).
const stableScenario = new URLSearchParams(location.search).get("scenario") || "";
const qaStables: StableMembership[] = stableScenario === "stable-pick"
  ? [{ id: "qa_stable_a", name: "إسطبل الريان", role: "admin" }, { id: "qa_stable_b", name: "مربط الفهد", role: "admin" }]
  : [];
let qaCurrentStable: string | null = null;
const qaStableCalls: (string | null)[][] = [];
const qaSession = (): StableSession => ({ membershipsReady: true, list: [...qaStables], current: qaCurrentStable, uid: "qa", email: "qa@example.test" });
const qaStableState = (id: string): State => {
  const stable = qaStables.find(x => x.id === id)!;
  const manager = {...s.users[0], disabled:false, membershipApproved:true};
  const recipients = stableScenario === "stable-pick" ? [
    { id:"active_" + id, displayName:"عضو " + stable.name, role:"owner", disabled:false, membershipApproved:true },
    { id:"off", displayName:"عضو معطّل", role:"employee", disabled:true, membershipApproved:true },
    { id:"pending", displayName:"عضو معلّق", role:"viewer", disabled:false, membershipApproved:false },
  ] : [];
  if (id === "qa_stable_a") return { ...s, users: [manager, ...recipients], settings: [{ id: "main", stableName: stable.name }] };
  return { ...emptyState(), settings: [{ id: "main", stableName: stable.name }],
    owners: new URLSearchParams(location.search).has("inviteOwner") ? [{id:"invite-owner",displayName:"مالك خيل التجربة",linkedUserId:"account-owner"}] : [],
    users: [manager, ...recipients],
    horses: id === "qa_stable_b" ? [{ id: "other", name: "خيل المربط الآخر", ownerId: "qa", ownerName: "الإسطبل", entryDate: "2026-10-01", status: "private", boardingFee: 0, feeding: [] }] : [] };
};
(window as any).__stableQA = () => ({ calls: qaStableCalls.map(c => [...c]), current: qaCurrentStable, list: [...qaStables] });
// إسطبلي: حساب له إسطبل واحد (stable-one): «إسطبلاتي وإنشاء إسطبل جديد» يجب أن يفتح الشاشة لا الإسطبل نفسه.
if (stableScenario === "stable-one") qaStables.push({ id: "qa_stable_a", name: "إسطبل الريان", role: "visitor" });
export function selectStable(id: string | null) {
  qaStableCalls.push(["select", id]);
  qaCurrentStable = id;
  // إسطبلي: عند طلب قائمة الإسطبلات يختفي المعرّف إلى أن يكتمل التحقق من الحساب نفسه.
  if (!id && stableScenario === "stable-pick") {
    emit(emptyState(), null, undefined, "restoring", undefined, { ...qaSession(), uid: "", list: [], membershipsReady: false });
    setTimeout(() => emit(emptyState(), null, undefined, "choosing", undefined, qaSession()), 40);
    return;
  }
  // مثل الخدمة الحقيقية: تُمسح الحالة أولاً، ثم تُحمَّل بيانات الإسطبل المختار وحده.
  emit(emptyState(), null, undefined, id ? "restoring" : "choosing", undefined, qaSession());
  if (id) setTimeout(() => emit(qaStableState(id), a, undefined, "ready", undefined, qaSession()), 30);
}
export async function createStable(name: string, details: { city?: string; district?: string; logo?: string; description?: string; mapUrl?: string } = {}) {
  qaStableCalls.push(["create", name]);
  // إسطبلي (المرحلة ٣): المدينة والحي والشعار تُسجَّل للفحص في قائمة مستقلة.
  (window as any).__stableDetailsQA = [...((window as any).__stableDetailsQA || []), { name, city: details.city || "", district: details.district || "", logo: details.logo ? details.logo.slice(0, 22) : "", description: details.description || "", mapUrl: details.mapUrl || "" }];
  if (name === "اسم مرفوض") throw new Error("وصلت إلى الحد: ثلاثة إسطبلات لكل حساب");
  const id = "qa_stable_new_" + (qaStables.length + 1);
  qaStables.push({ id, name, role: "admin" });
  selectStable(id);
  return id;
}
if(new URLSearchParams(location.search).get('scenario')==='fifo') {
  s=emptyState();s.settings=[{id:'main',stableName:'إسطبلي · فحص الدفعات'}];
  s.mealTypes=[{id:'feed',name:'شعير تجريبي',unit:'كجم',feedingUnit:'كجم',feedingUnitsPerPurchaseUnit:1,pricePerUnit:0,currentStock:0,minThreshold:1}];
  s.horses=[{id:'horse',name:'خيل اختبار الدفعات',status:'private',entryDate:'2026-10-16',feeding:[{mealTypeId:'feed',quantity:5,frequency:'daily'}]}];
  s=applyCommand(s,a,{action:'stock.purchase',id:'feed',requestId:'fifo_old_purchase',data:{amount:10,total:100,paidAt:'2026-10-01',method:'cash'}},'2026-10-01T12:00:00Z');
  s=applyCommand(s,a,{action:'stock.move',id:'feed',requestId:'fifo_old_consumption',data:{type:'remove',amount:7,reason:'صرف سابق موثق تجريبي'}},'2026-10-02T12:00:00Z');
  s.mealTypes[0].autoFeedingFrom='2026-10-16';s.mealTypes[0].autoFeedingThrough='2026-10-15';
  (window as any).__fifoQAConsume=()=>{s=consumeScheduledFeeding(s,'2026-10-16','2026-10-17T00:00:00Z');emit(s,a);};
}
export function retryLoginSession() { emit(s,a,undefined,"ready"); }
if(["owner-alerts","tour-owner"].includes(new URLSearchParams(location.search).get("scenario")||"")){
  a.uid="owner";a.ownerRecordId="owner";a.role="owner";a.displayName="مالك تجريبي";
}
if(new URLSearchParams(location.search).get("scenario")==="feedback-employee")a.role="employee";
if(new URLSearchParams(location.search).get("scenario")==="services"){
  // Isolated QA fixture: catalogue, one owner's horse and one booking, at the current time.
  const now=new Date().toISOString(),boss:Actor={uid:"qa",role:"admin",displayName:"مدير تجريبي"};
  let n=0;const run=(action:string,data:any,id?:string,who:Actor=boss)=>{s=applyCommand(s,who,{action,id,data,requestId:"qa_services_"+(++n)},now);};
  s.owners=[...s.owners,{id:"qa_owner",displayName:"مالك تجريبي"}];
  s.horses=[...s.horses,{id:"qa_horse",name:"نجمة",ownerId:"qa_owner",ownerName:"مالك تجريبي",status:"boarding",entryDate:"2026-09-01",dueDate:"2026-09-01",paymentTiming:"start",boardingFee:1500,feeding:[]}];
  run("service.save",{price:1500,description:"إقامة الخيل في الإسطبل"},"boarding");
  run("service.save",{kind:"horse",name:"التمشية الآلية (Walker)",description:"تمشية على جهاز التمشية الآلي",billing:"per_use",unit:"session",price:300,inRegistration:true},"walker");
  run("service.save",{kind:"horse",name:"المسبح",billing:"monthly",price:400,inRegistration:true},"pool");
  run("service.save",{kind:"booking",name:"ركوب الخيل",description:"جلسة ركوب في ساحة الإسطبل",visitorPrice:150,ownerFree:true,ownerPrice:0,duration:60,breakMinutes:0,days:[0,1,2,3,4,5,6],from:"16:00",to:"21:00",capacity:3,policy:{freeHours:12,noShow:"full",percent:0}},"ride");
  run("horse.services.save",{services:[{serviceId:"walker",price:250},{serviceId:"pool",price:350}]},"qa_horse");
  // إسطبلي (الجولة ٢٧): بيانات لقطات «جهّز إسطبلك» و«رصيد سابق» وموعد الاستحقاق في الطلب والعرض (dl/r27-shots وmobile-design-check).
  const r27 = new URLSearchParams(location.search);
  if (r27.has("r27")) {
    const timing = r27.get("dueTiming"), month = now.slice(0, 7);
    const ownerActor: Actor = { uid: "qa_owner_user", role: "owner", displayName: "مالك تجريبي", ownerRecordId: "qa_owner" };
    // طلب قُدّم قبل تجهيز الإسطبل، فلا موعد فيه.
    if (r27.has("oldRequest")) run("request.create", { horseName: "صقر", age: "5", requestType: "boarding", services: [] }, undefined, ownerActor);
    if (timing) run("stable.setup", { boardingDueTiming: timing, boardingBasis: "full_month", ...(r27.get("accountingStart") ? { accountingStartMonth: r27.get("accountingStart") } : {}) });
    if (r27.has("opening")) run("horse.save", { name: "ريح", ownerId: "qa_owner", status: "boarding", entryDate: "2024-11-15", dueDate: month + "-01",
      boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], openingAmount: "2500.75" });
    // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» مفتوح من مالك «نجمة» (موعدها أول كل شهر) لشاشة مالك الإسطبل.
    // إسطبلي (الجولة ٣٠): لقطات dl/r30-shots: شهران سابقان مقفلان بلا «سهم»، ثم «سهم» يبدأ احتسابه من أولهما فتظهر رسومهما في دخل
    // الشهر الحالي «رسوم إيواء عن أشهر سابقة» (ق-1)، و«المسبح» على «نجمة» موقوف عشرة أيام بخصم أيام الإيقاف (م٧-١).
    if (r27.has("r30")) {
      const back = (k: number) => { const d = new Date(now); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - k); return d.toISOString().slice(0, 7); };
      const summary = (m: string) => ({ month: m, reportVersion: 2, revenue: 0, expected: 0, services: 0, other: 0, total: 0, collected: 0, paid: 0, cashBalance: 0,
        outstanding: 0, horses: [], consumption: { feed: 0, manual: 0, countDifference: 0, horseFeed: 0, horseSupply: 0, horseCents: {}, byHorse: {}, incomplete: false } });
      s.financialPeriods = [...s.financialPeriods.filter((p) => p.id !== back(2) && p.id !== back(1)),
        { id: back(2), closed: true, summary: summary(back(2)) }, { id: back(1), closed: true, summary: summary(back(1)) }];
      run("horse.save", { name: "سهم", ownerId: "qa_owner", status: "boarding", entryDate: back(2) + "-01", dueDate: back(2) + "-01",
        boardingFee: 1200, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
      const day = now.slice(0, 10), plus = (n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
      run("horse.service.pause", { serviceId: "pool", from: day, to: plus(9), reason: "علاج", feeRule: "deduct" }, "qa_horse");
    }
    if (r27.has("timingRequest")) run("timing.change.request", { timing: "end", note: "أفضّل الدفع آخر الشهر" }, "qa_horse", ownerActor);
    if (r27.has("offer")) {
      run("request.create", { horseName: "غيمة", age: "6", requestType: "boarding", services: [], ...(timing === "owner_choice" ? { paymentTiming: "start" } : {}) }, undefined, ownerActor);
      run("request.review", { status: "awaiting_owner_approval", boardingFee: 1500, services: [] }, s.registrationRequests.at(-1)!.id);
    }
  }
  if (new URLSearchParams(location.search).has("ownerLedger")) {
    const horse = s.horses.find(h => h.id === "qa_horse")!;
    horse.serviceCharges = [{id:"booking_no_show_sample", name:"رسوم عدم حضور", amount:16.67, date:"2026-10-12"}];
    s.expenses.push({id:"owner_vet", name:"زيارة بيطرية", frequency:"once", incurredAt:"2026-10-10", allocations:{qa_horse:99.99}});
    s.horses.push({id:"qa_paid",name:"خيل مسدد",ownerId:horse.ownerId,ownerName:horse.ownerName,
      status:"boarding",dueDate:"2026-11-01",entryDate:"2026-11-01",boardingFee:212.46,feeding:[]});
    // إسطبلي (D-025): البطاقة حتى نهاية الشهر، فالخيل «المسدد» يسدد مستحق نوفمبر بأمر الدفع الحقيقي، وإلا ظهر عليه «مستحق نوفمبر».
    const paid = s.horses.find(h => h.id === "qa_paid")!;
    run("income.pay", { amount: 212.46, paidAt: now.slice(0, 10), paymentType: "arrears", periods: ["2026-11"], method: "cash",
      expectedRevision: accountRevision(s, paid) }, "qa_paid");
  }
  if(new URLSearchParams(location.search).has("serviceDay")){
    const day=businessDay(now), schedule={mode:"confirm" as const,days:[new Date(day+"T12:00:00Z").getUTCDay()],time:"08:00"};
    const horse=s.horses.find(h=>h.id==="qa_horse")!;
    Object.assign(horse.services.find((x:any)=>x.serviceId==="walker"),agreedSchedule(schedule,day+"T00:00:00Z"));
    recordDueServices(s,now);
    run("service.save",{kind:"horse",name:"خدمة اختبار إضافية",billing:"per_use",unit:"session",price:125.5,inRegistration:true},"service_qa_extra");
  }
  // إسطبلي (الجولة السابعة، 74 و78 و92): طلب بقائمة الانتظار، وموعد أُلغي بإيقاف خدمته، ومالك ثانٍ لنقل «نجمة» إليه.
  if(new URLSearchParams(location.search).has("round7")){
    const day=new Date(Date.parse(now)+2*86400000).toISOString().slice(0,10);
    s.owners=[...s.owners,{id:"qa_next",displayName:"سعد التجربة"}];
    s.registrationRequests=[...s.registrationRequests,{id:"qa_wait",horseName:"ياقوت",ownerId:"qa_owner_user",ownerRecordId:"qa_owner",ownerName:"مالك تجريبي",age:"6",
      requestType:"boarding",status:"rejected",waitlist:true,services:[],createdAt:now}];
    s.bookings=[...s.bookings,{id:"qa_stopped",who:"owner",ownerId:"qa_owner",horseId:"qa_horse",horseName:"نجمة",serviceId:"ride",serviceName:"جولة في الإسطبل",date:day,time:"17:00",duration:60,
      price:0,charged:0,status:"cancelled",serviceStopped:true,createdAt:now,history:[]}];
  }
  const role=new URLSearchParams(location.search).get("role");
  if(role==="owner"){a.uid="qa_owner_user";a.ownerRecordId="qa_owner";a.role="owner";a.displayName="مالك تجريبي";}
  if(role==="employee") a.role="employee";
  if(role==="viewer"){a.role="viewer"; a.ownerRecordId="qa_owner";}
  if(new URLSearchParams(location.search).has("helpShots")) {
    if(role==="admin") a.displayName="مالك الإسطبل";
    if(role==="employee") a.displayName="الموظف";
    if(role==="viewer") a.displayName="وكيل المالك";
  }
  if(role==="visitor"){a.uid="qa_visitor";a.role="visitor";a.displayName="سارة";}
  // إسطبلي: مالك كان زائراً — له زيارة قائمة حجزها كزائر، وحساب زائر عليه رسوم إلغاء متأخر غير مسددة.
  if(role==="promoted"){
    a.uid="qa_promoted";a.ownerRecordId=undefined;a.role="owner";a.displayName="سارة";
    const visitDay=new Date(Date.now()+3*86400000+3*3600000).toISOString().slice(0,10);
    s.bookings=[...s.bookings,{id:"qa_visit",who:"visitor",visitorId:"qa_promoted",visitorName:"سارة",serviceId:"ride",serviceName:"ركوب الخيل",date:visitDay,time:"17:00",duration:60,
      price:150,policy:{freeHours:12,noShow:"full",percent:0,text:"الإلغاء مجاني قبل الموعد بـ 12 ساعة."},charged:0,status:"pending",createdAt:now,createdBy:"qa_promoted",history:[]}];
    s.bookingSlots=[...s.bookingSlots,{id:"ride_"+visitDay,serviceId:"ride",date:visitDay,counts:{"17:00":1}}];
    s.visitorAccounts=[...s.visitorAccounts,{id:"qa_promoted",visitorId:"qa_promoted",displayName:"سارة",phone:"",payments:[],createdAt:now,updatedAt:now,
      charges:[{id:"late_cancel_qa_old",bookingId:"qa_old",kind:"late_cancel",name:"رسوم إلغاء متأخر: ركوب الخيل",amount:150,date:now.slice(0,10),createdAt:now}]}];
  }
}
// إسطبلي (T-141): إسطبل مثال كامل للتصميم والصور (demo-state.ts).
if(new URLSearchParams(location.search).get("scenario")==="demo"){s=demoState();Object.assign(a,DEMO_ACTORS[new URLSearchParams(location.search).get("role")||"admin"]||DEMO_ACTORS.admin);
  // إسطبلي (D-130): deputy=1 يفتح العرض بنائب مالك الإسطبل.
  if(new URLSearchParams(location.search).get("deputy")==="1")s.users[0].primary=false;
  a.primary=a.role==="admin" && s.users[0].primary===true;
  onQaSwitches(()=>{a.switches=qaMemberSwitches(a);emit(s,a);});}
// إسطبلي: صور التعليمات (scripts/help-shots.cjs) يراها المستخدم، فلا تحمل أسماء الفحص («إسطبل الفحص»، «خيل تجريبي»، «مالك تجريبي»)
// ولا بيانات عربية داخل واجهة إنجليزية. في وضع helpShots وحده تُستبدل قيم البيانات المطابقة تمامًا بأسماء عرض بلغة الواجهة؛
// المعرّفات لا تتغير، وبقية الفحوص لا تمر من هنا.
const HELP_SHOT_NAMES: Record<"ar" | "en", Record<string, string>> = {
  ar: { "إسطبل الفحص": "إسطبل الريان", "خيل تجريبي": "برق", "خيل ملك الإسطبل تجريبي": "ريم", "مالك تجريبي": "فهد", "راتب العامل": "رواتب العمال",
    "خدمة اختبار إضافية": "خدمة إضافية" },
  en: { "إسطبل الفحص": "Al Rayyan Stable", "خيل تجريبي": "Barq", "خيل ملك الإسطبل تجريبي": "Reem", "نجمة": "Najmah", "مالك تجريبي": "Fahad",
    "الإسطبل": "The stable", "راتب العامل": "Grooms' salaries", "مركزات": "Concentrate feed", "كيس 40 كجم": "40 kg bag",
    "التمشية الآلية (Walker)": "Horse walker", "تمشية على جهاز التمشية الآلي": "Exercise on the horse walker", "المسبح": "Pool",
    "ركوب الخيل": "Horse riding", "جلسة ركوب في ساحة الإسطبل": "A riding session in the stable arena", "إقامة الخيل في الإسطبل": "Boarding at the stable",
    "مالك الإسطبل": "Khalid", "الموظف": "Saad", "وكيل المالك": "Omar", "سارة": "Sarah", "خدمة اختبار إضافية": "Extra service" },
};
function helpShotsData() {
  const language = (localStorage.getItem("stables.language") || navigator.language).startsWith("en") ? "en" : "ar";
  const names = HELP_SHOT_NAMES[language];
  const swap = (value: any): any => typeof value === "string" ? (names[value] ?? value)
    : Array.isArray(value) ? value.map(swap)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swap(item)])) : value;
  s = swap(s);
  a.displayName = swap(a.displayName);
}
let lostReceiptAcknowledgement = false;
export const inspectQA = () => structuredClone(s);
export const languageFixture = () => ({state:inspectQA(),actor:a,stables:qaStables});
(window as any).__stablesQA = inspectQA;
// إسطبلي: بديل الخادم للبيانات التجريبية: علامة الشريط في الإعدادات كما يكتبها الخادم.
(window as any).__sampleQA = (on: boolean) => { s = { ...s, settings: [{ ...(s.settings[0] || { id: "main" }), sampleData: on }] }; emit(s, a); };
export function connect(fn: typeof emit) {
  emit = fn;
  const scenario=new URLSearchParams(location.search).get("scenario");
  if(scenario === "startup") {
    const params = new URLSearchParams(location.search);
    if (params.get("emptyOwner") === "1") { a.uid = "empty"; a.role = "owner"; a.displayName = "مالك تجريبي"; s = emptyState(); }
    const qa = (window as any).__startupQA;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (parameter: string, fallback: number, work: () => void) => {
      const requested = Number(params.get(parameter) ?? fallback);
      timers.push(setTimeout(work, Math.max(0, Number.isFinite(requested) ? requested : fallback)));
    };
    const mark = (name: string) => { if(qa) qa.timings[name] = performance.now(); };
    if (params.get("earlyHorse") === "1") {
      (window as any).__startupExpectedHorseFinance = () => horseFinance(s, s.horses[0], businessDay(new Date().toISOString()).slice(0, 7));
      (window as any).__startupChangePrice = () => {
        // إسطبلي: تكلفة علف الخيل صارت من الصرف المسجل بقيمة دفعاته، فلا يغيّرها سعر الصنف الحالي؛ نغيّر مصروفًا موزعًا على الخيل بدلًا منه.
        s = { ...s, expenses: s.expenses.map(expense => ({ ...expense, cost: Number(expense.cost) * 2 })) };
        fn(s, { ...a, dataReady: true }, undefined, "ready", { stage: "ready", completed: 5, total: 5 });
      };
    }
    mark("serviceStarted");
    fn(emptyState(), null, undefined, "restoring", {stage:"session", completed:0, total:5});
    after("authDelay", 120, () => {
      const failure = params.get("authFailure");
      if(failure === "waiting" || failure === "blocked") {
        mark("authFailure");
        fn(emptyState(), null, failure === "waiting" ? "تعذر الاتصال التجريبي" : "تعذر التحقق من عضوية الحساب التجريبي", failure, {stage:"access", completed:1, total:5});
        return;
      }
      mark("authReady");
      if (params.get("earlyHorse") === "1") {
        mark("earlyHorse");
        fn({ ...emptyState(), horses: s.horses }, { ...a, dataReady: false }, undefined, "ready", { stage: "data", completed: 2, total: 5 });
      } else fn(emptyState(), {...a, dataReady:false}, undefined, "ready", {stage:"data", completed:2, total:5});
    });
    if(!params.get("authFailure")) {
      after("dataDelay", 280, () => {
        mark("dataArrived");
        fn(s, {...a, dataReady:false}, undefined, "ready", {stage:"maintenance", completed:4, total:5});
      });
      after("readyDelay", 420, () => {
        mark("financialReady");
        fn(s, {...a, dataReady:true}, undefined, "ready", {stage:"ready", completed:5, total:5});
      });
    }
    return () => { timers.forEach(clearTimeout); emit = () => {}; };
  }
  if(scenario==="stable-create"||scenario==="stable-pick"||scenario==="stable-one"){
    // دخل بحسابه ولم يُفتح إسطبل بعد.
    fn(emptyState(),null,undefined,"choosing",undefined,qaSession());
    return ()=>{emit=()=>{};};
  }
  if (scenario === "layer-memberships") {
    const update = (list: StableMembership[], disabledStableIds: string[] = [], membershipsReady = true) => {
      (window as any).__reportIndex = list;
      const session = { ...qaSession(), uid:"qa", list, disabledStableIds, membershipsReady };
      fn(emptyState(), null, undefined, "choosing", undefined, session);
    };
    (window as any).__reportMemberships = update;
    update([], [], false);
    return () => { emit = () => {}; };
  }
  if(scenario==="layer-account"){
    // إسطبلي (المرحلة ٣): دخل بحسابه ولا إسطبل له (لشاشات ما قبل الدخول التي تحتاج حساباً).
    fn(emptyState(),null,undefined,"choosing",undefined,{...qaSession(),uid:"qa"});
    return ()=>{emit=()=>{};};
  }
  // إسطبلي: guest-directory-empty و guest-directory-error زائر لم يدخل، والدليل العام فارغ أو متعذر (فحص الصفحة الرئيسية للحاسب).
  if(scenario==="tour-guest"||scenario==="guest-directory-empty"||scenario==="guest-directory-error"){
    // A visitor who just installed the app and has not signed in.
    fn(emptyState(),null,undefined,"signed-out");
    return ()=>{emit=()=>{};};
  }
  if(scenario==="restoring-session"||scenario==="waiting-session"){
    fn(emptyState(),null,scenario==="waiting-session"?"تعذر الاتصال التجريبي":undefined,scenario==="waiting-session"?"waiting":"restoring");
    return ()=>{emit=()=>{};};
  }
  // إسطبلي: page-live-whatsapp: مدير داخل إسطبل مختار (لوحة «الصفحة العامة» تحتاج إسطبلاً مفتوحاً).
  if (scenario === "demo") {
    qaCurrentStable = "qa_stable_a";
    qaStables.push({id:qaCurrentStable, name:s.settings[0].stableName, role:a.role});
    // صور الخيل في التطبيق data: كما يحفظها، وما يراه كل عضو من بيانات الإسطبل كما يصله من الخادم.
    const picture=async(h:any)=>{if(/^\//.test(h.photoURL||"")){const file=await(await fetch(h.photoURL)).blob();h.photoURL=await new Promise(done=>{const r=new FileReader();r.onload=()=>done(r.result);r.readAsDataURL(file);});}};
    // تحديث بعد أمر يصل بالجلسة نفسها كما في الخدمة؛ بلا جلسة كان التطبيق يعود إلى الرئيسية ويغلق النموذج المفتوح.
    emit=(state,actor,...rest)=>fn(actor?visibleState(state,actor):state,actor,...((rest.length||!actor?rest:[undefined,"ready",undefined,{...qaSession(),uid:actor.uid}]) as typeof rest));
    void Promise.all(s.horses.map(picture)).then(()=>emit(s,a,undefined,"ready",undefined,{...qaSession(),uid:a.uid}));
    return () => { emit = () => {}; };
  }
  if (scenario === "services" && new URLSearchParams(location.search).get("audit") === "1") {
    qaCurrentStable = "qa_stable_a";
    // إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): stableName يغيّر اسم الإسطبل (اسم طويل يُختصر في الرأس على الجوال).
    s.settings[0].stableName = new URLSearchParams(location.search).get("stableName") || "إسطبل الفحص";
    if (new URLSearchParams(location.search).has("helpShots")) helpShotsData();
    qaStables.push({id:qaCurrentStable, name:s.settings[0].stableName, role:a.role});
    fn(s,a,undefined,"ready",undefined,{...qaSession(),uid:a.uid});
    return () => { emit = () => {}; };
  }
  if (scenario === "page-live-whatsapp") { qaStables.push({ id: "qa_stable_a", name: "إسطبل الريان", role: "admin" }); qaCurrentStable = "qa_stable_a"; fn(s, a, undefined, "ready", undefined, qaSession()); return () => { emit = () => {}; }; }
  fn(s, a);
  return () => {
    emit = () => {};
  };
}
export async function execute(c: any) {
  // إسطبلي: نسخة الشروط التي وافق عليها المستخدم تُسجَّل للفحص.
  (window as any).__termsQA = [...((window as any).__termsQA || []), [c.action, c.data?.termsVersion ?? null]];
  s = applyCommand(
    s,
    a,
    { ...c, requestId: c.requestId || crypto.randomUUID() },
    ["inventory-plan","follow-up","services","demo"].includes(new URLSearchParams(location.search).get("scenario") || "")
      ? new Date().toISOString() : "2026-10-16T12:00:00Z",
  );
  // publishDelay يحاكي تأخر وصول بيانات العملية من الخادم بعد نجاحها (ثوانٍ أحيانًا في الإنتاج).
  const delay = Number(new URLSearchParams(location.search).get("publishDelay") || 0);
  const next = s;
  if (delay > 0) setTimeout(() => emit(next, a), delay);
  else emit(s, a);
  if (
    new URLSearchParams(location.search).get("scenario") ===
      "ambiguous-receipt" &&
    c.action === "income.pay" &&
    !lostReceiptAcknowledgement
  ) {
    lostReceiptAcknowledgement = true;
    throw new Error("انقطع تأكيد الشبكة التجريبي بعد حفظ السند");
  }
}
export async function login() {
  qaAuthLog.push(["google"]);
  emit(s, a);
}
export async function logout() {
  qaAuthLog.push(["logout"]);
  qaAccount = null; qaSentAt = 0;
  emit(emptyState(), null);
}
// إسطبلي: الدخول بالبريد وكلمة المرور في بيانات الفحص: حسابات في الذاكرة فقط، بنفس رموز أخطاء Firebase ونفس مهلة إعادة الإرسال.
// الحساب الذي لم يؤكَّد بريده يقف عند شاشة التأكيد (unverified)، والمؤكَّد يصل لبوابة الإسطبل (choosing) بلا إسطبل.
import { NOT_VERIFIED_YET_TEXT, resendWaitSeconds } from "../../src/account-auth";
const qaAccounts = new Map<string, { name: string; password: string; verified: boolean }>([
  ["member@example.test", { name: "عضو قائم", password: "correct-horse-1", verified: true }],
  ["pending@example.test", { name: "حساب لم يؤكَّد", password: "pending-pass-1", verified: false }],
]);
let qaAccount: string | null = null, qaSentAt = 0;
const qaAuthLog: string[][] = [];
const authFailure = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
(window as any).__authQA = {
  log: () => qaAuthLog.map(entry => [...entry]),
  /** كأن صاحب البريد فتح رابط التأكيد في بريده. */
  verify: (email: string) => { qaAccounts.get(email)!.verified = true; },
  /** كأن مهلة إعادة الإرسال انقضت. */
  elapse: () => { qaSentAt = qaSentAt ? qaSentAt - 61000 : 0; },
};
function enterAccount(email: string) {
  qaAccount = email;
  const account = qaAccounts.get(email)!;
  emit(emptyState(), null, undefined, account.verified ? "choosing" : "unverified", undefined, { membershipsReady:true, list: [], current: null, email, uid: "qa-password", name: account.name });
}
export async function loginWithPassword(email: string, password: string) {
  qaAuthLog.push(["password", email]);
  if (password === "offline") throw authFailure("auth/network-request-failed");
  if (password === "too-many") throw authFailure("auth/too-many-requests");
  const account = qaAccounts.get(email.trim());
  if (!account || account.password !== password) throw authFailure("auth/invalid-credential");
  enterAccount(email.trim());
}
export async function registerWithPassword(name: string, email: string, password: string) {
  qaAuthLog.push(["register", name.trim(), email.trim()]);
  if (qaAccounts.has(email.trim())) throw authFailure("auth/email-already-in-use");
  qaAccounts.set(email.trim(), { name: name.trim(), password, verified: false });
  qaSentAt = Date.now();
  enterAccount(email.trim());
}
export async function requestPasswordReset(email: string) {
  // مثل الخدمة الحقيقية: الرد واحد سواء كان للبريد حساب أم لا.
  qaAuthLog.push(["reset", email.trim()]);
}
export async function confirmEmailVerified() {
  qaAuthLog.push(["confirm", qaAccount || ""]);
  if (!qaAccount || !qaAccounts.get(qaAccount)!.verified) throw Object.assign(new Error(NOT_VERIFIED_YET_TEXT), { code: "account/email-not-verified" });
  enterAccount(qaAccount);
}
export async function resendVerification() {
  const wait = resendWaitSeconds(qaSentAt, Date.now());
  if (wait) throw new Error(`انتظر ${wait} ثانية ثم أعد الإرسال`);
  qaAuthLog.push(["resend", qaAccount || ""]);
  qaSentAt = Date.now();
}
export const verificationWaitSeconds = () => resendWaitSeconds(qaSentAt, Date.now());
export async function member() {
  throw new Error("الفحص محلي ولا يرسل دعوات");
}
// إسطبلي: نفس تحويل الأخطاء التقنية في التطبيق الحقيقي.
export { errorText } from "../../src/error-text";

// العرض التجريبي غير مفعّل في بيانات الفحص المحلية.
export const demoMode = false;
// الدخول بالبصمة لتطبيق أندرويد فقط: لا شيء منه في فحوص الواجهة (متصفح).
export async function biometricLogin() {}
export async function forgetDeviceLogin() {}
export const deviceLoginAccount = () => null;
export const biometricLoginEnabled = () => false;
export async function setBiometricLogin(_on: boolean) {}
export async function simulateSessionExpiry() {}
export async function loginDemo(_account: unknown) {}
