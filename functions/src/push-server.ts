import { requireActiveAccount } from "./account-deletion";
import { createHash } from "node:crypto";
import { getMessaging } from "firebase-admin/messaging";
import { getAuth } from "firebase-admin/auth";
import { type Firestore, type DocumentReference, type Transaction, FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError, serverFailure } from "./localized-error";
import { onCall } from "firebase-functions/v2/https";
import { activeReceipt } from "./receipt-cash";
import { loadSwitches } from "./switches-server";
import { onDocumentCreated, onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { resolveAccess } from "./access";
import type { Row } from "./domain";
import { memberPath, stableIdOf, stablePath } from "./stables";
import { inviteTokenHash } from "./layer-rules";
import { slotStart } from "./services";
import { appointmentDue, bookingEvent, bookingTransition, deliverDevice, eventTag, eventText, INBOX_EVENTS, offerIsCurrent, offerKey, offerRevised, paymentEvent, paymentIsRecent, paymentTransition, pushCopy, pushMessage, pushRecipients, STORED_ALERTS, type PushEvent, type PushKind, type PushTransport } from "./push-events";
import { alertTexts, storedAlertText } from "./alerts";

export const pushKey = (key:string) => createHash("sha256").update(key).digest("hex");
const HOUR = 3600000;
const DAY = 24 * HOUR;
export const retentionExpiry = (now:number) => Timestamp.fromMillis(now + 30 * DAY);
export async function queueAppointment(db:Firestore,sid:string,booking:DocumentReference) {
  await db.runTransaction(async tx=>{
    const current=(await tx.get(booking)).data();
    if(!current || !appointmentDue(current,Date.now())) return;
    const slot=current.date+" "+current.time;
    const ref=db.doc(stablePath(sid)+"/pushReminders/"+pushKey("appointment:"+booking.id+":"+slot));
    if((await tx.get(ref)).exists) return;
    tx.create(ref,{event:bookingEvent("appointment",sid,booking.id,current),slot,expireAt:retentionExpiry(Date.now()),expiresAt:Timestamp.fromMillis(slotStart(current.date,current.time))});
  });
}
const production: PushTransport = async (token,message) => { await getMessaging().send({...message,token}); };
const simulated: PushTransport = async () => {};
export function pushFunctions(db:Firestore, options:{region:string;maxInstances:number},database:string,verify:(request:any)=>Promise<any>,
  transport:PushTransport = process.env.FUNCTIONS_EMULATOR === "true" || process.env.FIRESTORE_EMULATOR_HOST || process.env.GCLOUD_PROJECT?.startsWith("demo-") ? simulated : production) {
  const devices = db.collection("pushDevices");
  const updatePushDevice = onCall({...options,invoker:"public"},async request=>{
    const {u,identity}=await verify(request);
    const sid=request.data?.scope === "account" && request.data?.stableId === undefined ? undefined : stableIdOf(request.data);
    const {deviceId,token,action}=request.data;
    if (typeof deviceId!=="string" || !/^[a-f0-9-]{36}$/.test(deviceId)) throw new HttpsError("invalid-argument","معرّف الجهاز غير صالح");
    const ref=devices.doc(pushKey(deviceId));
    return db.runTransaction(async tx=>{
      await requireActiveAccount(db, tx, u.uid);
      if(sid){
        const member=await tx.get(db.doc(memberPath(sid,u.uid)));
        try { resolveAccess(identity,member.data()); } catch(e) {throw serverFailure(e,"الدخول غير مسموح","updatePushDevice","permission-denied");}
      }
      if(action==="remove"){
        const saved=await tx.get(ref);
        if(saved.data()?.userId===u.uid) tx.delete(ref);
      } else {
        if(typeof token!=="string" || token.length<20 || token.length>4096 || /\s/.test(token)) throw new HttpsError("invalid-argument","رمز الجهاز غير صالح");
        const lastSeenAt = Date.now();
        tx.set(ref,{userId:u.uid,token,lastSeenAt,expiresAt:lastSeenAt + 60 * DAY});
      }
      return {ok:true};
    });
  });
  /** إسطبلي (D-148، أحكام المراجعة، 3): العضو ما زال من مستلمي الحدث (عضويته وصفته وارتباط الوكيل بمالكه)؟ يُقرأ مع كتابة الإشعار ومع كل جهاز، لا من قائمة المستلمين الأولى. */
  const stillRecipient = async (tx:Transaction,event:PushEvent,uid:string) => {
    const member = (await tx.get(db.doc(memberPath(event.stableId,uid)))).data();
    return !!member && pushRecipients(event,[{...member,id:uid}]).length > 0;
  };
  /** `allowed`: شرط يُقرأ في معاملة كل جهاز قبل الإرسال إليه. */
  async function sendTo(uid:string,event:PushEvent,key:string,deadline:number,language: "ar"|"en" = "ar",allowed:(tx:Transaction)=>Promise<boolean> = async()=>true) {
    if (!Number.isFinite(deadline) || deadline <= Date.now()) return 0;
    const found=await devices.where("userId","==",uid).get();
    let sent=0;
    for (const device of found.docs) {
      const receipt=db.doc(stablePath(event.stableId)+"/pushDeliveries/"+pushKey(key+":"+uid+":"+device.id));
      const claim=await db.runTransaction(async tx=>{
        const [delivery,current]=await Promise.all([tx.get(receipt),tx.get(device.ref)]);
        if(!(await allowed(tx))) return {sent:false,token:""};
        if(delivery.exists && delivery.get("status") !== "retry"){
          if(delivery.get("status")==="sending" && Date.now()-delivery.get("startedAt") < 600000) throw new Error("الإشعار قيد الإرسال");
          return {sent:delivery.get("status")==="sent",token:""};
        }
        const data=current.data();
        const now = Date.now();
        // Older registrations stored auth_time + 7 days. The login is a lower bound on their last sighting.
        const activeUntil = Number(data?.expiresAt) + (data?.lastSeenAt === undefined ? 53*DAY : 0);
        const until = Math.min(deadline,Number(delivery.data()?.deadline ?? now+2*HOUR));
        if (!data || data.userId !== uid || !(activeUntil > now) || !(until > now)) return {sent:false,token:""};
        const claim = {status:"sending",startedAt:now,deadline:until};
        if (delivery.exists) tx.update(receipt,claim);
        else tx.create(receipt,{...claim,firstAttemptAt:now,expireAt:retentionExpiry(now)});
        return {sent:false,token:String(data.token),until};
      });
      if(!claim.token){if(claim.sent)sent++;continue;}
      let status: "dead" | "sent";
      try {
        const ttl = claim.until! - Date.now();
        if (ttl <= 0) { await receipt.update({status:"expired"}); continue; }
        status=await deliverDevice(claim.token,pushMessage(event,uid,eventTag(event),ttl,language),transport);
      } catch(error) {
        // A definitive service rejection can retry. For an ambiguous acknowledgement keep the claim.
        const code=(error as {code?:string}).code;
        if (["messaging/server-unavailable","messaging/internal-error","messaging/quota-exceeded",
          "messaging/message-rate-exceeded","messaging/device-message-rate-exceeded"].includes(code || ""))
          await receipt.update({status:"retry"});
        else await receipt.update({status:"unconfirmed"});
        throw error;
      }
      await db.runTransaction(async tx=>{
        const current=await tx.get(device.ref);
        if(status==="dead" && current.data()?.token===claim.token && current.data()?.userId===uid) tx.delete(device.ref);
        tx.update(receipt,{status,finishedAt:Timestamp.now()});
      });
      if(status==="sent") sent++;
    }
    return sent;
  }
  /** إسطبلي (D-127): حدث الطلب أو الحجز يُحفظ في «الإشعارات» لكل مستلم، فلا يضيع على من لم يفعّل إشعارات جهازه أو كان التطبيق مفتوحًا عنده.
   *  المعرّف من الحدث نفسه: إعادة المشغّل لا تكرره ولا تعيد «غير مقروء». */
  async function keepInInbox(event:PushEvent,key:string,recipients:Iterable<string>,languages:Map<string,unknown>,createdAt:string) {
    const kind = INBOX_EVENTS[event.kind];
    if (!kind) return;
    for (const uid of recipients) {
      const ref = db.doc(stablePath(event.stableId)+"/users/"+uid+"/staffAlerts/"+pushKey("inbox:"+key).slice(0,40));
      await db.runTransaction(async tx => {
        if ((await tx.get(ref)).exists || !(await stillRecipient(tx,event,uid))) return;
        tx.create(ref,{key:"inbox:"+key,kind,event:event.kind,...storedAlertText(alertTexts(eventText(event,"ar"),eventText(event,"en")),languages.get(uid)),
          page:pushCopy[event.kind][2],entityId:event.entityId || "",userId:uid,
          // صاحب الحجز المذكور اسمه في تنبيه الإدارة: حذف حسابه يزيل التنبيه (account-deletion).
          ...(event.kind === "invite_used" ? {subjectId:event.entityId || ""} : event.bookerName ? {subjectId:event.visitorId || event.ownerId || ""} : {}),read:false,createdAt,deliveryState:"pending"});
      });
    }
  }
  /** `current`: الحدث ما زال آخر ما جرى لصاحبه؛ يُسأل عنه قبل كل جهاز، فلا يغطي إشعار أقدم ما بعده. */
  async function notify(event:PushEvent,key:string,deadline:number,changeTime?:string,current:(tx:Transaction)=>Promise<boolean> = async()=>true) {
    const live = deadline > Date.now();
    if (!live && !INBOX_EVENTS[event.kind]) return 0;
    const members = db.collection(stablePath(event.stableId) + "/users");
    const direct = event.recipientId || event.visitorId || event.bookerId;
    let candidates;
    if (["booking_new","boarding_new","invite_used","booking_withdrawn"].includes(event.kind)) {
      const roles = ["invite_used","booking_withdrawn"].includes(event.kind) ? ["admin"] : ["admin","employee"];
      const groups = await Promise.all(roles.map(role => members.where("role","==",role).get()));
      candidates = groups.flatMap(group => group.docs);
    } else if (direct && !event.ownerId) {
      candidates = [await members.doc(direct).get()];
    } else if (event.ownerId) {
      const [legacy,linked] = await Promise.all([
        members.doc(event.ownerId).get(), members.where("ownerRecordId","==",event.ownerId).get(),
      ]);
      candidates = [legacy,...linked.docs];
    } else return 0;
    const rows = candidates.filter(d=>d.exists).map(d=>({...d.data(),id:d.id}));
    const recipients = new Set(pushRecipients(event,rows));
    if (!recipients.size) return 0;
    const languages=new Map<string,unknown>(candidates.map(snap=>[snap.id,snap.get("language")]));
    await keepInInbox(event,key,recipients,languages,changeTime && Number.isFinite(Date.parse(changeTime)) ? new Date(changeTime).toISOString() : new Date().toISOString());
    if (!live) return 0;
    if (changeTime) {
      // All recipients and devices share the first attempt, including devices first seen during a retry.
      const windowRef=db.doc(stablePath(event.stableId)+"/pushDeliveries/"+pushKey("event:"+key));
      deadline=await db.runTransaction(async tx=>{
        const prior=await tx.get(windowRef);
        if (prior.exists) return Math.min(deadline,Number(prior.get("deadline")));
        const now=Date.now();
        if (!(Date.parse(changeTime)+2*HOUR > now)) return 0;
        const until=Math.min(deadline,now+2*HOUR);
        tx.create(windowRef,{firstAttemptAt:now,deadline:until,expireAt:retentionExpiry(now)});
        return until;
      });
    }
    let sent=0;
    for (const uid of recipients) sent += await sendTo(uid,event,key,deadline,languages.get(uid)==="en"?"en":"ar",async tx=>await stillRecipient(tx,event,uid) && await current(tx));
    return sent;
  }
  async function sendInvite(email:string,event:PushEvent,key:string,deadline:number) {
    const invite = (await db.doc("invites/"+event.entityId).get()).data();
    if (!invite || invite.stableId !== event.stableId || invite.status !== "open" ||
        invite.recipientHash !== inviteTokenHash(email) || invite.expiresAt.toMillis() <= Date.now()) return 0;
    try {
      const account = await getAuth().getUserByEmail(email);
      if (account.emailVerified && !account.disabled)
        return await sendTo(account.uid,{...event,inviteToken:"addressed-"+event.entityId},key,deadline);
      return 0;
    } catch(error) {
      if ((error as {code?:string}).code === "auth/user-not-found") return 0;
      throw error;
    }
  }
  const opt={...options,database,retry:true};
  const bookingPush=onDocumentWritten({...opt,document:"stables/{sid}/bookings/{id}"},async event=>{
    const b=event.data?.after.data();
    if(!b) return;
    const kind=bookingTransition(event.data?.before.data(),b);
    if(appointmentDue(b,Date.now())) await queueAppointment(db,event.params.sid,event.data!.after.ref);
    if(!kind) return;
    // An older trigger may arrive after a subsequent cancellation.
    const current=await event.data!.after.ref.get();
    const latest=current.data();
    // «إلغاء الحضور» يصل ولو سُجّل الحجز من جديد قبل أن يعمل المشغّل: مبلغه وسببه من التغيير نفسه.
    if (kind!=="attendance_undone" && (!latest || latest.status!==b.status || latest.date!==b.date || latest.time!==b.time)) return;
    // إسطبلي (الجولة ٣٢، C-01): إلغاء رسوم عدم الحضور بعد موعد مضى؛ نافذة الإرسال ساعتان من التغيير (changeTime) لا موعد الحجز.
    const deadline = kind === "fee_waived" || kind === "attendance_undone" ? Infinity : slotStart(b.date,b.time);
    // إسطبلي (الجولة ٣٢، الإصلاح، R-2): المستلم صاحب الحجز الآن: مالك الخيل الحالي لحجز يتبع الخيل (bookingHolder).
    const horse = b.who==="owner" && b.horseId ? (await db.doc(stablePath(event.params.sid)+"/horses/"+b.horseId).get()).data() : undefined;
    await notify(bookingEvent(kind,event.params.sid,event.params.id,b,horse?.ownerId ? String(horse.ownerId) : undefined),event.id,deadline,event.time);
  });
  // إسطبلي (T-040): تسجيل دفعة المالك وتصحيحها وإلغاؤها، لمن دفعها (ولو مالكًا سابقًا للخيل) ولوكيله.
  const paymentPush=onDocumentWritten({...opt,document:"stables/{sid}/incomes/{id}"},async event=>{
    const r=event.data?.after.data();
    if(!r) return;
    const kind=paymentTransition(event.data?.before.data(),r);
    if(!kind || (kind==="payment_recorded" && !paymentIsRecent(r,event.time))) return;
    // المشغّل قد يتأخر، والدفعة قد تُصحّح أو تُلغى أثناء الإرسال: ما لم يعد آخر ما جرى لها لا يُرسل. التصحيح دفعة جديدة وتصير الأولى replaced.
    const ref=event.data!.after.ref,current=(saved?:Record<string,any>)=>!!saved && activeReceipt(saved as Row)===activeReceipt(r as Row);
    if(!current((await ref.get()).data())) return;
    await notify(paymentEvent(kind,event.params.sid,event.params.id,r),event.id,Infinity,event.time,async tx=>current((await tx.get(ref)).data()));
  });
  const requestNames=(row?:Record<string,any>)=>({...(row?.horseName ? {horseName:String(row.horseName)} : {}),...(row?.serviceName ? {serviceName:String(row.serviceName)} : {})});
  const boardingPush=onDocumentCreated({...opt,document:"stables/{sid}/registrationRequests/{id}"},async event=>{
    if(event.data?.data().status!=="pending") return;
    await notify({kind:"boarding_new",...requestNames(event.data?.data()),serviceAddition:event.data?.data().requestType==="service_add",timingChange:event.data?.data().requestType==="timing_change",stableId:event.params.sid,entityId:event.params.id},event.id,Infinity,event.time);
  });
  const boardingStatusPush = onDocumentUpdated({...opt,document:"stables/{sid}/registrationRequests/{id}"},async event=>{
    const after = event.data?.after.data();
    if (!after || after.declinedByOwner || (after.status === event.data?.before.data().status && !offerRevised(event.data?.before.data(), after))) return;
    const kinds = {approved:"boarding_approved",rejected:"boarding_rejected",awaiting_owner_approval:"boarding_offer"} as const;
    // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» المغلق تلقائيًا يُبلَّغ به مالك الخيل كالرفض بعنوانه. الإلغاء من المالك نفسه بلا تنبيه.
    const timingChange = after.requestType === "timing_change";
    const kind = timingChange && after.status === "closed" ? "boarding_rejected" : kinds[after.status as keyof typeof kinds];
    if (!kind || !offerIsCurrent(after, (await event.data!.after.ref.get()).data())) return;
    // Existing requests predate applicantId. The create command's receipt records the original applicant.
    const activity = after.applicantId ? undefined : (await db.doc(stablePath(event.params.sid)+"/activities/"+event.params.id).get()).data();
    const recipientId = after.applicantId || (activity?.action === "request.create" ? activity.performedBy : undefined);
    await notify({kind,...requestNames(after),serviceAddition:after.requestType==="service_add",...(offerRevised(event.data?.before.data(), after) ? {offerRevised:true} : {}),...(timingChange ? {timingChange,timingClosed:after.status==="closed"} : {}),stableId:event.params.sid,entityId:event.params.id,ownerId:after.ownerId,recipientId},
      offerKey(event.params.id,after,event.id),Infinity,event.time);
  });
  const staffAlertPush = onDocumentCreated({...opt,document:"stables/{sid}/users/{uid}/staffAlerts/{id}"},async event=>{
    const row = event.data?.data();
    // إسطبلي (D-127): سؤال الزائر والرد عليه محفوظان بنوعي البلاغ وحلّه مع inquiry، وإشعارهما بعنوان السؤال والرد لا البلاغ.
    const kind = (row?.inquiry && row.kind === "feedback_resolved" ? "feedback_answered" : row?.inquiry && row.kind === "app_feedback" ? "inquiry_new" : row?.attendance && row.kind === "employee_waiver" ? "employee_attendance" : row?.kind) as PushKind;
    if (!row || row.userId !== event.params.uid || !STORED_ALERTS.has(kind)) return;
    await notify({kind,...(["page_rejected","page_hidden","stable_suspended"].includes(row.kind) && row.reason ? {reason:String(row.reason)} : {}),stableId:event.params.sid,recipientId:event.params.uid,entityId:event.params.id},
      event.id,Infinity,event.time,kind==="app_feedback"||kind==="inquiry_new" ? async tx=>{
        const member=(await tx.get(db.doc(memberPath(event.params.sid,event.params.uid)))).data();
        return !!member && (await loadSwitches(tx,db,event.params.sid,member)).on.messages;
      } : undefined);
  });
  const inviteAcceptedPush=onDocumentUpdated({...opt,document:"invites/{id}"},async event=>{
    const after=event.data?.after.data();
    if(event.data?.before.data().status==="open" && after?.status==="used")
      // إسطبلي (D-131): يُحفظ في «الإشعارات» باسم من انضم ونوع عضويته، بلا بريد. اسم فيه بريد أو رابط لا يُعرض.
      await notify({kind:"invite_used",stableId:after.stableId,entityId:after.usedBy,memberRole:String(after.role || ""),
        ...(after.usedByName && !/[@/]/.test(String(after.usedByName)) ? {bookerName:String(after.usedByName)} : {})},event.id,Infinity,event.time);
  });
  const reminderPush=onDocumentCreated({...opt,document:"stables/{sid}/pushReminders/{id}"},async event=>{
    const ref=event.data?.ref;
    if(!ref) return;
    const doc=await ref.get(), row=doc.data();
    if(!row?.event || row.processedAt || row.sentAt || row.expiresAt.toMillis()<=Date.now()) return;
    const reminder={...row.event,stableId:event.params.sid} as PushEvent;
    if(reminder.kind==="appointment"){
      const b=(await db.doc(stablePath(event.params.sid)+"/bookings/"+reminder.entityId).get()).data();
      if(!b || b.status!=="confirmed" || b.date+" "+b.time!==row.slot) return;
    }
    const deadline = row.expiresAt.toMillis();
    const sent = reminder.kind === "invite_new"
      ? await sendInvite(row.recipientEmail,reminder,ref.id,deadline)
      : await notify(reminder,ref.id,deadline);
    await ref.update({processedAt:Timestamp.now(),sentDevices:sent,...(reminder.kind === "invite_new" ? {recipientEmail:FieldValue.delete()} : {}),...(sent ? {sentAt:Timestamp.now()} : {})});
  });
  return { updatePushDevice,bookingPush,boardingPush,inviteAcceptedPush,reminderPush,boardingStatusPush,staffAlertPush,paymentPush };
}
