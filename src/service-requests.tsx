import { ownershipChangedText, seenOwnership, useFormRequest, usePinned } from "./ownership-pin";
import { useAllow } from "./member-allow";
import { t } from "./i18n";
import {useState} from "react";
import {staff,type Actor,type Row,type State} from "../functions/src/domain";
import {BOARDING_SERVICE_ID,subscribedPrice} from "../functions/src/services";
import {scheduleLabel,priceText} from "./service-copy";
import {businessDay} from "../functions/src/dates";
import {DecimalInput} from "./decimal-input";
import type {Act,Ask} from "./services-ui";
import {ServiceStartField,serviceStartToday} from "./service-start-ui";
import {displayDate} from "./format";
import {serviceRequestStatus} from "./request-status";
import {serviceOfferMonth} from "./offer-month";
import {suggestedDays} from "../functions/src/service-schedule";
import {allowedDays} from "../functions/src/service-commands";
import {HorseDaysField,ServiceTimesField,daysEnough,returnedText,timesText,timesValue} from "./service-times";
// إسطبلي (الجولة ٣٢، C-06، الصف 67): السعر ووحدته من مفتاح واحد (priceText): «{المبلغ} ر.س لكل مرة» / «… شهريًا».


export function AddServiceRequest({state,actor,act}:{state:State;actor:Actor;act:Act}){
  const horses=state.horses.filter(h=>h.ownerId===(actor.ownerRecordId||actor.uid) && ["boarding","boarding_breeding"].includes(h.status));
  const [open,setOpen]=useState(false),[horseId,selectHorse]=useState(""),[serviceId,selectService]=useState("");
  const [times,setTimes]=useState(""),[notes,setNotes]=useState(""),[busy,setBusy]=useState(false);
  const can=useAllow();
  const horse=horses.find(h=>h.id===horseId)||horses[0];
  const month=businessDay(new Date().toISOString()).slice(0,7);
  const choices=state.services.filter(s=>s.kind==="horse" && s.active!==false && s.id!==BOARDING_SERVICE_ID &&
    !horse?.services?.some((e:Row)=>e.serviceId===s.id && subscribedPrice(e,month)!==null));
  const service=choices.find(s=>s.id===serviceId)||choices[0];
  if(!horse || !["owner","viewer"].includes(actor.role) || !can("serviceRequest"))return null;
  if(!open)return <button className="button outline" onClick={()=>setOpen(true)}>{t("requestAnAdditionalService")}</button>;
  return <form className="card" onSubmit={async e=>{e.preventDefault();if(!service||busy)return;setBusy(true);
    try{if(await act("service.add.request",horse.id,{serviceId:service.id,expectedPrice:service.price,expectedSchedule:service.schedule||null,times:timesValue(times),notes})){
      setOpen(false);setTimes("");setNotes("");
    }}finally{setBusy(false);}
  }}><h2>{t("requestAnAdditionalService")}</h2>
    <label className="field">{t("horses")}<select value={horse.id} onChange={e=>{selectHorse(e.target.value);selectService("");setTimes("");}}>
      {horses.map(h=><option dir="auto" key={h.id} value={h.id}>{h.name}</option>)}</select></label>
    {service ? <><label className="field">{t("service")}<select value={service.id} onChange={e=>{selectService(e.target.value);setTimes("");}}>
      {choices.map(s=><option dir="auto" key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <p>{t("price3")} {priceText(service,service.price)}</p>{service.schedule && <p>{scheduleLabel(service.schedule)}</p>}
      <ServiceTimesField service={service} value={times} onChange={setTimes}/>
      <label className="field">{t("noteToTheStable")}<textarea maxLength={200} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
      <button className="button" disabled={busy}>{t("sendRequest")}</button></>:<p>{t("noAdditionalServicesAvailableForThisHorse")}</p>}
    <button className="button outline" type="button" disabled={busy} onClick={()=>setOpen(false)}>{t("back2")}</button>
  </form>;
}

/** إسطبلي (E-28): ما تسأل عنه نافذة التأكيد: الخدمة والخيل والسعر بوحدته، و`more` ما يخص القرار. */
const askedService=(r:Row,more="")=><><bdi dir="auto">{r.serviceName}</bdi> · <bdi dir="auto">{r.horseName}</bdi> · {priceText(r,r.offeredPrice??r.requestedPrice)}{[timesText(r.times),more].filter(Boolean).map(x=>" · "+x).join("")}</>;
export function ServiceRequestCard({request:r,actor,act,ask,horse,service}:{request:Row;/** الخدمة في الدليل الآن: أيامها قد تكون تغيّرت بعد الطلب. */service?:Row;actor:Actor;act:Act;ask:Ask;/** خيل الطلب: لمعاينة رسوم شهر البدء. */horse?:Row}){
  // إسطبلي (D-124): من يوافق على خدمة شهرية يحدد تاريخ بدئها، والافتراضي اليوم.
  const monthly=r.billing==="monthly",[start,setStart]=useState(serviceStartToday);
  const startShown=r.startDate||(r.status==="awaiting_owner_approval"?r.offeredStartDate:"");
  const [edit,setEdit]=useState(false),[price,setPrice]=useState(String(r.requestedPrice)),[busy,setBusy]=useState(false);
  // إسطبلي (D-142): أيام هذا الخيل يحددها من يوافق، والمقترح يوم لكل أربع مرات.
  const plan=r.schedule && r.billing==="per_use"?{...r.schedule,days:service?allowedDays(r,service):r.schedule.days}:null,[days,setDays]=useState<number[]>(()=>plan?suggestedDays(plan.days,r.times):[]),daysReady=!plan || daysEnough(days,r.times);
  // إسطبلي (D-128، P-017): الموظف يراجع طلب الخدمة كذلك.
  const can=useAllow(),isManager=staff(actor) && can("requestsReview"),started={...(monthly?{startDate:start}:{}),...(plan?{days}:{})};
  // إسطبلي (E-28): القبول والرفض يُسألان باسم الخدمة ومبلغها كعرض الإيواء (كانا بضغطة واحدة). والعرض المعدّل يُرسل مباشرة: يوافق عليه المالك.
  const {value:ownership,moved}=usePinned(horse?seenOwnership({horses:[horse],ownerPeriods:[]},[horse.id]):{},edit,()=>{setEdit(false);setPrice(String(r.requestedPrice));});
  const requestId=useFormRequest(edit);
  const decide=(title:string,data:Record<string,any>,more="",danger=true)=>ask(title,askedService(r,more),isManager?"service.add.review":"service.add.respond",r.id,{...data,ownership},danger);
  const offer=async()=>{
    if(busy)return;setBusy(true);
    try{if(await act("service.add.review",r.id,{decision:"offer",...started,price:Number(price),ownership},requestId?{requestId,onSpent:()=>setEdit(false)}:undefined))setEdit(false);}finally{setBusy(false);}
  };
  const ownerSide=["owner","viewer"].includes(actor.role),status=serviceRequestStatus(r,ownerSide),monthText=serviceOfferMonth(r,horse,serviceStartToday());
  return <section className="card"><h2>{t("addService2")} {r.serviceName}</h2><p><bdi dir="auto">{r.horseName}</bdi> · <span className={"pill" + (r.status === "rejected" ? " red" : "")}>{status}</span></p>
    {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
    <p>{priceText(r,r.agreedPrice??r.offeredPrice??r.requestedPrice)}</p>{r.schedule && <p>{scheduleLabel(r.schedule)}</p>}
    {returnedText(r) && <p className="notice">{returnedText(r)}</p>}
    {monthly && startShown && <p>{t("serviceStartsOn",{date:displayDate(startShown)})}</p>}
    {!!r.times && <p>{timesText(r.times)}</p>}{r.frequency && <p>{r.frequency}</p>}{r.notes && <p><bdi dir="auto">{r.notes}</bdi></p>}
    {r.status==="pending" && isManager && <>{monthly && <ServiceStartField horse={horse} price={Number(edit?price:r.requestedPrice)} value={start} onChange={setStart} notBefore={edit?serviceStartToday():""} serviceId={r.serviceId}/>}
      {plan && <HorseDaysField schedule={plan} times={r.times} value={days} onChange={setDays}/>}
      {!edit?<div className="actions">
      <button className="button" disabled={(monthly && !start) || !daysReady} onClick={()=>decide(t("approveAndEnable"),{decision:"approve",price:r.requestedPrice,...started},monthly?t("serviceStartsOn",{date:displayDate(start)}):"",false)}>{t("approveAndEnable")}</button>
      <button className="button outline" onClick={()=>setEdit(true)}>{t("editOffer")}</button>
      <button className="text-link" onClick={()=>decide(t("declineRequest"),{decision:"reject"})}>{t("declineRequest")}</button></div>:
      <form onSubmit={e=>{e.preventDefault();void offer()}}><label className="field">{t("offerPrice")}<DecimalInput min="0" max="1000000" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <button className="button" disabled={busy || (monthly && !start) || !daysReady}>{t("sendOfferToOwner")}</button></form>}</>}
    {r.status==="pending" && ownerSide && <WithdrawRequest request={r} ask={ask}/>}
    {r.status==="awaiting_owner_approval" && ownerSide && monthText && <p className="notice">{monthText}</p>}
    {r.status==="awaiting_owner_approval" && ownerSide && <div className="actions">{can("serviceRequest") && <button className="button" onClick={()=>decide(t("logServiceOfferAccepted"),{decision:"accept",expectedPrice:r.offeredPrice},monthText,false)}>{t("acceptOffer")}</button>}
      <button className="button outline" onClick={()=>decide(t("logServiceOfferDeclined"),{decision:"reject"})}>{t("declineOffer2")}</button></div>}
  </section>;
}
/** إسطبلي (D-127): «سحب الطلب» لصاحبه وهو بانتظار المراجعة. الخادم يتحقق أنه طلبه وأنه لم يُراجَع. وإسطبلي (E-28): يُسأل قبله باسم الخدمة أو الخيل. */
export function WithdrawRequest({request:r,ask}:{request:Row;ask:Ask}){
  const what=r.requestType==="service_add"?askedService(r):<><bdi dir="auto">{r.horseName}</bdi> · {t("thisClosesTheRequestWithoutRegisteringThe")}</>;
  return <div className="actions"><button className="button outline" onClick={()=>ask(t("withdrawRequest"),what,"request.withdraw",r.id,{})}>{t("withdrawRequest")}</button></div>;
}
