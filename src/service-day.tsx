import { ownershipChangedText, seenOwnership, useFormRequest, usePinned } from "./ownership-pin";
import { HorseFace } from "./finance-ui";
import { useAllow } from "./member-allow";
import { language, t } from "./i18n";
import { DateInput } from "./date-input";
import {useState} from "react";
import {businessDay} from "../functions/src/dates";
import { dayServices, recordDueServices, sessionsAfter } from "../functions/src/service-schedule";
import { maxDone, performanceProblem } from "../functions/src/service-times";
import {afterClosing,assertOpenFrom} from "../functions/src/periods";
import {describeServerMessage,renderServerMessage} from "../functions/src/server-messages";
import {earliestExit} from "../functions/src/boarding";
import {afterExit} from "../functions/src/prepaid-exit";
import {statementChange,statementSnapshot} from "../functions/src/prior-boarding";
import {restoreHorse,type Row,type State,employeeChangesDue} from "../functions/src/domain";
import type {Act} from "./services-ui";
import {errorText} from "./error-text";
import {countPhrase,displayAmount,displayDate,displayNumber} from "./format";

/** إسطبلي (الجولة ٣٢، C-09، الصف 65): الموعد المجدول المعلّق «تنتظر التأكيد» («خدمات تنتظر التأكيد»)؛ «بانتظار التأكيد» لطلب المالك وحده. */
export function executionLabel(r:Row){
  return r.cancelled?t(r.horseLeft?"canceledHorseLeft":"notDone"):r.pending?t("pendingConfirmationScheduled"):r.version>0||r.coveredBy?t("doneConfirmedByStaff"):t("doneAutomatically");
}
/** أشهر الحسابات بلا أرقامها. حالة الموظف بلا تقارير، ومعها معرّفات الأشهر وحدها، وما انقضى منها مقفل عليه ولو فُتح لمالك الإسطبل. */
const monthsOf=(s:State,now:string)=>(s.financialPeriods.length ? s.financialPeriods.map(({id,closed,reopened})=>({id,closed,reopened}))
  : [...(s.closedMonths||[]).map(id=>({id,closed:true})),...(s.openMonths||[]).map(id=>({id,closed:id<businessDay(now).slice(0,7)}))]) as Row[];
