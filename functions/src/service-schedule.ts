import {ensure,type Row,type State} from "./domain";
import {accountingStart} from "./accounting-boundary";
import {refreshAccountBalance} from "./accounts";
import {businessDay} from "./dates";
import {horsePresentOn} from "./feeding";
import {addDays,DAY_NAMES,MAX_SERVICE_CHARGES,slotStart,subscriptionPrice,validTime,weekday} from "./services";
import {pausedOn} from "./service-pause";
import {settledMonth} from "./periods";
import {jsonBytes,packStored} from "./stored-pack";

export type Schedule={mode:"auto"|"confirm";days:number[];time:string};
export function readSchedule(input:any):Schedule|null {
  if(!input)return null;
  ensure(["auto","confirm"].includes(input.mode) && validTime(input.time) && Array.isArray(input.days)
    && input.days.length>0 && input.days.length<=7 && input.days.every((d:unknown)=>Number.isInteger(d) && Number(d)>=0 && Number(d)<=6),"اختر أيام الخدمة وموعدها وطريقة متابعتها");
  return {mode:input.mode,days:[...new Set<number>(input.days)].sort((a,b)=>a-b),time:input.time};
}
/* إسطبلي (D-142، نص أمجد ٢٧ نوفمبر): «خدمة محسوبه بعدد معين بالشهر اذا خرج بعد مرتين يدفع حقها... قيمتها 100 واختار المالك يبغاها 3 مرات». */
/** أكثر عدد يُختار في الشهر. كل يوم خدمة يأتي أربع مرات على الأقل في أي شهر، فالعدد المختار ممكن دائمًا. خدمة بلا جدول: حتى 30. */
export const maxTimes=(schedule?:{days:number[]}|null)=>schedule ? schedule.days.length*4 : 30;
/** عدد المرات في الشهر كما أُرسل، أو `undefined`: كل مواعيد الجدول (أو حسب الحاجة لخدمة بلا جدول). */
export function readTimes(value:unknown):number|undefined{
  if(value===undefined || value===null || value==="")return undefined;
  const n=Number(value);
  ensure(Number.isInteger(n) && n>=1 && n<=30,"اختر عدد المرات في الشهر");
  return n;
}
/** جدول خيل واحد: طريقة الخدمة ووقتها، وأيام هذا الخيل (`days`) من أيام الخدمة وحدها (`allowed`)، فلا يزيد من يوافق أيامًا لم يرها مالك الخيل، وتكفي عدد مراته. */
export function horseSchedule(schedule:Schedule|null|undefined,days?:unknown,times?:number,allowed?:number[]):Schedule|null{
  const base=readSchedule(schedule);
  if(!base)return null;
  const own=days===undefined ? base : readSchedule({...base,days})!;
  ensure(days===undefined || own.days.every(d=>(allowed||base.days).includes(d)),"اختر أيام هذا الخيل من أيام الخدمة");
  ensure(!times || maxTimes(own)>=times,"الأيام المختارة لا تكفي عدد المرات؛ اختر أيامًا أكثر");
  return own;
}
/** أيام مقترحة لعدد المرات: يوم في الأسبوع لكل أربع مرات، موزّعة على أيام الخدمة (3 مرات = يوم واحد، فلا تتجمع في أول أسبوع). */
export function suggestedDays(days:number[],times?:number){
  if(!times)return days;
  const need=Math.min(days.length,Math.ceil(times/4));
  return Array.from({length:need},(_,i)=>days[Math.floor(i*days.length/need)]);
}
/** العدد المتفق عليه لاشتراك الخيل في شهر، أو 0 (بلا عدد). `timesHistory` كتاريخ السعر: عدد جديد يسري من شهره، فلا يغيّر حد شهر قبله. وهو خارج `schedule`،
 *  فإيقاف الخدمة من الدليل ثم إعادتها لا يمحوه. */
export const agreedTimes=(entry:Record<string,any>|undefined,month:string)=>Number(((entry?.timesHistory||[]) as {month:string;times:number}[]).filter(x=>x.month<=month).at(-1)?.times||0);
export function agreeTimes(entry:Row,month:string,times?:number){
  const before=((entry.timesHistory||[]) as {month:string;times:number}[]).filter(x=>x.month<month);
  if(Number(before.at(-1)?.times||0)!==(times||0))before.push({month,times:times||0});
  if(before.length)entry.timesHistory=before;else delete entry.timesHistory;
}
/** إسطبلي (D-012، قرار أمجد ٢١ ديسمبر): كل خدمة بالمرة عند مالك الخيل مكتوب عندها: «تنحسب حسب الجدول» (موعد آلي) أو «بعد التأكيد»
 * (موعد بتأكيد الفريق، أو بلا موعد فتنحسب لما يسجّلها الفريق). الخدمة الشهرية الثابتة ما لها طريقة تأكيد. */
