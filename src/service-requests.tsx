import {useState} from "react";
import type {Actor,Row,State} from "../functions/src/domain";
import {BOARDING_SERVICE_ID,subscriptionPrice,unitLabel} from "../functions/src/services";
import {scheduleLabel} from "../functions/src/service-schedule";
import {businessDay} from "../functions/src/dates";
import {displayAmount} from "./format";
import {DecimalInput} from "./decimal-input";
import type {Act} from "./services-ui";

const billingText=(r:Row)=>r.billing==="monthly"?"شهريًا":"لكل "+unitLabel(r.unit);

export function AddServiceRequest({state,actor,act}:{state:State;actor:Actor;act:Act}){
  const horses=state.horses.filter(h=>h.ownerId===(actor.ownerRecordId||actor.uid) && ["boarding","boarding_breeding"].includes(h.status));
  const [open,setOpen]=useState(false),[horseId,selectHorse]=useState(""),[serviceId,selectService]=useState("");
  const [frequency,setFrequency]=useState(""),[notes,setNotes]=useState(""),[busy,setBusy]=useState(false);
  const horse=horses.find(h=>h.id===horseId)||horses[0];
  const month=businessDay(new Date().toISOString()).slice(0,7);
  const choices=state.services.filter(s=>s.kind==="horse" && s.active!==false && s.id!==BOARDING_SERVICE_ID &&
    !horse?.services?.some((e:Row)=>e.serviceId===s.id && subscriptionPrice(e,month)!==null));
  const service=choices.find(s=>s.id===serviceId)||choices[0];
  if(!horse || actor.role!=="owner")return null;
  if(!open)return <button className="button outline" onClick={()=>setOpen(true)}>طلب إضافة خدمة</button>;
  return <form className="card" onSubmit={async e=>{e.preventDefault();if(!service||busy)return;setBusy(true);
    try{if(await act("service.add.request",horse.id,{serviceId:service.id,expectedPrice:service.price,expectedSchedule:service.schedule||null,frequency,notes})){
      setOpen(false);setFrequency("");setNotes("");
    }}finally{setBusy(false);}
  }}><h2>طلب إضافة خدمة</h2>
    <label className="field">الخيل<select value={horse.id} onChange={e=>{selectHorse(e.target.value);selectService("");}}>
      {horses.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
    {service ? <><label className="field">الخدمة<select value={service.id} onChange={e=>selectService(e.target.value)}>
      {choices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <p>السعر {displayAmount(service.price)} ر.س {billingText(service)}</p>{service.schedule && <p>{scheduleLabel(service.schedule)}</p>}
      <label className="field">التكرار المطلوب<input maxLength={100} value={frequency} onChange={e=>setFrequency(e.target.value)}/></label>
      <label className="field">ملاحظة للإسطبل<textarea maxLength={200} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
      <button className="button" disabled={busy}>إرسال الطلب</button></>:<p>لا توجد خدمات إضافية متاحة لهذا الخيل.</p>}
    <button className="button outline" type="button" disabled={busy} onClick={()=>setOpen(false)}>رجوع</button>
  </form>;
}

export function ServiceRequestCard({request:r,actor,act}:{request:Row;actor:Actor;act:Act}){
  const [edit,setEdit]=useState(false),[price,setPrice]=useState(String(r.requestedPrice)),[busy,setBusy]=useState(false);
  const isManager=actor.role==="admin";
  const run=async(decision:string)=>{
    if(busy)return;setBusy(true);
    try{if(await act(isManager?"service.add.review":"service.add.respond",r.id,{decision,
      ...(decision==="offer"?{price:Number(price)}:decision==="approve"?{price:r.requestedPrice}:decision==="accept"?{expectedPrice:r.offeredPrice}:{})}))setEdit(false);
    }finally{setBusy(false);}
  };
  const status=r.status==="pending"?"قيد المراجعة":r.status==="approved"?"فُعّلت الخدمة":r.status==="rejected"?"رُفض الطلب":actor.role==="owner"?"بانتظار موافقتك":"بانتظار موافقة المالك";
  return <section className="card"><h2>إضافة خدمة · {r.serviceName}</h2><p>{r.horseName} · {status}</p>
    <p>{displayAmount(r.agreedPrice??r.offeredPrice??r.requestedPrice)} ر.س {billingText(r)}</p>{r.schedule && <p>{scheduleLabel(r.schedule)}</p>}
    {r.frequency && <p>{r.frequency}</p>}{r.notes && <p>{r.notes}</p>}
    {r.status==="pending" && isManager && <>{!edit?<div className="actions">
      <button className="button" disabled={busy} onClick={()=>void run("approve")}>موافقة وتفعيل</button>
      <button className="button outline" disabled={busy} onClick={()=>setEdit(true)}>تعديل العرض</button>
      <button className="text-link" disabled={busy} onClick={()=>void run("reject")}>رفض الطلب</button></div>:
      <form onSubmit={e=>{e.preventDefault();void run("offer")}}><label className="field">سعر العرض<DecimalInput min="0" max="1000000" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <button className="button" disabled={busy}>إرسال العرض للمالك</button></form>}</>}
    {r.status==="awaiting_owner_approval" && actor.role==="owner" && <div className="actions"><button className="button" disabled={busy} onClick={()=>void run("accept")}>أوافق على العرض</button>
      <button className="button outline" disabled={busy} onClick={()=>void run("reject")}>أرفض العرض</button></div>}
  </section>;
}