/** الأشهر كما يراها أمر هذا العضو: ما انقضى يُقفل أولًا، والمفتوح للتعديل مقفل على الموظف. */
const booksFor=(s:State,role:string|undefined,now:string)=>{const months=monthsOf(s,now).map(p=>role==="employee" && p.reopened?{...p,closed:true}:p);return afterClosing({financialPeriods:months},businessDay(now));};
/** نسخة من الإسطبل للخيل وحده كما يجهّزها الخادم قبل الأمر: كل موعد مضى مسجّل، فيطابق ما يقوله النموذج ما يُحفظ. */
function prepared(s:State,h:Row,now:string){
  const x:Row={...structuredClone(h),accountVersion:undefined};
  const copy={...s,horses:[x],financialPeriods:monthsOf(s,now)} as State;
  recordDueServices(copy,now);
  return {copy,x};
}
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const sessionsText=(key:"exitDropsSessions"|"exitKeepsRecorded"|"returnAddsSessions",x:{count:number;amount:number})=>x.count ? t(key,{count:displayNumber(x.count),amount:displayAmount(x.amount)}) : "";
/** ما يمنع الحفظ (شهر مقفل، أو سجل خدمات اكتمل) يظهر في النموذج بنصه، ولا يعطّل الصفحة. */
const orProblem=(hint:()=>string)=>{try{return hint();}catch(e){return errorText(e);}};
/** الموظف بتاريخ سابق يغيّر مبلغًا محتسبًا (P-009 وP-011): النموذج يقول ما سيقوله الخادم، لا عددًا ومبلغًا لن يُحفظا. */
function staffOnly(role:string|undefined,day:string,now:string,s:State,views:()=>[Row,Row]){
  if(role!=="employee" || day>=businessDay(now))return;
  const [before,after]=views().map(x=>statementSnapshot({...s,horses:[x]},[x],businessDay(now))),amount=statementChange(before,after);
  if(amount>0)throw new Error(employeeChangesDue(amount));
}
/** ما بعد يوم الخروج من خدمات الخيل، ومنها ما مضى موعده ولم يُسجّل بعد. */
export const sessionsAtExit=(s:State,h:Row,exit:string,now=new Date().toISOString())=>sessionsAfter(prepared(s,h,now).x,exit);
/** إسطبلي (مراجعة المحاسب، 9): نموذج الإخراج بتاريخ سابق: ما يُلغى من المواعيد المجدولة بعده، وما سجّله الفريق بيده فيبقى على المالك. */
export function exitSessionsHint(s:State,h:Row,exit:string,now=new Date().toISOString(),role?:string){
  if(!DAY.test(exit) || exit<earliestExit(h))return "";
  return orProblem(()=>{const {copy,x}=prepared(s,h,now);assertOpenFrom(copy,exit);const {scheduled,recorded}=sessionsAfter(x,exit),kept={...x,accountVersion:h.accountVersion};staffOnly(role,exit,now,s,()=>[kept,afterExit(kept,exit)]);return [sessionsText("exitDropsSessions",scheduled),sessionsText("exitKeepsRecorded",recorded)].filter(Boolean).join(" ");});
}
/** المواعيد المجدولة التي تُحتسب لو رجع الخيل يوم `back`: الرجوع نفسه على نسخة منه. العدد والمبلغ، و`waiting` ما ينتظر تأكيد الفريق فلا يُحتسب قبله (D-012). */
export function sessionsOnReturn(s:State,h:Row,back:string,now=new Date().toISOString()){
  const {copy,x}=prepared(s,h,now),active=()=>((x.serviceCharges||[]) as Row[]).filter(c=>c.source==="scheduled" && !c.cancelled),had=new Set(active().map(c=>c.id));
  restoreHorse(copy,x,back,now);
  const added=active().filter(c=>!had.has(c.id)),counted=added.filter(c=>!c.pending);
  return {count:counted.length,amount:counted.reduce((n,c)=>n+Math.round(Number(c.amount||0)*100),0)/100,waiting:added.length-counted.length};
}
/** نموذج الاستعادة: ما يعود من المواعيد المجدولة، قبل الحفظ. */
export function returnSessionsHint(s:State,h:Row,back:string,now=new Date().toISOString(),role?:string){
  if(!DAY.test(back) || !h.exitDate || back<businessDay(h.exitDate) || back>businessDay(now))return "";
  return orProblem(()=>{const {copy,x:was}=prepared(s,h,now);assertOpenFrom(copy,back);const x=sessionsOnReturn(s,h,back,now),view=(day:string)=>{const y:Row=structuredClone({...was,accountVersion:h.accountVersion});restoreHorse({...copy,horses:[y]} as State,y,day,now);return y;};staffOnly(role,back,now,s,()=>[view(businessDay(now)),view(back)]);return [sessionsText("returnAddsSessions",x),x.waiting ? t("returnWaitsSessions",{count:displayNumber(x.waiting)}) : ""].filter(Boolean).join(" ");});
}
/** إسطبلي (الجولة ٣٢، C-09): «خدمات اليوم» لليوم، و«خدمات {التاريخ}» لغيره. */
export const serviceDayTitle=(day:string,today:string)=>day===today?t("todaySServices"):t("servicesOnDate",{date:displayDate(day)});
/** إسطبلي (الجولة ٣٢، C-02): كل موعد مجدول ينتظر التأكيد حتى اليوم (لا اليوم وحده)، فلا يضيع معلّق يوم سابق عن الشريحة. */
export function pendingServicesThrough(s:State,today:string){
  return s.horses.flatMap(horse=>((horse.serviceCharges||[]) as Row[]).filter(r=>r.source==="scheduled" && waiting(r)
    && String(r.scheduledFor||"")<=today).map(record=>({horse,record})));
}
/** إسطبلي (الجولة ٣٢، C-02): أيام سابقة لليوم فيها مواعيد تنتظر التأكيد، غير اليوم المعروض: العدد وأقدم يوم. */
export function earlierPending(s:State,today:string,shown:string){
  const rows=pendingServicesThrough(s,today).filter(x=>x.record.scheduledFor<today && x.record.scheduledFor!==shown);
  const oldest=rows.map(x=>String(x.record.scheduledFor)).sort()[0]||"";
  return {count:rows.length,oldest};
}
/** إسطبلي (الجولة ٣٣، م٤-02): دقائق الوقت «HH:MM» للترتيب (يقبل «1:00» و«01:00»)؛ بلا وقت في الآخر. */
export function timeMinutes(time:unknown){
  const m=/^(\d{1,2}):(\d{2})/.exec(String(time??""));
  return m?Number(m[1])*60+Number(m[2]):24*60;
}
/** إسطبلي (الجولة ٣٣، م٤-02): خدمات اليوم بترتيب الوقت تصاعديًا (كان ترتيب الخيل: 01:00 قبل 00:30). */
export const byTime=<T,>(rows:T[],time:(row:T)=>unknown)=>[...rows].sort((a,b)=>timeMinutes(time(a))-timeMinutes(time(b)));
/** موعد ينتظر تأكيد الفريق. ما ألغاه خروج الخيل ليس منها. */
const waiting=(r:Row)=>!!r.pending && !r.cancelled;
type Books=Pick<State,"financialPeriods">;
/** ما يمنع كل زر على موعد، بشرط الخادم نفسه (performanceProblem): الشهر، وما بقي من عدد المرات، ومن يصحّح مبلغًا (الحكم ٢ / Cx٥-٣). "" = يُقبل.
 *  «تصحيح» موعد تم يغيّر عدد مراته، فيُعرض إن قُبل عدد غيره. وتم مرة واحدة ولم يبق غيرها: لا عدد غيره، فتصحيحه الوحيد «لم تتم»، ومن لا يقبل منه يرى السبب مكان الزر. */
