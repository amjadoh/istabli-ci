import {useState} from "react";
import {businessDay} from "../functions/src/dates";
import {dayServices} from "../functions/src/service-schedule";
import type {Row,State} from "../functions/src/domain";
import type {Act} from "./services-ui";
import {displayNumber} from "./format";

export function executionLabel(r:Row){
  return r.cancelled?"لم تتم":r.pending?"بانتظار التأكيد":r.version>0?"تمت · أكّدها الفريق":"منفذة تلقائيًا";
}
function ServiceOccurrence({horse,record:r,act}:{horse:Row;record:Row;act:Act}){
  const [edit,setEdit]=useState<"done"|"skip"|null>(null),[reason,setReason]=useState(""),[quantity,setQuantity]=useState("1"),[busy,setBusy]=useState(false);
  return <section className="card"><h3>{r.name} · {horse.name}</h3><p>{r.time} · {executionLabel(r)}{r.reason && " · "+r.reason}</p>
    {edit ? <form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);
      try{if(await act("service.performance",horse.id,{chargeId:r.id,version:r.version,decision:edit,quantity:Number(quantity),reason})){setEdit(null);setReason("");}}finally{setBusy(false);}
    }}>
      {edit==="done" && r.billing==="per_use" && <label className="field">عدد المرات<input type="number" required min={1} max={100} step={1} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>}
      <label className="field">سبب التعديل<input required={edit==="skip" || !r.pending} value={reason} maxLength={200} onChange={e=>setReason(e.target.value)}/></label>
      <button className="button" disabled={busy}>حفظ التنفيذ</button><button type="button" className="button outline" disabled={busy} onClick={()=>setEdit(null)}>رجوع</button>
    </form>:<div className="actions"><button className="button outline" onClick={()=>{setEdit("done");setQuantity(String(r.quantity||1));}}>{r.pending?"تأكيد التنفيذ":"تصحيح"}</button>
      {!r.cancelled && <button className="button outline" onClick={()=>setEdit("skip")}>لم تتم</button>}</div>}
  </section>;
}
export function ServiceDayPanel({state,act}:{state:State;act:Act}){
  const today=businessDay(new Date().toISOString()),[day,setDay]=useState(today);
  const rows=dayServices(state,day);
  return <><label className="field">يوم التنفيذ<input type="date" max={today} value={day} onChange={e=>setDay(e.target.value)}/></label>
    <h2>خدمات اليوم</h2>{rows.length ? <p>{displayNumber(rows.filter(x=>x.record.pending).length)} بانتظار التأكيد</p> : <p>لا توجد خدمات مسجلة لهذا اليوم.</p>}
    {rows.map(x=><ServiceOccurrence key={x.horse.id+":"+x.record.id} {...x} act={act}/>)}</>;
}