export const chargeMode=(sub:Record<string,any>):"schedule"|"confirm"|null=>
  sub.billing!=="per_use"?null:sub.schedule?.mode==="auto"?"schedule":"confirm";
export const scheduleLabel=(s?:Schedule|null)=>s ? s.days.map(d=>DAY_NAMES[d]).join("، ")+" · "+s.time+" · "+
  (s.mode==="auto"?"تُحسب بمرور الموعد ما لم يُسجّل أنها لم تتم":"تُحسب بعد تأكيد الفريق") : "";
export function agreedSchedule(schedule:Schedule|null|undefined,instant:string){
  if(!schedule)return {};
  const today=businessDay(instant);
  return {schedule:{...schedule},nextServiceDay:slotStart(today,schedule.time)<Date.parse(instant)?addDays(today,1):today};
}

/** إسطبلي (العطل 41، D-012 وD-131): جدول اشتراك الخيل، مسار واحد للموافقة على الطلب وللإضافة من بطاقة الخيل: يُحتسب من أول موعد بعد `instant`
 *  (لا موعد مضى)، ولا يسبق تاريخ بدء الخدمة. كانت الإضافة من البطاقة تُحفظ بلا جدول فلا تُحتسب أبدًا. */
export function subscribeSchedule(entry:Row,schedule:Schedule|null|undefined,instant:string,start=""){
  delete entry.schedule;delete entry.nextServiceDay;delete entry.scheduleEndsAt;
  Object.assign(entry,agreedSchedule(readSchedule(schedule),instant));
  if(entry.nextServiceDay && start>entry.nextServiceDay)entry.nextServiceDay=start;
}
/** أول يوم يُسجَّل فيه موعد الخدمة لو اشترك الخيل فيها `instant`، لعرضه قبل الحفظ. */
export function firstServiceDay(schedule:Schedule,instant:string,start=""){
  let day=String(agreedSchedule(schedule,instant).nextServiceDay);
  if(start>day)day=start;
  while(!schedule.days.includes(weekday(day)))day=addDays(day,1);
  return day;
}
/** خدمة لها جدول واشتراك الخيل فيها بلا جدول سارٍ: أُضيفت قبل إصلاح العطل 41، أو أُوقفت الخدمة ثم أُعيدت، أو وُضع لها الجدول بعد الاشتراك. */
export const missingSchedule=(entry:Row,service?:Row)=>!!service?.schedule && service.active!==false && (!entry.schedule || !!entry.scheduleEndsAt);

/** تسجيل يدوي قائم للخدمة نفسها على الخيل في اليوم نفسه. */
const manualRecord=(horse:Row,serviceId:string,day:string)=>((horse.serviceCharges||[]) as Row[]).find(c=>c.source==="record" && !c.cancelled && c.serviceId===serviceId && businessDay(c.date)===day);
/** مرات الموعد التي حُسبت بالتسجيل اليدوي الذي يغطيه (صفر لو أُلغي ذلك التسجيل)؛ «تمت» على الموعد يحسب ما زاد عنها وحده. */
export const coveredQuantity=(horse:Row,record:Row)=>record.coveredBy ? Number(((horse.serviceCharges||[]) as Row[]).find(c=>c.id===record.coveredBy && !c.cancelled)?.quantity||0) : 0;

const sessionDay=(c:Row)=>businessDay(c.scheduledFor||c.date);
/** مرات موعد من عدد الشهر: ما يغطيه تسجيل يدوي يُعدّ في ذلك التسجيل، لا مرتين. */
const countedTimes=(horse:Row,c:Row,quantity=Number(c.quantity||1))=>Math.max(0,quantity-coveredQuantity(horse,c));
/** مرات الخدمة على الخيل في شهر: ما تم وما ينتظر التأكيد. «لم تتم» والملغى لا يُعدّان. والشهر شهر الموعد، ولو قُيّد بعده. */
export const monthTimes=(horse:Row,serviceId:string,month:string)=>((horse.serviceCharges||[]) as Row[])
  .filter(c=>["scheduled","record"].includes(c.source) && c.serviceId===serviceId && !c.cancelled && sessionDay(c).slice(0,7)===month)
  .reduce((n,c)=>n+countedTimes(horse,c),0);
