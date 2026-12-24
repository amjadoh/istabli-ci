import { createHash } from "node:crypto";
import type { Auth } from "firebase-admin/auth";
import { FieldPath, type Firestore, type Transaction, type Query, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import {isPlatformAdmin} from "./layer-text";
import {businessDay} from "./dates";
import {operationalFollowUp} from "./follow-up";
import {monthlyOverview} from "./monthly-overview";
import {horseAccount, ownerPeriodsOf} from "./accounts";
import {visitorBalance} from "./services";
import { emptyState,OPEN_REQUEST,collections,type State } from "./domain";
import { normalizeRecord,storageCollection } from "./records";
import { packStored, unpackStored } from "./stored-pack";

const removed = "حساب محذوف";
function deletedLabel(value:unknown) {
  const name=String(value || "").trim();
  return !name || name===removed || name.endsWith(" ("+removed+")") ? name || removed : name+" ("+removed+")";
}
/** على الإسطبل مصروف غير مسدد حتى اليوم؟ توقع النقد يعد الأشهر المحفوظة بتعريفاتها، والنظرة الشهرية تعد المتكرر من أول شهر له ولو لم يُحفظ: أيهما وجد مبلغًا يكفي (T-132 يوحّدهما). */
export const stableOwes = (state: State, day: string) => operationalFollowUp(state, day).forecast.payables.total > 0 || monthlyOverview(state, day.slice(0, 7), day).unpaid > 0;
type Scope = { sid: string; ownerIds: string[]; ownerNames: string[] };
const jobRef = (db: Firestore, uid: string) => db.doc("users/"+uid);
export async function requireActiveAccount(db: Firestore, tx: Transaction, uid: string) {
  if ((await tx.get(jobRef(db, uid))).data()?.deleting === true)
    throw new HttpsError("failed-precondition", "حسابك قيد الحذف");
}

export async function requestDeletion(db: Firestore, uid: string, email: string, confirmation: unknown,stableNames:Record<string,string>={}) {
  if(isPlatformAdmin(process.env.PLATFORM_ADMIN_EMAILS,email,true)) throw new HttpsError("failed-precondition","لحذف حساب مشرف المنصة تواصل مع الدعم.");
  if (confirmation !== "حذف") throw new HttpsError("invalid-argument", "اكتب كلمة حذف للتأكيد");
  const job = jobRef(db, uid);
  await db.runTransaction(async tx => {
    if ((await tx.get(job)).data()?.deleting === true) return;
    const indexed = await tx.get(job.collection("memberships"));
    const historical = await tx.get(db.collectionGroup("users").where("uid", "==", uid));
    const ids = new Set(indexed.docs.map(d => d.id));
    for (const doc of historical.docs) {
      const p = doc.ref.path.split("/");
      if (p.length === 4 && p[0] === "stables" && p[3] === uid) ids.add(p[1]);
    }
    for(const [group,field] of [["owners","linkedUserId"],["bookings","visitorId"],["registrationRequests","applicantId"],["visitorAccounts","visitorId"],["horses","ownerId"]]) {
      const history=await tx.get(db.collectionGroup(group).where(field,"==",uid).select());
      for(const doc of history.docs) {
        const path=doc.ref.path.split("/");
        if(path.length===4 && path[0]==="stables") ids.add(path[1]);
      }
    }
    const scopes: Scope[] = [], suspend: string[] = [];
    let nameNeeded: {sid:string;name:string} | undefined;
    for (const sid of ids) {
      const base = db.collection("stables").doc(sid);
      const me = (await tx.get(base.collection("users").doc(uid))).data();
      if (me?.primary && !me.deleted) {
        const others = (await tx.get(base.collection("users").select("role", "primary", "disabled", "deleted")))
          .docs.filter(d => d.id !== uid && !d.get("deleted"));
        // إسطبلي (الجولة ٢٥): لا يوجد إجراء لنقل ملكية الإسطبل؛ الرسالة تقول ما يحل المانع فعلًا: إزالة الأعضاء من «الأعضاء» (انظر manageMember «delete»).
        if (others.length)
          throw new HttpsError("failed-precondition", "أنت مالك الإسطبل وفيه أعضاء آخرون. أزِلهم أولًا من «الأعضاء» (من له خيل نشطة تُخرج خيله قبل إزالته)، ثم احذف حسابك.");
        for(const group of ["horses","bookings"]) if(!(await tx.get(base.collection(group).limit(1))).empty)
          throw new HttpsError("failed-precondition","في الإسطبل سجلات خيل أو حجوزات، فلا يُحذف حساب مالكه من التطبيق. أرسل بلاغًا من قائمة اسمك لنراجع ذلك معك.");
        const stableName=(await tx.get(base)).get("name");
        // إسطبلي: تأكيد اسم الإسطبل يُطلب بعد التحقق من كل الموانع في كل الإسطبلات، فلا يكتب المستخدم الاسم ثم يُرفض لسبب آخر.
        if(!nameNeeded && (!stableName || !stableNames || !Object.prototype.hasOwnProperty.call(stableNames,sid) || stableNames[sid]!==stableName))
          nameNeeded={sid,name:stableName || ""};
        suspend.push(sid);
      }
      const linked = await tx.get(base.collection("owners").where("linkedUserId", "==", uid));
      const ownerIds = new Set(linked.docs.map(d => d.id));
      const ownerNames = new Set(linked.docs.map(d => d.get("displayName")).filter(Boolean));
      if (me?.role === "owner") {
        const id = me.ownerRecordId || uid;
        const current = (await tx.get(base.collection("owners").doc(id))).data();
        if (!current?.linkedUserId || current.linkedUserId === uid) {
          ownerIds.add(id);
          if (current?.displayName) ownerNames.add(current.displayName);
          if (me.displayName) ownerNames.add(me.displayName);
        }
      }
      const day=businessDay(new Date().toISOString()), state=emptyState();
      for(const group of ["horses","ownerPeriods","income","expenses","settings","visitorAccounts","registrationRequests","bookings","expensePayments","financialPeriods"] as const) {
        const snapshot=await tx.get(base.collection(storageCollection(group)));
        state[group]=snapshot.docs.map(doc=>normalizeRecord(group,doc.id,doc.data()));
      }
      const own=(id:string)=>ownerIds.has(id) || id===uid;
      if(state.bookings.some(b=>(b.visitorId===uid || own(b.ownerId)) && ["pending","confirmed"].includes(b.status)))
        throw new HttpsError("failed-precondition","لديك حجز لم يُحسم. افتح حجوزاتك لإلغائه أو تواصل مع الإسطبل.");
      if(state.registrationRequests.some(r=>(r.applicantId===uid || own(r.ownerId)) && OPEN_REQUEST.includes(r.status)))
        throw new HttpsError("failed-precondition","لديك طلب لم يُحسم. تواصل مع الإسطبل.");
      const horses=state.horses.filter(h=>own(h.ownerId));
      for(const h of horses) if(h.ownerId===uid) {ownerIds.add(uid);if(h.ownerName) ownerNames.add(h.ownerName);}
      if(horses.some(h=>h.status!=="archived")) throw new HttpsError("failed-precondition","اطلب من مالك الإسطبل إخراج الخيل المسجلة أولًا.");
      if(state.visitorAccounts.some(v=>(suspend.includes(sid) || v.visitorId===uid) && visitorBalance(v).balance>0) ||
        horses.some(h=>horseAccount(state,h,day,day).items.some(i=>i.dueDate<=day && i.remaining>0)) ||
        // إسطبلي (D-021): خيل انتقلت ملكيته وبقي على صاحب الحساب مبلغ منه («يبقى على المالك القديم»).
        state.horses.some(h=>[...new Set(ownerPeriodsOf(state,h).map(p=>String(p.ownerId)))].some(id=>own(id) && id!==String(h.ownerId) &&
          horseAccount(state,h,day,day,id).items.some(i=>i.dueDate<=day && i.remaining>0))) ||
        suspend.includes(sid) && stableOwes(state,day))
        throw new HttpsError("failed-precondition","يوجد مبلغ مستحق. سدّد أو تواصل مع الإسطبل.");
      scopes.push({sid, ownerIds: [...ownerIds], ownerNames: [...ownerNames]});
    }
    if (nameNeeded) throw new HttpsError("failed-precondition","اكتب اسم الإسطبل لتأكيد حذفه.",nameNeeded);
    for (const { sid } of scopes) tx.delete(db.doc("stables/"+sid+"/users/"+uid));
    for (const index of indexed.docs) tx.delete(index.ref);
    for (const sid of suspend) {
      tx.update(db.doc("stables/"+sid), {status:"suspended", createdBy:""});
      for (const path of ["publicStables/", "platformReviews/"]) {
        const ref = db.doc(path+sid);
        tx.delete(ref);
        for (const image of ["logo","cover"]) tx.delete(ref.collection("images").doc(image));
      }
    }
    tx.set(job, {deleting:true, scopes, removeStables:suspend, requestedAt:new Date().toISOString(), emailHash:createHash("sha256").update(email.trim().toLowerCase()).digest("hex")});
  });
}

// إسطبلي: المطابقة بالمعرّف داخل الإسطبل. تتضمن التقارير القديمة صفوف خيل بلا معرّف مالك.
export function redactNames(value: any, uid: string, owners: Set<string>, horses: Set<string>, names: Set<string>,retain=false): any {
  const label=(name:unknown)=>retain ? deletedLabel(name) : removed;
  if (Array.isArray(value)) return value.map(item => redactNames(item,uid,owners,horses,names,retain));
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const row: Record<string,any> = {};
  for (const [key, v] of Object.entries(value)) row[key] = redactNames(v,uid,owners,horses,names,retain);
  for (const key of Object.keys(row)) {
    if (key.endsWith("Name") && row[key.slice(0,-4)] === uid) row[key] = label(row[key]);
  }
  if ("ownerName" in row && (owners.has(row.ownerId) || (!row.ownerId && horses.has(row.id) && (names.has(row.ownerName) || names.has(String(row.ownerName).replace(/ \(حساب محذوف\)$/u,"")))))) row.ownerName = label(row.ownerName);
  // إسطبلي (D-127): اسم الزائر في سطر «سجل العمليات» (activityDetail).
  if ("personName" in row && (row.ownerId === uid || owners.has(row.ownerId))) row.personName = label(row.personName);
  if (row.visitorId === uid) {
    for (const field of ["displayName","visitorName"]) if (field in row) row[field] = label(row[field]);
    for (const field of ["phone","visitorPhone"]) if (field in row) row[field] = "";
  }
  return row;
}

async function* documents(query: Query) {
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    const page = await (last ? query.startAfter(last) : query).limit(100).get();
    yield* page.docs;
    if (page.size < 100) return;
    last = page.docs[page.docs.length - 1];
  }
}

