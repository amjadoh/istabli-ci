import { t } from "./i18n";
import {useState} from "react";
import {businessDay} from "../functions/src/dates";
import {dayServices} from "../functions/src/service-schedule";
import type {Row,State} from "../functions/src/domain";
import type {Act} from "./services-ui";
import {displayNumber} from "./format";

export function executionLabel(r:Row){
  return r.cancelled?t("notDone"):r.pending?t("awaitingConfirmation"):r.version>0?t("doneConfirmedByStaff"):t("doneAutomatically");
}
function ServiceOccurrence({horse,record:r,act}:{horse:Row;record:Row;act:Act}){
  const [edit,setEdit]=useState<"done"|"skip"|null>(null),[reason,setReason]=useState(""),[quantity,setQuantity]=useState("1"),[busy,setBusy]=useState(false);
  return <section className="card"><h3><bdi dir="auto">{r.name}</bdi> · <bdi dir="auto">{horse.name}</bdi></h3><p>{r.time} · {executionLabel(r)}{r.reason && " · "+r.reason}</p>
    {edit ? <form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);
      try{if(await act("service.performance",horse.id,{chargeId:r.id,version:r.version,decision:edit,quantity:Number(quantity),reason})){setEdit(null);setReason("");}}finally{setBusy(false);}
    }}>
      {edit==="done" && r.billing==="per_use" && <label className="field">{t("numberOfTimes")}<input type="number" required min={1} max={100} step={1} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>}
      <label className="field">{t("reasonForChange2")}<input required={edit==="skip" || !r.pending} value={reason} maxLength={200} onChange={e=>setReason(e.target.value)}/></label>
      <button className="button" disabled={busy}>{t("saveServiceRecord")}</button><button type="button" className="button outline" disabled={busy} onClick={()=>setEdit(null)}>{t("back2")}</button>
    </form>:<div className="actions"><button className="button outline" onClick={()=>{setEdit("done");setQuantity(String(r.quantity||1));}}>{r.pending?t("confirmServiceDone"):t("correct")}</button>
      {!r.cancelled && <button className="button outline" onClick={()=>setEdit("skip")}>{t("notDone")}</button>}</div>}
  </section>;
}
export function ServiceDayPanel({state,act}:{state:State;act:Act}){
  const today=businessDay(new Date().toISOString()),[day,setDay]=useState(today);
  const rows=dayServices(state,day);
  return <><label className="field">{t("serviceDate")}<input type="date" max={today} value={day} onChange={e=>setDay(e.target.value)}/></label>
    <h2>{t("todaySServices")}</h2>{rows.length ? <p>{displayNumber(rows.filter(x=>x.record.pending).length)} {t("awaitingConfirmation")}</p> : <p>{t("noServicesRecordedForThisDay")}</p>}
    {rows.map(x=><ServiceOccurrence key={x.horse.id+":"+x.record.id} {...x} act={act}/>)}</>;
}