/** ما بقي من عدد مرات الشهر (`Infinity` بلا عدد). قاعدة واحدة لتسجيل المواعيد، وتصحيحها، ورجوع الخيل، والشاشة. */
export const timesLeft=(horse:Row,serviceId:string,month:string)=>{
  const limit=agreedTimes(((horse.services||[]) as Row[]).find(e=>e.serviceId===serviceId),month);
  return limit ? Math.max(0,limit-monthTimes(horse,serviceId,month)) : Infinity;
};
/** أكثر كمية تقبلها «تمت» على موعد: ما بقي من العدد، ومعه مراته المحسوبة الآن. صفر: اكتمل العدد. */
export const maxDone=(horse:Row,record:Row)=>Math.min(100,coveredQuantity(horse,record)+(record.cancelled?0:countedTimes(horse,record))+timesLeft(horse,record.serviceId,sessionDay(record).slice(0,7)));
/** أكثر كمية يقبلها التسجيل اليدوي لخدمة: خدمة لها جدول واشتراك الخيل فيها بلا جدول تبقى على عدده. وخدمة بلا جدول يسجّل الفريق كل مرة منها. */
export const maxRecorded=(horse:Row,service:Row,month:string)=>service.schedule ? Math.min(100,timesLeft(horse,service.id,month)) : 100;