function occurrenceLimits(books:Books,role:string|undefined,horse:Row,r:Row){
  const most=maxDone(horse,r),counted=Number(r.quantity||1),other=waiting(r)||r.cancelled||r.billing!=="per_use"?1:counted<most?counted+1:Math.max(1,counted-1);
  const skip=r.cancelled?"cancelled":performanceProblem(books,role,horse,r,"skip",0),same=r.billing==="per_use" && !waiting(r) && !r.cancelled && other===counted;
  return {most,done:same && skip?skip:performanceProblem(books,role,horse,r,"done",other),skip};
}
/** هل يُعرض للعضو قرار على هذا الموعد؟ */
export const canCorrectService=(horse:Row,r:Row,role?:string,books:Books={financialPeriods:[]})=>{const x=occurrenceLimits(books,role,horse,r);return !x.done || !x.skip;};
/** إسطبلي (C-18): «تأكيد التنفيذ» ضغطة واحدة لخدمة تمت مرة واحدة، وعدد المرات يُفتح لمن يعدّله (`times`). السبب لـ«لم تتم» (`skip`) ولتصحيح قرار سابق (`done`) وحدهما،
 *  كما يطلبه الخادم. كان كل تأكيد يفتح نموذجًا فيه خانة السبب ثم «حفظ التنفيذ». */