export async function finishDeletion(db: Firestore, auth: Auth, uid: string,expired=false) {
  const job = expired ? jobRef(db,uid).collection("deletionArchive").doc("retention") : jobRef(db,uid), state = (await job.get()).data();
  if (!state?.deleting) return;
  const erase = async (query: Query) => {
    for await (const doc of documents(query)) await db.recursiveDelete(doc.ref);
  };
  const eraseDaily = async (path:string) => {
    const prefix = uid+"_";
    const query = db.collection(path).orderBy(FieldPath.documentId()).startAt(prefix+"0").endAt(prefix+"9");
    for await (const doc of documents(query))
      if (/^\d{4}-\d{2}-\d{2}$/.test(doc.id.slice(prefix.length))) await doc.ref.delete();
  };
  for (const scope of state.scopes as Scope[]) {
    const base = db.collection("stables").doc(scope.sid), owners = new Set(scope.ownerIds), horses = new Set<string>(), names = new Set(scope.ownerNames);
    if(!expired && state.removeStables?.includes(scope.sid)) {await db.recursiveDelete(base);continue;}
    for (const id of owners) {
      for (const h of (await base.collection("horses").where("ownerId","==",id).select().get()).docs) horses.add(h.id);
      for (const receipt of (await base.collection(storageCollection("income")).where("ownerId","==",id).select("horseId","ownerName").get()).docs) {
        if (receipt.get("horseId")) horses.add(receipt.get("horseId"));
        if (receipt.get("ownerName")) names.add(receipt.get("ownerName"));
      }
      const profile = base.collection("owners").doc(id);
      await db.runTransaction(async tx => {
        const row = (await tx.get(profile)).data();
        if (row && (!row.linkedUserId || row.linkedUserId === uid))
          tx.set(profile,{displayName:expired ? removed : deletedLabel(row.displayName),disabled:true,deleted:true,linkedUserId:""});
      });
    }
    for (const name of collections) {
      if (["users","owners"].includes(name)) continue;
      for await (const snap of documents(base.collection(storageCollection(name)))) {
        // إسطبلي (T-147): الاسم قد يكون داخل حقل مضغوط (لقطة الشهر)، فيُفك قبل الحجب ويُضغط بعده.
        const before = unpackStored(name, snap.data());
        const after = redactNames(before,uid,owners,horses,names,!expired);
        if (name === "registrationRequests" && (before.applicantId === uid || !before.applicantId && before.ownerId === uid)) {
          if (before.ownerId === uid) after.ownerName = expired ? removed : deletedLabel(before.ownerName);
          if ("notes" in before) after.notes = "";
        }
        if (JSON.stringify(before) !== JSON.stringify(after))
          await snap.ref.update(packStored(name, after),{lastUpdateTime:snap.updateTime});
      }
    }
    // إسطبلي (D-127): تنبيهات الإدارة بحجوزاته فيها اسمه نصًا («سارة: جلسة ركوب…») فتُحذف.
    for await (const person of documents(base.collection("users")))
      for (const id of new Set([uid,...owners])) await erase(person.ref.collection("staffAlerts").where("subjectId","==",id));
    if(!expired) {
      for(const [group,field,name] of [["termsAcceptances","uid","name"],["appFeedback","createdBy","createdByName"]]) {
        for await(const doc of documents(base.collection(group).where(field,"==",uid))) {
          if(doc.get(name) && doc.get(name)!==deletedLabel(doc.get(name)))
            await doc.ref.update({[name]:deletedLabel(doc.get(name))},{lastUpdateTime:doc.updateTime});
        }
      }
      await db.recursiveDelete(base.collection("users").doc(uid));
    }
    if(expired) await erase(base.collection("termsAcceptances").where("uid","==",uid));
    if(!expired) await eraseDaily(base.path+"/feedbackUsage");
  }
  if(expired) for await (const note of documents(db.collectionGroup("appFeedback").where("createdBy","==",uid))) {
    const base = note.ref.parent.parent;
    if (base) for await (const person of documents(base.collection("users")))
      await erase(person.ref.collection("staffAlerts").where("feedbackId","==",note.id));
    await db.recursiveDelete(note.ref);
  }
  if(expired) for await (const report of documents(db.collection("platformReports").where("uid","==",uid))) {
    await db.doc("platformInbox/report_"+report.id).delete();
    await report.ref.delete();
  }
  if(expired) {await job.delete();return;}
  for (const field of ["createdBy","recipientHash"])
    await erase(db.collection("invites").where("status","==","open").where(field,"==",field === "recipientHash" ? state.emailHash : uid));
  for (const name of ["feedbackAccountUsage","platformReportUsage"])
    await eraseDaily(name);
  for await (const device of documents(db.collection("pushDevices").where("userId","==",uid)))
    await db.runTransaction(async tx => { if ((await tx.get(device.ref)).get("userId") === uid) tx.delete(device.ref); });
  await db.doc("accountLimits/"+uid).delete();
  try { await auth.deleteUser(uid); }
  catch (error) { if ((error as {code?:string}).code !== "auth/user-not-found") throw error; }
  const expiry=new Date(state.requestedAt || Date.now());
  expiry.setUTCFullYear(expiry.getUTCFullYear()+3);
  const batch=db.batch();
  batch.set(job.collection("deletionArchive").doc("retention"),{deleting:true,scopes:state.scopes.filter((scope:Scope)=>!state.removeStables?.includes(scope.sid)),expiresAt:expiry.toISOString()});
  batch.delete(job);
  await batch.commit();
}
export async function purgeExpiredAccounts(db:Firestore,auth:Auth,now:string) {
  for await(const doc of documents(db.collectionGroup("deletionArchive").where("expiresAt","<=",now).orderBy("expiresAt"))) {
    const path=doc.ref.path.split("/");
    if(path.length===4 && path[0]==="users" && path[3]==="retention") await finishDeletion(db,auth,path[1],true);
  }
}
