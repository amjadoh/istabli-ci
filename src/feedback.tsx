import { sharedFile } from "./shared-file";
import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
import { ReportKindSelect, ReportRecipientFilter, reportKindLabel, reportRecipientLabel, shownReports, type ReportRecipient } from "./report-kind";
import { type ReportKind } from "../functions/src/layer-text";
import { can } from "../functions/src/switches";
import { useEffect, useRef, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { MessageSquareText, Plus, ImagePlus, Paperclip, X, FileText, Send, Copy, ArrowRight } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { feedbackCommand, getNotificationServices, errorText, type Actor } from "./service";
import { RELEASE_VERSION } from "./release-notes";
import { BRAND } from "./brand";
import "./feedback.css";
import { displayDate, displayNumber } from "./format";
// إسطبلي: تُحفظ البلاغات داخل الإسطبل، ويغيّر حالتها مالك الإسطبل ونائبه.
type Note = { inquiry?: boolean; kind?: ReportKind; destination?: string; id: string; title?:string; resolution?:string; text: string; files: any[]; version: string; createdAt: string; createdByName: string; visitorNameFallback?: boolean; syncState: string; status: string };
const statusNames: Record<string,string> = { new: t("new2"), discussion: t("inProgress"), resolved: t("resolved4") };
const chunkSize = 384 * 1024;
function AttachmentPreview({file}:{file:File}) {
  const [url,setUrl]=useState("");
  useEffect(()=>{if(!file.type.startsWith("image/"))return;const value=URL.createObjectURL(file);setUrl(value);return()=>URL.revokeObjectURL(value);},[file]);
  return url ? <img className="feedback-thumbnail" src={url} alt={file.name} onError={()=>setUrl("")}/> : <FileText size={20}/>;
}
function base64(bytes: Uint8Array) { let text = ""; for (let i=0;i<bytes.length;i++) text += String.fromCharCode(bytes[i]); return btoa(text); }
function fileValidation(files: File[]) {
  if (files.length > 5) throw new Error(t("upToFiveAttachmentsPerReport"));
  if (files.some(f => !f.size || f.size > 10*1024*1024)) throw new Error(t("eachAttachmentMustBeBetweenOneByte"));
  if (files.reduce((n,f)=>n+f.size,0) > 20*1024*1024) throw new Error(t("attachmentsMustTotal20MbOrLess"));
  if (files.some(f=>! /\.(jpe?g|png|webp|gif|heic|heif|pdf|txt|csv|docx?|xlsx?|pptx?|zip|mp4|mp3|m4a|wav)$/i.test(f.name))) throw new Error(t("unsupportedAttachmentChooseAnImageDocumentArchive"));
}
export function FeedbackLauncher({ visible, onOpen }: { visible: boolean; onOpen: () => void }) {
  const [editing, setEditing] = useState(false);
  useEffect(()=>{
    const check=()=>setEditing(!!document.activeElement?.matches("input,textarea,select,[contenteditable=true]"));
    document.addEventListener("focusin",check); document.addEventListener("focusout",check);
    return ()=>{document.removeEventListener("focusin",check);document.removeEventListener("focusout",check);};
  },[]);
  if (!visible) return null;
  return <div className="feedback-launcher-lane">{!editing&&<button className="feedback-launcher" aria-label={t("appReports")} onClick={onOpen}><MessageSquareText size={27}/></button>}</div>;
}
export function FeedbackPanel({ actor, onBusy }: { actor: Actor; onBusy: (value:boolean)=>void }) {
  const [kind,setKind] = useState<ReportKind | "">(""), [kindFilter,setKindFilter] = useState<ReportKind | "">(""), [recipientFilter,setRecipientFilter] = useState<ReportRecipient | "">("");
  const [title,setTitle]=useState(""),[resolving,setResolving]=useState(""),[resolution,setResolution]=useState(""),[sharing,setSharing]=useState(""),[shareFiles,setShareFiles]=useState<number[]>([]),[preview,setPreview]=useState<Record<string,string>>({});
  const [notes,setNotes]=useState<Note[]>([]),[compose,setCompose]=useState(false),[text,setText]=useState(""),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[progress,setProgress]=useState("");
  const visibleNotes = shownReports(notes, kindFilter, recipientFilter);
  const imageInput=useRef<HTMLInputElement>(null),fileInput=useRef<HTMLInputElement>(null),lock=useRef(false),request=useRef({id:"",fingerprint:""});
  const services=getNotificationServices();
  // إسطبلي (D-130، P-070): الصندوق لمن له «إرسال الإشعارات والرد على البلاغات»، ومنهم موظف شُغّل له.
  const inbox=can(actor,"messages");
  // مشاركة المرفقات نفسها تحتاج تطبيق الجوال؛ في المتصفح يُنسخ نص البلاغ وتُنزَّل المرفقات من البلاغ.
  const native=Capacitor.isNativePlatform();
  useEffect(()=>{
    setNotes([]);
    if(!inbox || !actor.dataReady || !services)return;
    return onSnapshot(query(collection(services.db,...services.path("appFeedback")),orderBy("createdAt","desc"),limit(100)),snap=>{
      setNotes(snap.docs.map(d => {
        const note = {id:d.id, ...d.data()} as Note;
        if (note.destination === "stable" && note.files) {
          note.files = note.files.map(file => file.name === "صورة البلاغ." + file.extension
            ? {...file, name: t("reportPhotoName", {extension: file.extension})} : file);
        }
        return note;
      }).filter(n=>n.syncState!=="draft"));
    },()=>setError(t("unableToLoadReportsCheckYourConnection")));
  },[actor.uid,actor.role,inbox,actor.dataReady,services?.db,services?.stableId]);
  function select(list: FileList | null) {
    try { const next=[...files,...Array.from(list||[])]; fileValidation(next);setFiles(next);setError(""); }
    catch(e){setError(errorText(e));}
  }
  async function work(fn:()=>Promise<void>) {
    if(lock.current)return;lock.current=true;setBusy(true);onBusy(true);setError("");setNotice("");
    try { await fn(); }catch(e){setError(errorText(e));}finally{lock.current=false;setBusy(false);onBusy(false);setProgress("");}
  }
  async function submit(e:React.FormEvent) {
    e.preventDefault();
    await work(async()=>{
      if (!kind) throw new Error(t("chooseReportType"));
      fileValidation(files);if(!text.trim()&&!files.length)throw new Error(t("enterAReportOrAttachAFile"));
      setProgress(t("preparingAttachments"));
      const buffers=await Promise.all(files.map(f=>f.arrayBuffer()));
      const metadata=await Promise.all(files.map(async(f,i)=>({name:f.name,size:f.size,mime:f.type,sha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffers[i]))).map(x=>x.toString(16).padStart(2,"0")).join("")})));
      const manifest={kind,title:title.trim(),text:text.trim(),files:metadata,version:RELEASE_VERSION},fingerprint=JSON.stringify(manifest);
      if(request.current.fingerprint!==fingerprint)request.current={id:crypto.randomUUID(),fingerprint};
      const id=request.current.id;
      const created=await feedbackCommand({action:"create",id,...manifest});
      let sent=0;const total=files.reduce((n,f)=>n+f.size,0);
      if(created.syncState==="draft") for(let i=0;i<files.length;i++)for(let start=0,chunk=0;start<buffers[i].byteLength;start+=chunkSize,chunk++){
        const bytes=new Uint8Array(buffers[i].slice(start,start+chunkSize));
        await feedbackCommand({action:"upload",id,file:i,chunk,base64:base64(bytes)});
        sent+=bytes.length;setProgress(t("feedbackText4", {value1: displayNumber(Math.round(sent/total*100))}));
      }
      setProgress(t("savingReport"));await feedbackCommand({action:"submit",id});
      setCompose(false);setKind("");setText("");setTitle("");setFiles([]);request.current={id:"",fingerprint:""};
      setNotice(t("reportSentToPlatformAdministration"));
    });
  }
  async function download(note:Note,index:number) {
    await work(async()=>{
      const file=await feedbackCommand({action:"download",id:note.id,file:index});
      file.name = note.files[index]?.name ?? file.name;
      if(String(file.mime).startsWith("image/")&&!/heic|heif/i.test(file.mime)){setPreview(old=>({...old,[note.id+"_"+index]:"data:"+file.mime+";base64,"+file.base64}));return;}
      if(native){
        const saved=await Filesystem.writeFile({directory:Directory.Cache,...sharedFile("feedback-"+note.id+"-"+index+"-"+file.name.replace(/[^\p{L}\p{N}._-]/gu,"_")),data:file.base64});
        await Share.share({title:file.name,files:[saved.uri]});
      }else{
        const bytes=Uint8Array.from(atob(file.base64),(x:string)=>x.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:file.mime||"application/octet-stream"}));
        const a=document.createElement("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
    });
  }
  async function copy(note:Note,selected:number[]=[]){await work(async()=>{
    const value=t("feedbackText3", {value1: note.inquiry ? t("visitorQuestion") : reportKindLabel(note.kind), value2: reportRecipientLabel(note), value3: note.title||"", value4: note.text||t("attachmentsOnly"), value5: statusNames[note.status]||note.status, value6: note.version ? t("version4") + note.version : ""});
    if(native){
      const uris:string[]=[];
      for (const index of selected) {
        const file = await feedbackCommand({action:"download", id:note.id, file:index});
        const name = note.files[index]?.name ?? file.name;
        const saved = await Filesystem.writeFile({directory:Directory.Cache,
          ...sharedFile("feedback-share-" + note.id + "-" + index + "-" + name.replace(/[^\p{L}\p{N}._-]/gu,"_")),
          data:file.base64});
        uris.push(saved.uri);
      }
      await Share.share({title:note.title||t("feedbackText2", {value1: BRAND.name}),text:value,...(uris.length?{files:uris}:{})});
    }else{if(selected.length)throw new Error(t("downloadAttachmentsFromTheReportToShare"));await navigator.clipboard.writeText(value);}
    setNotice(native?t("selectedReportReadyToShare"):t("selectedReportCopiedForSharing"));setSharing("");
  });}
  if (!inbox || actor.disabled || !actor.dataReady) return null;
  return <div className="feedback-panel" dir={interfaceDirection}>
    {notice&&<p className="notice" role="status">{notice}</p>}
    {error&&<p className="notice error" role="alert">{error}</p>}
    {compose ? <form onSubmit={e=>void submit(e)} aria-label={t("openReport")}><fieldset disabled={busy}>
      <button className="text-link" type="button" onClick={()=>setCompose(false)}><ArrowRight size={16}/>{t("backToReports2")}</button>
      <ReportKindSelect value={kind} onChange={setKind}/>
      <p className="muted">{t("recipientPlatformAdministration")}</p>
      <label className="field"><span>{t("reportTitle")}</span><input maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="field"><span>{t("reportDetails")}</span><textarea maxLength={6000} rows={5} value={text} onChange={e=>setText(e.target.value)} placeholder={t("describeWhatYouNoticedInTheApp")}/></label>
      <input ref={imageInput} hidden aria-label={t("chooseReportImages")} type="file" accept="image/*" multiple onChange={e=>{select(e.target.files);e.target.value="";}}/>
      <input ref={fileInput} hidden aria-label={t("chooseReportAttachments")} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.mp4,.mp3,.m4a,.wav" onChange={e=>{select(e.target.files);e.target.value="";}}/>
      <div className="actions"><button className="button outline" type="button" onClick={()=>imageInput.current?.click()}><ImagePlus size={18}/>{t("addImage")}</button><button className="button outline" type="button" onClick={()=>fileInput.current?.click()}><Paperclip size={18}/>{t("addFile")}</button></div>
      {files.map((f,i)=><div className="feedback-file" key={f.name+f.size+i}><AttachmentPreview file={f}/><span><bdi>{f.name}</bdi><small>{displayNumber(Math.ceil(f.size/1024))} {t("kb")}</small></span><button type="button" aria-label={t("feedbackText1", {value1: f.name})} onClick={()=>setFiles(files.filter((_,index)=>index!==i))}><X size={18}/></button></div>)}
      <p className="small muted">{t("upTo5Attachments10MbPer")}</p>
      {progress&&<p role="status">{progress}</p>}
      <button className="button gold" type="submit" disabled={busy||!kind||(!text.trim()&&!files.length)}><Send size={17}/>{busy?t("sending"):t("sendReport2")}</button>
    </fieldset></form> : <>
      <button className="button gold" disabled={busy} onClick={()=>{setCompose(true);setError("");setNotice("");}}><Plus size={18}/>{t("openReport")}</button>
      <ReportKindSelect filter value={kindFilter} onChange={setKindFilter}/>
      <ReportRecipientFilter value={recipientFilter} onChange={setRecipientFilter}/>
      {!visibleNotes.length&&<p className="muted">{t(notes.length ? "noMatches" : "noFeedbackSentYet")}</p>}
      {visibleNotes.map(note=><section className="feedback-note" key={note.id}>
        <div className="spread"><b>{note.visitorNameFallback ? t("visitor") : note.createdByName}</b><span className="pill">{statusNames[note.status]||t("new2")}</span></div>
        <p className="small muted">{displayDate(note.createdAt)}{note.version && <> {t("version3")} <bdi>{note.version}</bdi></>}</p>
        <small>{note.inquiry ? t("visitorQuestion") : reportKindLabel(note.kind)} · {reportRecipientLabel(note)}</small>
        {/* إسطبلي (D-127، العطل 12): سؤال الزائر سؤال لا بلاغ، والرد عليه يصله بنصه. */}
        {!note.inquiry&&<h3>{note.title||t("report2")}</h3>}<p className="feedback-note-text">{note.text||t("attachmentsOnly")}</p>
        {(note.files||[]).map((file,index)=><button className="feedback-file" key={index} disabled={busy} onClick={()=>void download(note,index)}><Paperclip size={18}/><span><bdi>{file.name}</bdi><small>{displayNumber(Math.ceil(file.size/1024))} {t("kb")}</small></span></button>)}
        {(note.files||[]).map((file,index)=>preview[note.id+"_"+index]&&<img className="feedback-full-image" key={index} src={preview[note.id+"_"+index]} alt={file.name}/>)}
        {/* إسطبلي (الجولة ٢٩، D64): أُزيلت «محفوظة / Saved» فوق ملاحظة الحل: بلا معنى بجانب حالة البلاغ. */}
        {note.resolution&&<p className="notice">{note.inquiry?t("answerLabel"):t("resolutionNote")} <bdi dir="auto">{note.resolution}</bdi></p>}
        {note.status!=="resolved" && resolving!==note.id && <button className="button outline" onClick={()=>{setResolving(note.id);setResolution("");}}>{note.inquiry?t("answerQuestion"):t("resolved3")}</button>}
        <label className="field"><span>{note.inquiry?t("questionStatus"):t("reportStatus")}</span><select data-filter="" disabled={busy} value={resolving===note.id?"resolved":note.status} onChange={e=>{const value=e.target.value;if(value==="resolved"){if(note.status!=="resolved"||resolving!==note.id){setResolving(note.id);setResolution(note.resolution||"");}}else{setResolving("");void work(async()=>{await feedbackCommand({action:"status",id:note.id,status:value});});}}}>{Object.entries(statusNames).map(([key,value])=><option value={key} key={key}>{value}</option>)}</select></label>
        {resolving===note.id&&<div><label className="field"><span>{note.inquiry?t("answerToQuestion"):t("resolutionNoteOptional")}</span><textarea value={resolution} onChange={e=>setResolution(e.target.value)} maxLength={2000} placeholder={note.inquiry?"":t("reportResolved")}/></label><div className="actions"><button className="button gold" disabled={busy||(!!note.inquiry&&!resolution.trim())} onClick={()=>void work(async()=>{await feedbackCommand({action:"status",id:note.id,status:"resolved",resolution:resolution.trim()||t("reportResolved")});setResolving("");setNotice(note.inquiry?t("answerSent"):t("reportMarkedAsResolved"));})}>{note.inquiry?t("sendAnswer"):t("save")}</button><button className="button outline" type="button" disabled={busy} onClick={()=>setResolving("")}>{t("cancel")}</button></div></div>}
        <div className="actions"><button className="button outline" disabled={busy} onClick={()=>{setSharing(note.id);setShareFiles([]);}}><Copy size={16}/>{t("shareThisReport")}</button></div>
        {sharing===note.id&&<section className="notice" data-filter=""><p>{t("shareSelectedReport")} {note.title||note.text.slice(0,60)}</p>{native&&(note.files||[]).map((file,index)=><label className="check-field" key={index}><input type="checkbox" checked={shareFiles.includes(index)} onChange={e=>setShareFiles(e.target.checked?[...shareFiles,index]:shareFiles.filter(x=>x!==index))}/><bdi dir="auto">{file.name}</bdi></label>)}<button className="button gold" disabled={busy} onClick={()=>void copy(note,shareFiles)}>{t("shareSelected")}</button><button className="button outline" onClick={()=>setSharing("")}>{t("cancel")}</button></section>}
      </section>)}
    </>}
  </div>;
}
