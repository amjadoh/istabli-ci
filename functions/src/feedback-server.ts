import { createHash } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import { onCall } from "firebase-functions/v2/https";
import { FEEDBACK_LIMITS as L, FEEDBACK_ACCOUNT_DAY, feedbackManifest } from "./feedback-policy";
import { businessDay } from "./dates";
import { feedbackResolvedAlert, alertTexts, storedAlertText } from "./alerts";
import { resolveAccess } from "./access";
import { stableIdOf, stablePath, memberPath } from "./stables";
import { trackingCode } from "./layer-rules";
import { ensureSwitch } from "./switches-server";
// إسطبلي: يعالج مالك الإسطبل ونائبه بلاغاته. يصل صاحب البلاغ تنبيه عند حلّه أول مرة.
const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
const validId = (id: any) => typeof id === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(id);
function check(value: unknown, message: string): asserts value { if (!value) throw new HttpsError("failed-precondition", message); }
export function feedbackFunctions(db: Firestore, verifiedAccount: (request: any) => Promise<any>) {
  async function fileBytes(base: string, id: string, file: any) {
    const chunks = await db.collection(`${base}/appFeedback`).doc(id).collection("files").doc(String(file.index)).collection("chunks").get();
    check(chunks.size === file.chunks, "رفع المرفق غير مكتمل؛ أعد المحاولة");
    const parts = new Map(chunks.docs.map(d => [d.id, d.data().base64]));
    const bytes = Buffer.concat(Array.from({ length: file.chunks }, (_, i) => Buffer.from(parts.get(String(i)) || "", "base64")));
    check(bytes.length === file.size && digest(bytes) === file.sha256, "المرفق لا يطابق الملف الأصلي؛ أعد رفعه");
    return bytes;
  }
  const appFeedback = onCall({ region: process.env.FUNCTIONS_REGION || "us-central1", invoker: "public", maxInstances: 3, memory: "512MiB", timeoutSeconds: 120 }, async request => {
    const {identity}=await verifiedAccount(request);
    const stableId = stableIdOf(request.data), base = stablePath(stableId), notes = db.collection(`${base}/appFeedback`);
    const member = db.doc(memberPath(stableId, request.auth!.uid));
    const user = await member.get();
    function requireManager(profile?: Record<string, any>) {
      try {
        if (resolveAccess(identity, profile) === "admin") return;
      } catch (error) {
        throw new HttpsError("permission-denied", error instanceof Error ? error.message : "الدخول غير مسموح");
      }
      throw new HttpsError("permission-denied", "ملاحظات التطبيق لمالك الإسطبل ونائبه فقط");
    }
    // إسطبلي (D-130، P-070): صندوق البلاغات بمفتاح «إرسال الإشعارات والرد على البلاغات»، ويقدر يُفتح للموظف.
    async function requireInbox(tx: Transaction, profile?: Record<string, any>) {
      const only = "ملاحظات التطبيق لمالك الإسطبل ونائبه فقط";
      try {
        const role = resolveAccess(identity, profile);
        if (role !== "admin" && role !== "employee") throw new Error(only);
        await ensureSwitch(tx, db, stableId, profile!, "messages", only);
      } catch (error) {
        throw new HttpsError("permission-denied", error instanceof Error ? error.message : only);
      }
    }
    const { action, id, stableId: _stable, ...data } = request.data || {};
    // بلاغ الإدارة لمدير المنصة (create وupload وsubmit) حق ثابت (P-071)؛ والرد وتنزيل المرفق من الصندوق.
    if (action === "status" || action === "download") await db.runTransaction(async tx => requireInbox(tx, (await tx.get(member)).data()));
    else requireManager(user.data());
    check(validId(id), "معرف الملاحظة غير صحيح");
    const ref = notes.doc(id), now = new Date().toISOString();
    if (action === "create") {
      let manifest: ReturnType<typeof feedbackManifest>;
      // رسالة التحقق تصل للمدير كما هي بدل خطأ عام.
      try { manifest = feedbackManifest(data); }
      catch (error) { throw new HttpsError("invalid-argument", error instanceof Error ? error.message : "بيانات البلاغ غير صحيحة"); }
      const fingerprint = digest(JSON.stringify(manifest));
      await db.runTransaction(async tx => {
        const old = await tx.get(ref);
        if (old.exists) {
          const saved = old.data()!;
          const { kind, ...legacy } = manifest;
          const same = saved.fingerprint === fingerprint || (!saved.kind && kind === "problem" && saved.fingerprint === digest(JSON.stringify(legacy)));
          check(same && saved.createdBy === request.auth!.uid, "معرف ملاحظة مستخدم");
          return;
        }
        const usage = db.doc(base + "/feedbackUsage/" + request.auth!.uid + "_" + businessDay(now));
        // إسطبلي: حد يومي للحساب عبر كل إسطبلاته (عدد الملاحظات وحجم مرفقاتها)، لا لكل إسطبل وحده.
        const accountUsage = db.doc("feedbackAccountUsage/" + request.auth!.uid + "_" + businessDay(now));
        const quota = await tx.get(usage), account = await tx.get(accountUsage);
        const bytes = manifest.files.reduce((n: number, f: { size: number }) => n + f.size, 0);
        check(Number(quota.data()?.count || 0) < 15, "وصلت إلى حد الملاحظات اليوم؛ تابع الملاحظات السابقة أو حاول غدًا");
        check(Number(account.data()?.count || 0) < FEEDBACK_ACCOUNT_DAY.notes, "وصلت إلى حد الملاحظات اليوم؛ تابع الملاحظات السابقة أو حاول غدًا");
        check(Number(account.data()?.bytes || 0) + bytes <= FEEDBACK_ACCOUNT_DAY.bytes, "وصلت إلى حد حجم المرفقات اليوم؛ أرسل الملاحظة بلا مرفقات أو حاول غدًا");
        tx.set(usage, { count: Number(quota.data()?.count || 0) + 1 });
        tx.set(accountUsage, { count: Number(account.data()?.count || 0) + 1, bytes: Number(account.data()?.bytes || 0) + bytes });
        tx.create(ref, { ...manifest, fingerprint, createdBy: request.auth!.uid,
          createdByName: String(user.data()?.displayName || "إدارة الإسطبل"), createdAt: now,
          syncState: "draft", status: "new" });
      });
      return { ok: true, syncState: (await ref.get()).data()?.syncState };
    }
    const snap = await ref.get(); check(snap.exists, "الملاحظة غير موجودة"); const note = snap.data()!;
    if (action === "upload") {
      check(note.createdBy === request.auth!.uid && note.syncState === "draft", "لا يمكن تغيير مرفقات الملاحظة المرسلة");
      const file = note.files?.[data.file];
      check(Number.isSafeInteger(data.file) && file && Number.isSafeInteger(data.chunk) && data.chunk >= 0 && data.chunk < file.chunks, "جزء المرفق غير صحيح");
      check(typeof data.base64 === "string" && /^[A-Za-z0-9+/]*={0,2}$/.test(data.base64) && data.base64.length <= L.chunkBytes * 4 / 3 + 4, "بيانات المرفق غير صحيحة");
      const bytes = Buffer.from(data.base64, "base64"), expected = Math.min(L.chunkBytes, file.size - data.chunk * L.chunkBytes);
      check(bytes.length === expected && bytes.toString("base64") === data.base64, "حجم جزء المرفق غير صحيح");
      const chunkRef = ref.collection("files").doc(String(data.file)).collection("chunks").doc(String(data.chunk));
      await db.runTransaction(async tx => {
        const current = await tx.get(ref), old = await tx.get(chunkRef);
        check(current.data()?.syncState === "draft", "الملاحظة مرسلة ولا تقبل تغيير المرفقات");
        if (old.exists) check(old.data()?.base64 === data.base64, "لا يمكن استبدال مرفق بمعرف رفع سابق");
        else tx.create(chunkRef, { base64: data.base64 });
      });
      return { ok: true };
    }
    if (action === "submit") {
      check(note.createdBy === request.auth!.uid, "لا يمكن إرسال مسودة حساب آخر");
      if (note.syncState !== "draft") return { ok: true, queued: true };
      for (const file of note.files || []) await fileBytes(base, id, file);
      const managers=await db.collection(base+"/users").where("role","==","admin").get();
      await db.runTransaction(async tx => {
        const current = await tx.get(ref);
        if (current.data()?.syncState === "draft") {
          tx.update(ref, { syncState: "queued", submittedAt: now });
          // إسطبلي (قرار أمجد 2026-11-19): البلاغ التقني يصل أيضاً لمشرف المنصة في «البلاغات» برقم متابعة.
          const reportId = digest("feedback\u0000" + stableId + "\u0000" + id).slice(0, 24), tracking = trackingCode(reportId);
          const attachments = (note.files || []).length;
          tx.set(db.doc("platformReports/" + reportId), {
            uid: request.auth!.uid, email: String(user.data()?.email || ""), kind: note.kind || "problem",
            text: (`[بلاغ من إدارة الإسطبل: ${note.createdByName}] ` + String(note.text || note.title || "") + (attachments ? ` (مرفقات: ${attachments}، تُفتح من الإسطبل)` : "")).slice(0, 1000),
            path: "/", tracking, status: "new", createdAt: now, stableId, feedbackId: id,
          });
          tx.set(db.doc("platformInbox/report_" + reportId), { type: "report", tracking, read: false, createdAt: now });
          for(const admin of managers.docs)if(admin.data().role==="admin"&&!admin.data().disabled&&admin.data().membershipApproved===true)
            tx.create(admin.ref.collection("staffAlerts").doc(digest("feedback_"+id).slice(0,40)),{key:"feedback_"+id,kind:"app_feedback",...storedAlertText(alertTexts({title:"بلاغ جديد على التطبيق",body:note.createdByName+" · "+(note.title||String(note.text||"").slice(0,100))},{title:"New app report",body:note.createdByName+" · "+(note.title||String(note.text||"").slice(0,100))}),admin.get("language")),page:"feedback",feedbackId:id,userId:admin.id,read:false,createdAt:now,deliveryState:"pending"});
        }
      });
      return { ok: true, queued: true };
    }
    if (action === "status") {
      check(["new", "discussion", "resolved"].includes(data.status), "حالة الملاحظة غير صحيحة");
      const resolution=String(data.resolution||"").trim().slice(0,2000);
      check(data.status!=="resolved"||resolution,note.inquiry?"اكتب الرد على السؤال":"اكتب ملاحظة الحل");
      await db.runTransaction(async tx=>{
        await requireInbox(tx, (await tx.get(member)).data());
        const current=await tx.get(ref);check(current.exists,"الملاحظة غير موجودة");const old=current.data()!;
        const changed=old.status!==data.status || (old.resolution||'')!==resolution;
        // Tell the reporter once, the first time the report becomes resolved.
        // إسطبلي (D-127): وتعديل الرد على سؤال يحدّث نصه عند صاحبه ويعيده غير مقروء.
        const reanswered=!!old.inquiry&&data.status==="resolved"&&changed&&!!old.resolvedNotifiedAt;
        const notify=reanswered||data.status==="resolved"&&old.status!=="resolved"&&!old.resolvedNotifiedAt&&validId(String(old.createdBy||""));
        const reporter=notify?await tx.get(db.doc(memberPath(stableId,old.createdBy))):null;
        const alertRef=reporter?.exists?reporter.ref.collection("staffAlerts").doc(digest("feedback_resolved_"+id).slice(0,40)):null;
        const existingAlert=alertRef?await tx.get(alertRef):null;
        const alert=feedbackResolvedAlert({id,title:old.title,text:old.text,createdBy:old.createdBy,inquiry:old.inquiry===true,resolution},now,reporter?.get("language")==="en"?"en":"ar");
        if(alertRef&&!existingAlert?.exists)tx.create(alertRef,alert);
        else if(alertRef&&reanswered)tx.update(alertRef,{title:alert.title,body:alert.body,texts:alert.texts,answer:resolution,read:false,createdAt:now});
        if(notify)tx.update(ref,{resolvedNotifiedAt:now});
        // تكرار الطلب نفسه (إعادة محاولة بعد انقطاع) لا يضيف شيئاً إلى سجل الحالة.
        if(!changed)return;
        const history=old.statusHistory||[];
        check(history.length<500,'سجل الحالة ممتلئ؛ يحتاج أرشفة قبل تغييره');
        tx.update(ref,{status:data.status,resolution,updatedAt:now,updatedBy:request.auth!.uid,
          statusHistory:[...history,{from:old.status,to:data.status,resolution,at:now,by:request.auth!.uid}]});
      });
      return { ok: true };
    }
    if (action === "download") {
      const file = note.files?.[data.file]; check(Number.isSafeInteger(data.file) && file, "المرفق غير موجود");
      return { base64: (await fileBytes(base, id, file)).toString("base64"), name: file.name, mime: file.mime };
    }
    throw new HttpsError("invalid-argument", "عملية ملاحظة غير معروفة");
  });
  return { appFeedback };
}