export function ServiceOccurrence({horse,record:r,act,role,busy,books={financialPeriods:[]}}:{horse:Row;record:Row;act:Act;role?:string;busy:boolean;books?:Books}){
  const can=useAllow();
  const [edit,setEdit]=useState<"times"|"done"|"skip"|null>(null),[reason,setReason]=useState(""),[times,setTimes]=useState<string|null>(null);
  // إسطبلي (T-153): ضغطة واحدة ترسل ما على الشاشة، ونموذج العدد أو السبب يثبّت ما رآه وقت فتحه.
  const {value:ownership,moved}=usePinned(seenOwnership({horses:[horse],ownerPeriods:[]},[horse.id]),!!edit,()=>{setEdit(null);setTimes(null);setReason("");});
  const requestId=useFormRequest(edit?String(r.version):false);
  // ما حُفظ ولم تصل بياناته بعد (ثوانٍ): نتيجته تظهر فورًا بلا أزرار كالحجوزات (useDone)، فلا تُرسل ضغطة ثانية يرفضها الخادم.
  const [saved,setSaved]=useState<{version:unknown;label:string}|null>(null),done=saved && saved.version===r.version?saved.label:"";
  // «رجوع» يترك المحفوظ كما هو: ما كُتب ولم يُحفظ لا يعود مع الفتح الثاني.
  // إسطبلي (T-132 ب، D-142): كل زر يقبله الخادم، والمنع يقول سببه.
  const {most,done:noDone,skip:noSkip}=occurrenceLimits(books,role,horse,r);
  const cancelEdit=()=>{setEdit(null);setTimes(null);setReason("");};
  const quantity=times??String(r.quantity||1),perUse=r.billing==="per_use",explained=edit==="done"||edit==="skip",decision=edit==="skip"?"skip":"done";
  const noSave=explained||edit==="times"?performanceProblem(books,role,horse,r,decision,decision==="skip"?0:Number(quantity)):"";
  const reasonText=(text:string)=>renderServerMessage(describeServerMessage(text),language)||text;
  return <section className="card sj-plain sj-occurrence"><div className="sj-face-row"><HorseFace horse={horse} /><div><h3><bdi dir="auto">{r.name}</bdi> · <bdi dir="auto">{horse.name}</bdi></h3><p>{r.time} · {done||<>{executionLabel(r)}{r.reason && " · "+r.reason}</>}</p></div></div>
    {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
    {!done && noDone && noSkip && <p className="muted small staff-limit">{reasonText(noDone)}</p>}
    {!done && can("servicesRecord") && !(noDone && noSkip) && <form onSubmit={async e=>{e.preventDefault();if(busy)return;
      if(await act("service.performance",horse.id,{chargeId:r.id,version:r.version,decision,quantity:Number(quantity),reason:explained?reason:"",ownership},requestId?{requestId,onSpent:cancelEdit}:undefined)){
        setSaved({version:r.version,label:t(decision==="skip"?"notDone":"doneConfirmedByStaff")});setEdit(null);setReason("");setTimes(null);}
    }}>
      {perUse && !edit && waiting(r) && <button type="button" className="text-link" onClick={()=>setEdit("times")}>{t("numberOfTimes")}: {displayNumber(quantity)}</button>}
      {perUse && (edit==="times"||edit==="done") && <label className="field">{t("numberOfTimes")}<input type="number" required min={1} max={most} step={1} value={quantity} onChange={e=>setTimes(e.target.value)}/>{most<100 && <small className="muted">{t("timesAtMost",{count:countPhrase(most,"time")})}</small>}</label>}
      {explained ? <>
        <label className="field">{t("reasonForChange2")}<input required value={reason} maxLength={200} onChange={e=>setReason(e.target.value)}/></label>
        {noSave && <p className="notice error" role="alert">{reasonText(noSave)}</p>}
        <button className="button" disabled={busy || !!noSave}>{t("saveServiceRecord")}</button><button type="button" className="button outline" disabled={busy} onClick={cancelEdit}>{t("back2")}</button>
      </>:<div className="actions">
        {/* إسطبلي (الجولة ٣٢، V-10): «تأكيد التنفيذ» الفعل الرئيسي، و«لم تتم» بشكل زر الخطر، فلا يتشابهان. */}
        {noDone ? <p className="muted small staff-limit">{reasonText(noDone)}</p> : <button className={waiting(r)?"button":"button outline"} type={waiting(r)?"submit":"button"} disabled={busy || !!noSave} onClick={waiting(r)?undefined:()=>setEdit("done")}>{waiting(r)?t("confirmServiceDone"):t("correct")}</button>}
        {!noSkip && <button type="button" className="button danger" disabled={busy} onClick={()=>{setTimes(null);setEdit("skip");}}>{t("notDone")}</button>}
        {edit==="times" && <button type="button" className="button outline" disabled={busy} onClick={cancelEdit}>{t("back2")}</button>}
      </div>}
    </form>}
  </section>;
}
export function ServiceDayPanel({state,act,role}:{state:State;act:Act;role?:string}){
  const today=businessDay(new Date().toISOString()),[day,setDay]=useState(today),[busy,setBusy]=useState(false);
  // إسطبلي (C-18): أمر واحد في كل مرة: ما يُضغط أثناءه يتجاهله App، فأزرار كل البطاقات تنتظره (كانت ضغطة على بطاقة ثانية تضيع بلا أثر).
  const send:Act=async(...command)=>{setBusy(true);try{return await act(...command);}finally{setBusy(false);}};
  const books=booksFor(state,role,new Date().toISOString());
  const rows=byTime(dayServices(state,day),x=>x.record.time);
  const pendingCount=rows.filter(x=>waiting(x.record)).length;
  const earlier=earlierPending(state,today,day);
  return <><label className="field">{t("serviceDate")}<DateInput max={today} value={day} onChange={e=>setDay(e.target.value)}/></label>
    <h2>{serviceDayTitle(day,today)}</h2>
    {/* إسطبلي (الجولة ٣٢، C-02): مواعيد أيام سابقة تنتظر التأكيد؛ الضغط يفتح أقدمها. */}
    {earlier.count>0 && <button type="button" className="text-link service-day-earlier" onClick={()=>setDay(earlier.oldest)}>{t("fromEarlierDays",{n:displayNumber(earlier.count)})}</button>}
    {/* إسطبلي (الجولة ٣٣، ورقة العين ٣٢): عدد «تنتظر التأكيد» لا يظهر صفرًا. */}
    {!rows.length ? <p>{t("noServicesRecordedForThisDay")}</p> : pendingCount>0 && <p>{displayNumber(pendingCount)} {t("pendingConfirmationScheduled")}</p>}
    {rows.map(x=><ServiceOccurrence key={x.horse.id+":"+x.record.id} {...x} act={send} role={role} busy={busy} books={books}/>)}</>;
}