/** تُستدعى داخل معاملة الإسطبل. لكل خيل وخدمة ويوم سجل واحد، ويبقى تاريخ التنفيذ مستقلًا عن تاريخ القيد. */
/** سجل خيل لا يتسع لبند آخر: عدده، أو حجم وثيقته. والحد دون حد الحفظ بما يسع خمسين بندًا، فلا تُرفض مزامنة الإسطبل كله بسببه. */
const HORSE_ROOM=900_000;
export const historyFull=(horse:Row)=>{const n=(horse.serviceCharges||[]).length;return n>=MAX_SERVICE_CHARGES || (n>=1000 && jsonBytes(packStored("horses",horse))>=HORSE_ROOM);};
/** موعد حلّ ولم يُسجَّل لأن السجل اكتمل: تعديل الخدمة الآن يمحوه بلا أثر. بعد recordDueServices في الأمر نفسه. */
export const missedSession=(horse:Row,now:string)=>historyFull(horse) && ((horse.services||[]) as Row[]).some(x=>x.schedule && x.nextServiceDay && slotStart(x.nextServiceDay,x.schedule.time)<=Date.parse(now));
/** خيل له موعد قبل `start` لم يُسجَّل لاكتمال سجله: تقديم بداية الحسابات يتجاوزه فيضيع. */
export const missedBefore=(horses:Row[],start:string,today:string)=>horses.find(h=>((h.services||[]) as Row[]).some(x=>x.schedule && x.nextServiceDay && x.nextServiceDay<start && x.nextServiceDay<=today) && historyFull(h));
export function recordDueServices(s:State,instant:string){
  const today=businessDay(instant),start=accountingStart(s),now=Date.parse(instant);
  for(const horse of s.horses){
    // خيل خارج الإسطبل: المتابعة تقف عند يوم خروجه (مراجعة المحاسب، 9). فلو تبيّن أن خروجه خطأ ورجع بتاريخه سُجّلت مواعيد ما بينهما؛ كانت تضيع بصمت.
    const left=horse.status==="archived" && horse.exitDate ? businessDay(horse.exitDate) : today,through=left<today ? left : today;
    let charged=false,measured=1000;
    for(const sub of horse.services||[]){
      const plan:Schedule|undefined=sub.schedule;
      if(!plan || !sub.nextServiceDay)continue;
      let day=String(sub.nextServiceDay);
      if(start && day<start)day=start;
      // لا تتقدم نقطة المتابعة قبل أن يُسجَّل الموعد أو يتبين أنه خارج أيام الاتفاق.
      for(;day<=through;day=addDays(day,1)){
        const at=slotStart(day,plan.time);
        if(sub.scheduleEndsAt && at>=Date.parse(sub.scheduleEndsAt)){
          delete sub.schedule;delete sub.nextServiceDay;delete sub.scheduleEndsAt;break;
        }
        if(at>now)break;
        const price=subscriptionPrice(sub,day.slice(0,7));
        if(price===null || !plan.days.includes(weekday(day)) || !horsePresentOn(horse,day))continue;
        // إسطبلي (الجولة ٣٠، م٧-١): لا موعد للخدمة في أيام «إيقاف مؤقت».
        if(pausedOn(sub,day))continue;
        const records:Row[]=horse.serviceCharges ||= [];
        const id="schedule_"+sub.serviceId+"_"+day;
        if(records.some(c=>c.id===id))continue;
        // إسطبلي (D-142): اكتمل عدد مرات الشهر، فلا موعد بعده حتى الشهر القادم. و«لم تتم» لا تُعدّ، فيعوّضها الموعد التالي في الشهر نفسه.
        if(sub.billing==="per_use" && !timesLeft(horse,sub.serviceId,day.slice(0,7)))continue;
        // إسطبلي (T-147): خيل اكتمل سجله يقف وحده ولا يوقف أوامر باقي الإسطبل. ويوم المتابعة يبقى مكانه، فلا يضيع موعد.
        if(records.length>=MAX_SERVICE_CHARGES)break;
        if(records.length>=measured){if(historyFull(horse))break;measured=records.length+50;}
        const pending=plan.mode==="confirm",perUse=sub.billing==="per_use";
        const closed=settledMonth(s,day.slice(0,7));
        // إسطبلي (مراجعة الجولة السادسة، حكم محمد): جلسة سُجّلت يدويًا للخيل والخدمة واليوم قبل ربط الجدول تغطي موعده: منفّذ بالتسجيل الموجود ولا يُحتسب مرتين.
        const manual=perUse ? manualRecord(horse,sub.serviceId,day) : undefined;
        const row={id,source:"scheduled",serviceId:sub.serviceId,name:sub.name,unit:sub.unit||"",billing:sub.billing,
          date:closed?today:day,scheduledFor:day,time:plan.time,mode:plan.mode,pending:pending && !manual,quantity:1,unitPrice:price,
          amount:!pending && perUse && !manual?price:0,version:0,createdAt:instant,...(manual?{coveredBy:manual.id}:{})};
        records.push(row);charged=true;
      }
      if(sub.schedule)sub.nextServiceDay=day;
    }
    if(charged){
      horse.updatedAt=instant;
      if(horse.accountVersion)refreshAccountBalance(s,horse,today,instant);
    }
  }
}
/** ما سجّله الفريق بيده: خدمة مسجلة، أو رسوم حجز حضره الخيل، أو موعد أكّد أنه تم. لا يُلغى وحده. */
const byStaff=(c:Row)=>c.source!=="scheduled" || Number(c.version||0)>0;
/** خدمات الخيل المسجلة بعد يوم خروجه: المجدولة التي لم يؤكدها أحد (تُلغى مع الخروج)، وما سجّله الفريق بيده (يبقى، والنموذج ينبّه إليه). العدد والمبلغ. */
export function sessionsAfter(h:Row,exit:string){
  const after=((h.serviceCharges||[]) as Row[]).filter(c=>["scheduled","record","booking"].includes(c.source) && !c.cancelled && !(c.coveredBy && !Number(c.amount)) && sessionDay(c)>exit);
  const of=(list:Row[])=>({count:list.length,amount:list.reduce((n,c)=>n+Math.round(Number(c.amount||0)*100),0)/100});
  return {scheduled:of(after.filter(c=>!byStaff(c))),recorded:of(after.filter(byStaff))};
}
/** إسطبلي (مراجعة المحاسب، 9): خيل سُجّل خروجه بتاريخ سابق: مواعيده المجدولة بعد ذلك اليوم لم تتم، فلا تُحتسب على مالكه، كالتغذية والحجوزات. كانت تبقى عليه. */
export function dropSessionsAfterExit(h:Row,exit:string,now:string){
  for(const c of (h.serviceCharges||[]) as Row[])if(c.source==="scheduled" && !byStaff(c) && !c.cancelled && sessionDay(c)>exit)Object.assign(c,{cancelled:true,horseLeft:true,updatedAt:now});
}
/** ورجوعه بتاريخ يسبق الموعد (خروج سُجّل بالخطأ) يعيد الموعد كما كان، ويسجّل ما مضى موعده منذ خروجه. ولا يزيد على عدد مرات الشهر. */
export function returnSessions(s:State,h:Row,back:string,now:string){
  for(const c of (h.serviceCharges||[]) as Row[])if(c.horseLeft && sessionDay(c)>=back && Number(c.quantity||1)<=maxDone(h,c)){delete c.horseLeft;delete c.cancelled;c.updatedAt=now;}
  recordDueServices(s,now);
}
export function dayServices(s:State,day:string){
  return s.horses.flatMap(horse=>(horse.serviceCharges||[]).filter((r:Row)=>r.source==="scheduled" && r.scheduledFor===day)
    .map((record:Row)=>({horse,record}))) as {horse:Row;record:Row}[];
}
