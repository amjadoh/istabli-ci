import { requireActiveAccount } from "./account-deletion";
// إسطبلي (المرحلة ٣): طبقات ما قبل الدخول فوق الإسطبلات المعزولة.
// الشعار والغلاف (وثائق صور داخل الإسطبل، بلا خدمة تخزين)، روابط الدعوة، الصفحة العامة ونسخها المرقّمة،
// الانضمام كزائر، لوحة مشرف المنصة، و«بلّغ عن مشكلة».
// كل وظيفة تتحقق من الحساب (بريد مؤكَّد) ثم من عضوية الحساب في الإسطبل المطلوب داخل معاملتها. الاستثناءات الموثّقة:
// معاينة الدعوة (تكفي معرفة الرمز)، قبول الدعوة (الرمز + حساب موثّق)، الانضمام كزائر (إسطبل منشور فقط)،
// مشرف المنصة (بريده من إعداد الخادم)، والبلاغ (أي حساب موثّق).
import {createHash} from "node:crypto";
import {readReception} from "./layer-text";
import {businessDay as receptionDay} from "./dates";
import { Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import { onCall, type CallableRequest } from "firebase-functions/v2/https";
import { ensure } from "./domain";
import { termsGate } from "./terms";
import { activeMember, canInvite, resolveAccess, type AccountIdentity } from "./access";
import { ensureSwitch, inboxMembers, loadSwitches, platformSwitches } from "./switches-server";
import { why, type SwitchKey } from "./switches";
import {
  stableIdOf, stablePath, suspensionPath, memberPath, membershipPath, membershipIndex, filePath, pagePath, publicPath, termsPath,
  publicImagePath, reviewPath, reviewImagePath, invitePath, inboxPath, isSuspended,
} from "./stables";
import {
  InputError, LAYER_LIMITS, INVITE_ROLES, cleanText, safeName, safePhone, inviteExpiry, optionalText, cleanHttpsUrl, cleanMapUrl, readTermsDoc, cleanRequestId, decodeImage,
  derivedId, newInviteToken, isInviteToken, inviteTokenHash, inviteState, publicDocument, publicServices,
  readPage, pageSummary, isPlatformAdmin, trackingCode, dayKey, reportKind, reportPath, DEFAULT_TRANSPARENCY,
  publishedPageEvent, type PageState, type PageContent, type InviteRole,
} from "./layer-rules";

import { retentionExpiry } from "./push-server";
import { alertTexts, employeeInviteAlert, pageHiddenAlert, pageReviewAlert, platformReportResolvedAlert, stableSuspendedAlert, storedAlertText } from "./alerts";

type Verified = { u: { uid: string; email?: string; displayName?: string; phoneNumber?: string }; identity: AccountIdentity };
type Verify = (request: { auth?: { uid: string; token: any } }) => Promise<Verified>;
const KINDS = ["logo", "cover"] as const;
type Kind = (typeof KINDS)[number];

// A mobile notification carries the document ID, usable only with the verified recipient email.
const addressedInviteId = (value:unknown) => typeof value === "string" && /^addressed-[a-f0-9]{64}$/.test(value) ? value.slice(10) : "";
const STALE_INVITE = "هذا الرابط لم يعد صالحًا. اطلب من إسطبلك رابطًا جديدًا";
const SUSPENDED = "الإسطبل موقوف مؤقتًا من إدارة المنصة";
const INVITES_TEAM = "الدعوات لإدارة الإسطبل والموظف فقط";
const INVITES_STAFF = "يدعو الموظف مالك خيل أو وكيله فقط؛ دعوة الموظف والنائب من مالك الإسطبل";
const DEPUTY_EMAIL_REQUIRED = "اكتب بريد النائب؛ دعوة النائب لا تُنشأ بلا بريد";
const INVITE_SAME_EMAIL = "توجد دعوة سارية لهذا البريد بنوع العضوية نفسه. الدعوة الجديدة تلغي السابقة";
const PAGE_CHANGED = "تغيّرت مسودة الصفحة أو صورة غلافها من جهاز آخر؛ راجعها ثم انشرها";
const NOT_VISITABLE = "هذا الإسطبل غير متاح للزيارة الآن";
const NOT_PLATFORM_ADMIN = "هذه الصفحة لإدارة المنصة فقط";
const PAGE = 30;

/** رسالة عربية واضحة لكل رفض: مدخلات خاطئة (invalid-argument) أو شرط لم يتحقق (failed-precondition). */
function refuse(e: unknown, fallback: string): never {
  if (e instanceof HttpsError) throw e;
  if (e instanceof InputError) throw new HttpsError("invalid-argument", e.message);
  throw new HttpsError("failed-precondition", e instanceof Error ? e.message : fallback);
}
const ms = (value: any): number | null =>
  value?.toMillis ? value.toMillis() : typeof value === "string" && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : null;
/** إسطبلي (العطل 32): الدعوة صالحة ما دام منشئها عضوًا فعّالًا يحق له دعوة نوعها؛ للقبول والمعاينة والقائمة معًا. */
const canStillInvite = (creator: Record<string, any> | undefined, role: string) => activeMember(creator) && canInvite(creator!, role);
const kindOf = (value: unknown): Kind => {
  if (!(KINDS as readonly unknown[]).includes(value)) throw new InputError("نوع الصورة غير معروف");
  return value as Kind;
};
const dataUrl = (file: Record<string, any> | undefined) =>
  file?.data ? `data:${file.contentType};base64,${Buffer.from(file.data).toString("base64")}` : "";

export function layerFunctions(db: Firestore, options: Record<string, any>, verify: Verify) {
  /** إسطبلي (D-128): إدارة الإسطبل أو موظفه. ما يخص نوعًا بعينه (دعوة، صورة) يُفحص بعدها. */
  async function requireTeam(tx: Transaction, who: Verified, stableId: string, message: string) {
    const snap = await tx.get(db.doc(memberPath(stableId, who.u.uid)));
    ensure(["admin", "employee"].includes(resolveAccess(who.identity, snap.exists ? snap.data() : undefined)), message);
    return snap.data()!;
  }
  /** إسطبلي (D-130): إدارة الإسطبل أو موظف فُتح له المفتاح. المتوقف افتراضيًا يُرفض برسالته المعتادة، وغير العضو برفض الإسطبل غير الموجود. */
  async function requireSwitch(tx: Transaction, who: Verified, stableId: string, key: SwitchKey, message: string) {
    const member = await requireTeam(tx, who, stableId, message);
    await ensureSwitch(tx, db, stableId, member, key, message);
    return member;
  }
  /** مفتاح الدعوة حسب نوعها: الموظف من «إدارة الأعضاء والموظفين»، ومالك الخيل ووكيله من «دعوة مالك خيل أو وكيل»، والنائب (P-060) بلا مفتاح: لمالك الإسطبل وحده. */
  const inviteSwitch = (role: string): SwitchKey => role === "employee" ? "membersManage" : "invites";
  const ensureInvite = async (tx: Transaction, stableId: string, sender: Record<string, any>, role: string) => {
    if (role !== "admin") await ensureSwitch(tx, db, stableId, sender, inviteSwitch(role), INVITES_TEAM);
  };
  /** مالك الإسطبل ونائبه الفعّالون، لتنبيهات تُكتب مع العملية نفسها. */
  const activeManagers = async (tx: Transaction, stableId: string) =>
    (await tx.get(db.collection(`${stablePath(stableId)}/users`).where("role", "==", "admin"))).docs.filter((doc) => activeMember(doc.data()));
  /** إسطبلي (العطل 6، F-030): سطر في «سجل العمليات» مع العملية نفسها. لا بريد ولا رابط فيه: يقرؤه الموظف. */
  const logAction = (tx: Transaction, stableId: string, id: string, action: string, who: Verified, name: unknown) =>
    tx.create(db.doc(`${stablePath(stableId)}/activities/${id}`), { action, performedBy: who.u.uid, performedByName: safeName(name, "عضو"), createdAt: Timestamp.now() });
  /** إسطبلي (العطل 48): قرار إدارة المنصة في «سجل العمليات» بلا هوية مشرفها. */
  const logPlatform = (tx: Transaction, stableId: string, id: string, action: string) =>
    tx.create(db.doc(`${stablePath(stableId)}/activities/${id}`), { action, performedBy: "platform", performedByName: "إدارة المنصة", createdAt: Timestamp.now() });
  /** يكتب حالة الصفحة العامة وملخصها على وثيقة الإسطبل معاً. */
  function writePage(tx: Transaction, stableId: string, page: PageState) {
    tx.set(db.doc(pagePath(stableId)), page);
    tx.set(db.doc(stablePath(stableId)), { page: pageSummary(page), badges: page.badges }, { merge: true });
  }
  /** إزالة النسخة العامة وصورها (سحب أو إخفاء أو تعليق). */
  function removePublic(tx: Transaction, stableId: string) {
    tx.delete(db.doc(publicPath(stableId)));
    for (const kind of KINDS) tx.delete(db.doc(publicImagePath(stableId, kind)));
  }
  function removeReview(tx: Transaction, stableId: string) {
    tx.delete(db.doc(reviewPath(stableId)));
    for (const kind of KINDS) tx.delete(db.doc(reviewImagePath(stableId, kind)));
  }
  const withdrawn = (page: PageState): PageState["request"] =>
    page.request?.status === "pending" ? { ...page.request, status: "withdrawn" } : page.request;

  // ======================= الشعار وصورة الغلاف =======================
  /**
   * صورة الإسطبل (شعار أو غلاف): المتصفح يصغّرها ثم يرسلها هنا؛ الخادم يفحص حجمها ونوعها الفعلي ويحفظها
   * وثيقة داخل الإسطبل. الشعار يقرؤه أعضاء الإسطبل، والغلاف (مسودة الصفحة العامة) مديره فقط.
   * إسطبلي (D-128): الشعار من «بيانات الإسطبل» فيغيّره الموظف (P-064)، والغلاف من الصفحة العامة فيبقى لمالك الإسطبل ونائبه (P-067).
   */
  const stableImage = onCall(options, async (request) => {
    const who = await verify(request);
    const stableId = stableIdOf(request.data);
    try {
      const kind = kindOf(request.data?.kind);
      const image = request.data?.image == null || request.data.image === "" ? null : decodeImage(request.data.image);
      return await db.runTransaction(async (tx) => {
        const by = kind === "logo" ? await requireSwitch(tx, who, stableId, "stableDetails", "شعار الإسطبل لإدارة الإسطبل والموظف فقط")
          : await requireSwitch(tx, who, stableId, "publicPage", "صورة الغلاف لمالك الإسطبل أو نائبه");
        const page = kind === "cover" ? readPage((await tx.get(db.doc(pagePath(stableId)))).data()) : null;
        const now = new Date(), version = image ? now.getTime() : 0;
        // إسطبلي (العطل 48): تغيير الشعار يُسجَّل (الموظف يغيّره كذلك، P-064). الغلاف مسودة، ونشره هو المسجّل.
        if (kind === "logo") logAction(tx, stableId, `logo_${now.getTime()}_${who.u.uid.slice(0, 12)}`, image ? "logo.save" : "logo.remove", who, by.displayName);
        if (image)
          tx.set(db.doc(filePath(stableId, kind)), {
            contentType: image.contentType, data: Buffer.from(image.bytes), size: image.bytes.length,
            version, updatedBy: who.u.uid, updatedAt: now.toISOString(),
          });
        else tx.delete(db.doc(filePath(stableId, kind)));
        if (page) writePage(tx, stableId, { ...page, options: { ...page.options, cover: version } });
        else tx.set(db.doc(stablePath(stableId)), { logo: version }, { merge: true });
        return { ok: true, version };
      });
    } catch (e) { refuse(e, "تعذر حفظ الصورة"); }
  });

  // ======================= روابط الدعوة =======================
  const openInvites = (stableId: string) =>
    db.collection("invites").where("stableId", "==", stableId).where("status", "==", "open");

  /** إنشاء رابط دعوة واستعراض الدعوات وإلغاؤها: لمدير الإسطبل، وللموظف دعوات مالك الخيل ووكيله وحدها (D-128، P-058، canInvite). الرمز يُعاد مرة واحدة عند الإنشاء، وتُحفظ بصمته فقط. */
  const stableInvites = onCall(options, async (request) => {
    const who = await verify(request);
    const stableId = stableIdOf(request.data), action = request.data?.action;
    try {
      if (action === "create") {
        const role = request.data?.role as InviteRole;
        if (!(INVITE_ROLES as readonly unknown[]).includes(role)) throw new InputError("اختر نوع الدعوة");
        const ownerRecordId = request.data?.ownerRecordId ? String(request.data.ownerRecordId) : "";
        if (ownerRecordId && (!["owner","viewer"].includes(role) || !/^[a-zA-Z0-9_-]{1,128}$/.test(ownerRecordId))) throw new InputError("سجل المالك غير صحيح");
        const email = String(request.data?.recipientEmail || "").trim().toLowerCase();
        if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new InputError("تحقق من بريد المدعو");
        const typed = optionalText(request.data?.label, "اسم المدعو", 60);
        const token = newInviteToken(), now = Date.now();
        // إسطبلي: الرابط يبقى حتى آخر اليوم المكتوب «صالح حتى …» بتوقيت الرياض.
        const expiresAt = Timestamp.fromMillis(inviteExpiry(now));
        const created = await db.runTransaction(async (tx) => {
          const sender = await requireTeam(tx, who, stableId, INVITES_TEAM);
          ensure(canInvite(sender, role), sender.role === "employee" ? INVITES_STAFF : "دعوة نائب مالك الإسطبل لمالك الإسطبل فقط");
          await ensureInvite(tx, stableId, sender, role);
          // إسطبلي (D-128): كل دعوة ينشئها موظف تصل مالك الإسطبل ونائبه، في المعاملة نفسها.
          const managers = sender.role === "employee" ? await activeManagers(tx, stableId) : [];
          // إسطبلي (M3، أمر ٥ ديسمبر): دعوة النائب لا تُنشأ بلا بريد، فلا يقبلها إلا صاحب البريد المكتوب.
          ensure(role !== "admin" || email, DEPUTY_EMAIL_REQUIRED);
          const stable = await tx.get(db.doc(stablePath(stableId)));
          ensure(!isSuspended(stable.data()), `${SUSPENDED}؛ لا يمكن إنشاء دعوات جديدة الآن`);
          const owner = ownerRecordId ? await tx.get(db.doc(`${stablePath(stableId)}/owners/${ownerRecordId}`)) : null;
          if (owner) {
            ensure(owner.exists && !owner.data()?.deleted && !owner.data()?.disabled, "سجل المالك غير موجود");
            ensure(role === "viewer" || !owner.data()?.linkedUserId, "هذا المالك مرتبط بحساب من قبل؛ عدّله من «الأعضاء»");
          }
          const open = await tx.get(openInvites(stableId).limit(LAYER_LIMITS.openInvitesPerStable + 1));
          const alive = open.docs.filter((d) => inviteState({ status: "open", expiresAtMs: ms(d.data().expiresAt) || 0 }, now) === "open");
          // دعوة جديدة لنفس سجل المالك تلغي السابقة المفتوحة له (رابط واحد صالح لكل مالك).
          // إسطبلي (D-131): وكذلك دعوة لنفس البريد ونفس النوع، بعد تنبيه يؤكده المرسل (`replaceEmail`). التنبيه عن دعوات هذا الإسطبل وحدها، فلا يقول هل البريد مسجّل.
          const sameEmail = email ? alive.filter((d) => d.data().role === role && d.data().recipientHash === inviteTokenHash(email)) : [];
          if (sameEmail.length && request.data?.replaceEmail !== true) throw new HttpsError("failed-precondition", INVITE_SAME_EMAIL, { duplicateInvite: true });
          const replaced = [...new Set([...sameEmail, ...(ownerRecordId && role === "owner" ? alive.filter((d) => d.data().role === "owner" && d.data().ownerRecordId === ownerRecordId) : [])])];
          ensure(alive.length - replaced.length < LAYER_LIMITS.openInvitesPerStable, "وصلت حد الدعوات المفتوحة؛ ألغِ دعوة قديمة أولًا");
          for (const doc of replaced) tx.update(doc.ref, { status: "revoked", revokedAt: Timestamp.fromMillis(now) });
          const label = owner ? String(owner.data()?.displayName || "").slice(0, 60) : typed;
          tx.create(db.doc(invitePath(inviteTokenHash(token))), {
            stableId, role, ...(ownerRecordId ? { ownerRecordId } : {}), label, status: "open",
            createdAt: Timestamp.fromMillis(now), createdBy: who.u.uid, expiresAt,
            ...(email ? {recipientHash: inviteTokenHash(email)} : {}),
          });
          if (email) {
            const id = inviteTokenHash(token);
            tx.create(db.doc(stablePath(stableId)+"/pushReminders/invite-"+id), {
              event:{kind:"invite_new",entityId:id,stableName:String(stable.data()?.name || "")}, recipientEmail:email,
              expiresAt:Timestamp.fromMillis(now+2*3600000), expireAt:retentionExpiry(now),
            });
          }
          for (const manager of managers) {
            const inviteId = inviteTokenHash(token);
            tx.set(manager.ref.collection("staffAlerts").doc("employee_invite_" + inviteId.slice(0, 24)), employeeInviteAlert(manager.id, inviteId,
              { by: safeName(sender.displayName, "عضو"), label: safeName(label), role }, new Date(now).toISOString(), manager.data().language));
          }
          logAction(tx, stableId, `invite_new_${inviteTokenHash(token).slice(0, 24)}`, "invite.create", who, sender.displayName);
          return { ok: true, id: inviteTokenHash(token), token, role, label, expiresAtMs: expiresAt.toMillis(), stableName: String(stable.data()?.name || "") };
        });
        return created;
      }
      if (action === "revoke") {
        const id = String(request.data?.inviteId || "");
        if (!/^[a-f0-9]{64}$/.test(id)) throw new InputError("الدعوة غير موجودة");
        return await db.runTransaction(async (tx) => {
          const sender = await requireTeam(tx, who, stableId, INVITES_TEAM);
          const invite = await tx.get(db.doc(invitePath(id)));
          // دعوة إسطبل آخر تُعامل كأنها غير موجودة.
          ensure(invite.exists && invite.data()!.stableId === stableId, "الدعوة غير موجودة");
          // إسطبلي (D-128): دعوة موظف أو نائب غير معروضة للموظف، فردّها كدعوة غير موجودة.
          ensure(canInvite(sender, String(invite.data()!.role)), sender.role === "employee" ? "الدعوة غير موجودة" : "إدارة دعوة النائب لمالك الإسطبل فقط");
          await ensureInvite(tx, stableId, sender, String(invite.data()!.role));
          if (invite.data()!.status === "open") {
            tx.update(invite.ref, { status: "revoked", revokedAt: Timestamp.now() });
            logAction(tx, stableId, `invite_cancel_${id.slice(0, 24)}`, "invite.revoke", who, sender.displayName);
          }
          return { ok: true };
        });
      }
      if (action === "list") {
        // إسطبلي (D-143، 8): كل صف بمفتاح نوعه، كإنشائه وإلغائه. من أُوقف عنه النوعان ولا يدعو نائبًا (P-060) لا قائمة له.
        const { viewer, shows } = await db.runTransaction(async (tx) => {
          const viewer = await requireTeam(tx, who, stableId, INVITES_TEAM), { on, openers } = await loadSwitches(tx, db, stableId, viewer);
          const shows = (role: string) => role === "admin" || on[inviteSwitch(role)];
          ensure(on.invites || on.membersManage || canInvite(viewer, "admin"), why({ role: String(viewer.role), primary: viewer.primary, switches: on, switchOpeners: openers }, "invites", INVITES_TEAM));
          return { viewer, shows };
        });
        const snapshot = await db.collection("invites").where("stableId", "==", stableId).where("status", "in", ["open", "used"]).limit(200).get();
        const now = Date.now();
        // إسطبلي (D-128): الموظف يرى دعوات مالك الخيل ووكيله وحدها. ومالك الإسطبل ونائبه القائمة كما كانت.
        const allowed = snapshot.docs.filter((d) => shows(String(d.data().role)) && (viewer.role !== "employee" || canInvite(viewer, String(d.data().role))));
        // إسطبلي (العطل 32): دعوة أوقف منشئها أو أُزيل أو تغيّرت عضويته لا يقبلها الخادم، فلا تظهر «صالحة حتى …».
        const creators = [...new Set(allowed.filter((d) => d.data().status === "open" && d.data().createdBy).map((d) => String(d.data().createdBy)))];
        const senders = new Map(await Promise.all(creators.map(async (uid) => [uid, (await db.doc(memberPath(stableId, uid)).get()).data()] as const)));
        const visible = allowed.filter((d) => d.data().status !== "open" || canStillInvite(senders.get(String(d.data().createdBy)), String(d.data().role)));
        const rows = visible.map((d) => ({
          id: d.id, ...(d.data().recipientHash ? {addressed:true} : {}), role: String(d.data().role), label: String(d.data().label || ""), ownerRecordId: String(d.data().ownerRecordId || ""),
          state: inviteState({ status: d.data().status, expiresAtMs: ms(d.data().expiresAt) || 0 }, now),
          createdAtMs: ms(d.data().createdAt) || 0, expiresAtMs: ms(d.data().expiresAt) || 0,
          usedByName: String(d.data().usedByName || ""), usedAtMs: ms(d.data().usedAt),
        })).sort((x, y) => y.createdAtMs - x.createdAtMs);
        return { ok: true, open: rows.filter((r) => r.state === "open"), used: rows.filter((r) => r.state === "used").slice(0, 20) };
      }
      throw new InputError("عملية غير معروفة");
    } catch (e) { refuse(e, "تعذر تنفيذ عملية الدعوة"); }
  });

  /**
   * معاينة الدعوة قبل تسجيل الدخول: تكفي معرفة الرمز العشوائي. تعيد اسم الإسطبل وشعاره ونوع الدعوة فقط،
   * ولا تكتب شيئاً، فلا تستهلك الدعوة ولا تكشف خيلاً ولا مالكاً.
   */
  const invitePreview = onCall(options, async (request) => {
    const token = request.data?.token;
    const addressed = addressedInviteId(token);
    if (!addressed && !isInviteToken(token)) return { valid: false };
    const who = addressed ? await verify(request) : undefined;
    const invite = await db.doc(invitePath(addressed || inviteTokenHash(token))).get();
    if (addressed && invite.data()?.recipientHash !== inviteTokenHash(String(who?.u.email || "").trim().toLowerCase()))
      return {valid:false};
    if (inviteState(invite.exists ? { status: invite.data()!.status, expiresAtMs: ms(invite.data()!.expiresAt) || 0 } : undefined, Date.now()) !== "open")
      return { valid: false };
    const stable = await db.doc(stablePath(invite.data()!.stableId)).get();
    if (!stable.exists || isSuspended(stable.data())) return { valid: false };
    // إسطبلي (العطل 32): شرط القبول نفسه: منشئ الدعوة ما زال يدعو هذا النوع.
    const creator = invite.data()!.createdBy ? (await db.doc(memberPath(invite.data()!.stableId, String(invite.data()!.createdBy))).get()).data() : undefined;
    if (!canStillInvite(creator, String(invite.data()!.role))) return { valid: false };
    // إسطبلي (D-127): دعوة لبريد محدد وفاتحها داخل بحساب آخر: يعرف قبل الضغط أنها ليست له (القبول يرفضها كما كان). البريد المدعو لا يُعاد.
    const signedInAs = request.auth?.token?.email_verified === true ? String(request.auth.token.email || "").trim().toLowerCase() : "";
    const otherAccount = !!invite.data()!.recipientHash && !!signedInAs && invite.data()!.recipientHash !== inviteTokenHash(signedInAs);
    // إسطبلي (س-41، D-133): شعار الإسطبل بجانب اسمه، لحامل دعوة صالحة وحده، بلا معرّف الإسطبل.
    const logo = stable.data()!.logo ? dataUrl((await db.doc(filePath(invite.data()!.stableId, "logo")).get()).data()) : "";
    // إسطبلي: دعوة مالك الخيل تعرض شروط الإيواء الحالية (إن وُجدت) ليوافق عليها قبل القبول. لا يُعاد معرّف الإسطبل.
    const boarding = invite.data()!.role === "owner" ? readTermsDoc((await db.doc(termsPath(invite.data()!.stableId)).get()).data()).boarding : null;
    return {
      valid: true, stableName: String(stable.data()!.name || ""), role: String(invite.data()!.role), ...(otherAccount ? { otherAccount: true } : {}),
      ...(logo ? { logo } : {}),
      ...(boarding?.text ? { terms: { text: boarding.text, version: boarding.version } } : {}),
    };
  });

  /**
   * قبول الدعوة: حساب بريده مؤكَّد + الرمز. كل شيء في معاملة واحدة: الإلغاء والانتهاء والعضوية الحالية وارتباط
   * سجل المالك. إعادة الطلب بالحساب نفسه تنجح بلا تكرار، وأي حساب آخر يُرفض. لا تُستبدل عضوية قائمة ولا ارتباط
   * مالك بحساب آخر، ولا تُدمج سجلات ملاك.
   */
  const inviteAccept = onCall(options, async (request) => {
    const who = await verify(request);
    const token = request.data?.token;
    try {
      const addressed = addressedInviteId(token);
      ensure(addressed || isInviteToken(token), STALE_INVITE);
      const ref = db.doc(invitePath(addressed || inviteTokenHash(token)));
      return await db.runTransaction(async (tx) => {
        await requireActiveAccount(db, tx, who.u.uid);
        const invite = await tx.get(ref);
        ensure(invite.exists, STALE_INVITE);
        const recipientHash = invite.data()!.recipientHash;
        ensure(!addressed || recipientHash, STALE_INVITE);
        ensure(!recipientHash || recipientHash === inviteTokenHash(String(who.u.email || "").trim().toLowerCase()), "هذه الدعوة موجّهة إلى حساب آخر");
        const { stableId, role, status, usedBy } = invite.data()!;
        const base = stablePath(stableId), uid = who.u.uid;
        const ownerRecordId: string = role === "owner" ? invite.data()!.ownerRecordId || uid : role === "viewer" ? invite.data()!.ownerRecordId || "" : "";
        const stable = await tx.get(db.doc(base)),
          memberRef = db.doc(memberPath(stableId, uid)),
          member = await tx.get(memberRef),
          ownerRef = ownerRecordId ? db.doc(`${base}/owners/${ownerRecordId}`) : null,
          owner = ownerRef ? await tx.get(ownerRef) : null;
        // إسطبلي: الدعوة صالحة ما دام منشئها مديراً فعّالاً في الإسطبل (مدير أُوقف أو حُذف أو نُقل لا تبقى دعواته).
        const creator = invite.data()!.createdBy ? await tx.get(db.doc(memberPath(stableId, String(invite.data()!.createdBy)))) : null;
        const current = member.exists && !member.data()!.deleted ? member.data()! : undefined;
        // نفس الحساب يعيد الطلب بعد أن قُبلت دعوته: نجاح بلا أي كتابة.
        if (status === "used" && usedBy === uid && current && !current.disabled)
          return { ok: true, stableId, stableName: String(stable.data()?.name || ""), role, joined: false };
        // إسطبلي (M3): دعوة نائب قديمة بلا بريد لا تُقبل؛ يطلب صاحبها دعوة جديدة ببريده.
        ensure(role !== "admin" || recipientHash, "دعوة النائب هذه بلا بريد ولم تعد صالحة. اطلب من مالك الإسطبل دعوة جديدة ببريدك");
        // إسطبلي: مالك الخيل يوافق على شروط الإيواء الحالية قبل الانضمام بالدعوة، وسجل موافقته يُكتب مع انضمامه.
        const recordTerms = await termsGate(tx, db, stableId, role === "owner" ? "boarding" : null, request.data?.termsVersion,
          { uid, name: who.u.displayName, email: who.u.email, phone: who.u.phoneNumber }, { action: "invite.accept", requestId: ref.id.slice(0, 40) });
        ensure(inviteState({ status, expiresAtMs: ms(invite.data()!.expiresAt) || 0 }, Date.now()) === "open" && stable.exists, STALE_INVITE);
        ensure(!isSuspended(stable.data()), `${SUSPENDED}؛ لا يمكن الانضمام إليه الآن`);
        // إسطبلي (D-128): ومثله الموظف: دعوته تُقبل ما دام موظفًا فعّالًا (أُوقف أو أُزيل أو تغيّرت عضويته = لا)، ولمالك خيل أو وكيل فقط.
        ensure(canStillInvite(creator?.data(), String(role)), STALE_INVITE);
        ensure(!current?.disabled, "عضويتك في هذا الإسطبل موقوفة. تواصل مع مالك الإسطبل");
        // إسطبلي: زائر انضم من الصفحة العامة ثم دعاه المدير (مالكاً أو موظفاً أو مشاهداً): تُرقّى عضويته بالدعوة
        // (المدير أرسلها فالموافقة قائمة). لا تُستبدل أي عضوية أخرى ولا تُنزَّل صفة. حجوزاته كزائر تبقى له.
        const upgrade = current?.role === "visitor";
        ensure(!current || upgrade, current?.primary === true
          ? "أنت عضو في إدارة هذا الإسطبل بهذا الحساب؛ هذه الدعوة لحساب آخر"
          : "حسابك عضو في هذا الإسطبل من قبل. اطلب من مالك الإسطبل تعديل عضويتك من «الأعضاء»");
        if (invite.data()!.ownerRecordId) {
          ensure(owner?.exists && !owner.data()?.deleted && !owner.data()?.disabled, STALE_INVITE);
          ensure(role === "viewer" || !owner.data()?.linkedUserId || owner.data()?.linkedUserId === uid, "سجل المالك في هذه الدعوة مرتبط بحساب آخر. اطلب من إسطبلك رابطًا جديدًا");
          const legacy = await tx.get(db.collection(`${base}/horses`).where("ownerId", "==", uid).limit(1));
          ensure(legacy.empty, "حسابك مرتبط بخيل مسجلة باسمه في هذا الإسطبل. تواصل مع مالك الإسطبل");
        } else if (owner?.exists)
          ensure(!owner.data()?.linkedUserId || owner.data()?.linkedUserId === uid, STALE_INVITE);
        const now = new Date(), displayName = safeName(who.u.displayName, safeName(invite.data()!.label, "عضو جديد"));
        const record = {
          ...(upgrade ? current : {}),
          uid, email: who.u.email, displayName: upgrade ? safeName(current!.displayName, displayName) : displayName,
          phoneNumber: upgrade ? safePhone(current!.phoneNumber) : safePhone(who.u.phoneNumber), role,
          disabled: false, membershipApproved: true, approvedBy: invite.data()!.createdBy, joinedBy: "invite",
          ...(upgrade ? { upgradedFrom: "visitor", upgradedAt: now.toISOString(), tourVersion: 0 } : {}),
          ...(ownerRecordId ? { ownerRecordId } : {}), createdAt: upgrade ? current!.createdAt : now.toISOString(),
        };
        recordTerms?.();
        tx.set(memberRef, record);
        tx.set(db.doc(membershipPath(uid, stableId)), membershipIndex(stable.data()!.name, record));
        if (ownerRef && role === "owner")
          tx.set(ownerRef, {
            ...(!owner?.exists ? { displayName, phoneNumber: record.phoneNumber, email: who.u.email, notes: "", createdAt: Timestamp.fromDate(now) }
              : !owner.data()?.email ? { email: who.u.email } : {}),
            linkedUserId: uid, updatedAt: Timestamp.fromDate(now),
          }, { merge: true });
        tx.update(ref, { status: "used", usedBy: uid, usedByName: displayName, usedAt: Timestamp.fromDate(now) });
        tx.create(db.doc(`${base}/activities/invite_${ref.id.slice(0, 24)}`), {
          action: "member.join", performedBy: uid, performedByName: displayName, ownerId: ownerRecordId || uid, createdAt: Timestamp.fromDate(now),
        });
        return { ok: true, stableId, stableName: String(stable.data()!.name || ""), role, joined: true };
      });
    } catch (e) { refuse(e, "تعذر قبول الدعوة"); }
  });

  // ======================= الصفحة العامة =======================
  /**
   * الصفحة العامة للإسطبل: مالك الإسطبل أو نائبه يجهّزها وينشرها، وتظهر فورًا (D-128، P-067 وP-077: «تظهر على طول ويوصلني إشعار»).
   * النسخة وصورها وحدث وارد مدير المنصة في معاملة واحدة. صفحة أخفاها مدير المنصة لا تعود بالنشر: تذهب نسختها للمراجعة وتظهر بعد موافقته.
   * والإسطبل الموقوف لا ينشر. السحب فوري.
   */
  const stablePage = onCall(options, async (request) => {
    const who = await verify(request);
    const stableId = stableIdOf(request.data), action = request.data?.action;
    const base = stablePath(stableId), only = "الصفحة العامة لمالك الإسطبل فقط";
    try {
      if (action === "get")
        return await db.runTransaction(async (tx) => {
          await requireSwitch(tx, who, stableId, "publicPage", only);
          const stable = (await tx.get(db.doc(base))).data() || {},
            settings = (await tx.get(db.doc(`${base}/settings/main`))).data() || {},
            page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
            cover = await tx.get(db.doc(filePath(stableId, "cover"))),
            livePage = await tx.get(db.doc(publicPath(stableId))),
            suspension = isSuspended(stable) ? (await tx.get(db.doc(suspensionPath(stableId)))).data() : undefined;
          return {
            ok: true, page, cover: dataUrl(cover.data()),
            // إسطبلي: هل في الصفحة المنشورة رقم واتساب الآن (لزر السحب الفوري، مهما كانت المسودة).
            liveWhatsapp: !!(livePage.exists && livePage.data()?.whatsapp),
            stable: {
              name: String(stable.name || ""), city: String(stable.city || ""), district: String(stable.district || ""),
              whatsapp: String(settings.whatsapp || ""), logo: Number(stable.logo) || 0,
              suspended: isSuspended(stable), suspensionReason: String(suspension?.reason || stable.suspension?.reason || ""),
            },
          };
        });
      if (action === "save") {
        const options = {
          description: optionalText(request.data?.description, "وصف الإسطبل", LAYER_LIMITS.descriptionMax),
          publishWhatsapp: request.data?.publishWhatsapp === true,
          website: cleanHttpsUrl(request.data?.website, "رابط الموقع"),
          ...(request.data?.mapUrl === undefined ? {} : { mapUrl: cleanMapUrl(request.data.mapUrl) }),
        };
        return await db.runTransaction(async (tx) => {
          await requireSwitch(tx, who, stableId, "publicPage", only);
          const page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
            live = options.publishWhatsapp ? null : await tx.get(db.doc(publicPath(stableId)));
          // إسطبلي: إلغاء «أظهر رقم واتساب» يسحب الرقم من الصفحة المنشورة فوراً (كان يبقى ظاهراً حتى اعتماد نسخة جديدة).
          if (live?.exists && live.data()?.whatsapp) tx.update(live.ref, { whatsapp: "" });
          const reception = request.data?.reception === undefined ? page.options.reception || "" : readReception(request.data.reception);
          const receptionDate = reception === (page.options.reception || "") ? page.options.receptionDate || "" : receptionDay(new Date().toISOString());
          const saved = { ...page.options, ...options, reception, receptionDate };
          writePage(tx, stableId, { ...page, options: saved });
          return { ok: true, options: saved };
        });
      }
      if (action === "submit")
        return await db.runTransaction(async (tx) => {
          const by = await requireSwitch(tx, who, stableId, "publicPage", only);
          const stable = (await tx.get(db.doc(base))).data() || {},
            settings = (await tx.get(db.doc(`${base}/settings/main`))).data() || {},
            page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
            logo = await tx.get(db.doc(filePath(stableId, "logo"))),
            cover = await tx.get(db.doc(filePath(stableId, "cover"))),
            livePage = await tx.get(db.doc(publicPath(stableId))),
            suspension = isSuspended(stable) ? (await tx.get(db.doc(suspensionPath(stableId)))).data() : undefined;
          ensure(!isSuspended(stable), `${SUSPENDED}؛ لا يمكن نشر الصفحة الآن`);
          // إسطبلي (D-128): النشر مباشر، فما يُنشر هو ما راجعه الناشر: مسودة أو غلاف حفظه غيره بعده لا يُنشر معه. طلب بلا `expected` (نسخة أقدم) كما كان.
          const expected = request.data?.expected;
          ensure(expected == null || (["description", "publishWhatsapp", "website", "mapUrl", "reception", "cover"] as const)
            .every((key) => String(page.options[key] || "") === String(expected[key] || "")), PAGE_CHANGED);
          ensure(stable.city, "اكتب مدينة الإسطبل من «بيانات الإسطبل» أولًا");
          ensure(page.options.description, "اكتب وصفًا قصيرًا لإسطبلك أولًا");
          ensure(!page.options.publishWhatsapp || settings.whatsapp, "اكتب رقم واتساب الإسطبل في «بيانات الإسطبل» أولًا، أو ألغِ خيار إظهاره");
          const catalogue=(await tx.get(db.doc(base+"/services/boarding"))).data();
          const version = page.lastVersion + 1, now = new Date();
          const content: PageContent = {
            name: String(stable.name || ""), city: String(stable.city), district: String(stable.district || ""),
            description: page.options.description, whatsapp: page.options.publishWhatsapp ? String(settings.whatsapp) : "",
            reception:page.options.reception || "", receptionDate:page.options.receptionDate || "",
            boardingPrice: catalogue?.active!==false && typeof catalogue?.price==="number" ? catalogue.price : null,
            website: page.options.website, logo: logo.exists, cover: cover.exists, ...(page.options.mapUrl ? { mapUrl: page.options.mapUrl } : {}),
          };
          // إسطبلي: نسخة مطابقة للمنشورة تماماً (نصاً وصوراً) لا تُنشر من جديد، فلا يصل مدير المنصة إشعار بلا تغيير.
          if (livePage.exists && page.live && page.request?.status !== "pending") {
            const live = livePage.data()!;
            const liveImages = await Promise.all((["logo", "cover"] as const).map((kind) => tx.get(db.doc(publicImagePath(stableId, kind)))));
            const sameImage = (file: FirebaseFirestore.DocumentSnapshot, published: FirebaseFirestore.DocumentSnapshot) =>
              file.exists === published.exists && (!file.exists || Buffer.from(file.data()!.data).equals(Buffer.from(published.data()!.data)));
            const same = (["name", "city", "district", "description", "whatsapp", "website", "mapUrl", "reception", "receptionDate"] as const).every((key) => String(live[key] || "") === String(content[key] || ""))
              && (live.boardingPrice ?? null)===(content.boardingPrice ?? null) && sameImage(logo, liveImages[0]) && sameImage(cover, liveImages[1]);
            ensure(!same, "صفحتك المنشورة مطابقة لهذه النسخة؛ عدّل شيئًا ثم انشره");
          }
          if (page.hidden?.by !== "platform") {
            const services = await tx.get(db.collection(`${base}/services`).limit(300));
            tx.set(db.doc(publicPath(stableId)), publicDocument(content, version, page.badges, publicServices(services.docs.map((d) => d.data())), Timestamp.fromDate(now)));
            for (const [kind, file] of [["logo", logo], ["cover", cover]] as const)
              if (file.exists) tx.set(db.doc(publicImagePath(stableId, kind)), { contentType: file.data()!.contentType, data: file.data()!.data, version });
              else tx.delete(db.doc(publicImagePath(stableId, kind)));
            // طلب معلّق من قبل القرار: هذه النسخة تحل محله، ويزول هو وحدثه من وارد مدير المنصة.
            removeReview(tx, stableId);
            if (page.request?.status === "pending") tx.delete(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)));
            tx.set(db.doc(inboxPath(`page_${stableId}_${version}`)), publishedPageEvent(stableId, version, content, page.live ? "edit" : "new", now.toISOString()));
            writePage(tx, stableId, { ...page, lastVersion: version, live: { version }, hidden: null, request: null });
            logAction(tx, stableId, `page_publish_${version}`, "page.publish", who, by.displayName);
            return { ok: true, version, published: true };
          }
          tx.set(db.doc(reviewPath(stableId)), { stableId, version, content, submittedAt: Timestamp.fromDate(now) });
          for (const [kind, file] of [["logo", logo], ["cover", cover]] as const)
            if (file.exists) tx.set(db.doc(reviewImagePath(stableId, kind)), { contentType: file.data()!.contentType, data: file.data()!.data, version });
            else tx.delete(db.doc(reviewImagePath(stableId, kind)));
          // حدث واحد في وارد المشرف لكل نسخة؛ نسخة أقدم ما زالت معلّقة يُحذف حدثها.
          if (page.request?.status === "pending") tx.delete(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)));
          tx.set(db.doc(inboxPath(`page_${stableId}_${version}`)), {
            type: "page", stableId, version, name: content.name, city: content.city, read: false, createdAt: now.toISOString(),
          });
          writePage(tx, stableId, { ...page, lastVersion: version, request: { version, status: "pending" } });
          logAction(tx, stableId, `page_submit_${version}`, "page.submit", who, by.displayName);
          return { ok: true, version, published: false };
        });
      if (action === "withdraw")
        // سحب الصفحة فوراً دون انتظار مراجعة، وإلغاء أي طلب نشر سابق.
        return await db.runTransaction(async (tx) => {
          const by = await requireSwitch(tx, who, stableId, "publicPage", only);
          const page = readPage((await tx.get(db.doc(pagePath(stableId)))).data());
          logAction(tx, stableId, `page_withdraw_${Date.now()}`, "page.withdraw", who, by.displayName);
          removePublic(tx, stableId);
          removeReview(tx, stableId);
          if (page.request?.status === "pending") tx.delete(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)));
          writePage(tx, stableId, {
            ...page, live: null, request: withdrawn(page),
            hidden: page.live || page.hidden ? { by: page.hidden?.by === "platform" ? "platform" : "manager", reason: page.hidden?.reason || "" } : null,
          });
          return { ok: true };
        });
      if (action === "withdrawContact")
        // سحب رقم التواصل من الصفحة العامة فوراً، وإلغاء أي طلب نشر سابق كي لا يعود الرقم باعتماد قديم.
        return await db.runTransaction(async (tx) => {
          await requireSwitch(tx, who, stableId, "publicPage", only);
          const page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
            live = await tx.get(db.doc(publicPath(stableId)));
          if (live.exists) tx.update(live.ref, { whatsapp: "" });
          removeReview(tx, stableId);
          if (page.request?.status === "pending") tx.delete(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)));
          writePage(tx, stableId, { ...page, options: { ...page.options, publishWhatsapp: false }, request: withdrawn(page) });
          return { ok: true };
        });
      throw new InputError("عملية غير معروفة");
    } catch (e) { refuse(e, "تعذر حفظ الصفحة العامة"); }
  });

  // ======================= الانضمام كزائر =======================
  /**
   * أي حساب موثّق ينضم زائراً لإسطبل صفحته منشورة الآن وغير موقوف. لا تُستبدل عضوية قائمة،
   * وللحساب الواحد عشر عضويات زائر على الأكثر. بعدها يعمل حجز الزوار وطلب الإيواء كما هما.
   */
  const joinAsVisitor = onCall(options, async (request) => {
    const who = await verify(request);
    const stableId = stableIdOf(request.data), uid = who.u.uid;
    try {
      return await db.runTransaction(async (tx) => {
        await requireActiveAccount(db, tx, uid);
        const stable = await tx.get(db.doc(stablePath(stableId))),
          live = await tx.get(db.doc(publicPath(stableId))),
          memberRef = db.doc(memberPath(stableId, uid)),
          member = await tx.get(memberRef);
        // إسطبل غير موجود أو غير منشور أو موقوف: نفس الرفض.
        ensure(stable.exists && live.exists && !isSuspended(stable.data()), NOT_VISITABLE);
        // إسطبلي: من غادر الإسطبل بنفسه يعود زائراً كأي زائر جديد؛ من أزالته الإدارة لا يعود بنفسه.
        if (member.exists && !(member.data()!.deleted && member.data()!.leftBySelf === true)) {
          const current = member.data()!;
          ensure(!current.deleted, "أُزيل حسابك من هذا الإسطبل. تواصل مع إدارته");
          ensure(!current.disabled, "عضويتك في هذا الإسطبل موقوفة. تواصل مع مالك الإسطبل");
          return { ok: true, stableId, role: String(current.role), joined: false };
        }
        const mine = await tx.get(db.collection(`users/${uid}/memberships`).where("role", "==", "visitor").limit(LAYER_LIMITS.visitorJoinsPerAccount));
        ensure(mine.size < LAYER_LIMITS.visitorJoinsPerAccount, "وصلت الحد: عشرة إسطبلات كزائر لكل حساب");
        const record = {
          uid, email: who.u.email, displayName: safeName(who.u.displayName, "زائر"), phoneNumber: safePhone(who.u.phoneNumber),
          role: "visitor", disabled: false, membershipApproved: true, approvedBy: uid, joinedBy: "public", createdAt: new Date().toISOString(),
        };
        tx.set(memberRef, record);
        tx.set(db.doc(membershipPath(uid, stableId)), membershipIndex(stable.data()!.name, record));
        // إسطبلي: انضمام الزائر يظهر في «سجل العمليات» للإدارة (كان غير مرئي).
        tx.set(db.doc(`${stablePath(stableId)}/activities/join_${uid}_${Date.now()}`), {
          action: "member.visit", performedBy: uid, performedByName: record.displayName, ownerId: uid, createdAt: Timestamp.now(),
        });
        return { ok: true, stableId, role: "visitor", joined: true };
      });
    } catch (e) { refuse(e, "تعذر الانضمام"); }
  });

  // ======================= مشرف المنصة =======================
  const count = async (query: FirebaseFirestore.Query) => (await query.count().get()).data().count;
  const unread = (type: string) => count(db.collection("platformInbox").where("read", "==", false).where("type", "==", type));

  // كل إجراء يعيد حقولاً تشغيلية محددة صراحة. لا خيل ولا ملاك ولا حسابات ولا أي مجموعة داخلية.
  const admin: Record<string, (data: any, uid: string) => Promise<Record<string, unknown>>> = {
    /** هل الحساب مشرف المنصة؟ الوصول هنا يعني نعم (الفحص فوق). يستخدمه التطبيق ليُظهر رابط «إدارة المنصة». */
    async whoami() { return { admin: true }; },
    /** عدادات الوارد: إسطبلات جديدة، صفحات بانتظار المراجعة، بلاغات جديدة. تُحسب عند الفتح. */
    async overview() {
      const [stables, published, pages, reports] = await Promise.all([
        unread("stable"), count(db.collection("platformInbox").where("read", "==", false).where("type", "==", "page").where("published", "==", true)), count(db.collection("platformReviews")), count(db.collection("platformReports").where("status", "==", "new")),
      ]);
      return { stables, published, pages, reports };
    },
    async inbox() {
      const snapshot = await db.collection("platformInbox").orderBy("createdAt", "desc").limit(PAGE).get();
      // إسطبلي (D-127): طلب مراجعة ما زال ينتظر قرارًا على نسخته نفسها؛ ما رُوجع أو سُحب لا يُعرض له «راجع الصفحة».
      const waiting = new Set<string>();
      await Promise.all(snapshot.docs.filter((doc) => doc.data().type === "page" && doc.data().stableId).map(async (doc) => {
        const review = await db.doc(reviewPath(String(doc.data().stableId))).get();
        if (review.exists && Number(review.data()!.version) === Number(doc.data().version)) waiting.add(doc.id);
      }));
      return {
        items: snapshot.docs.map((doc) => ({
          pending: waiting.has(doc.id), ...(doc.data().published === true ? { published: true, change: doc.data().change === "new" ? "new" : "edit" } : {}), id: doc.id, type: String(doc.data().type), stableId: String(doc.data().stableId || ""), name: String(doc.data().name || ""),
          city: String(doc.data().city || ""), tracking: String(doc.data().tracking || ""), version: Number(doc.data().version) || 0,
          read: doc.data().read === true, createdAtMs: ms(doc.data().createdAt),
        })),
      };
    },
    async markRead(data) {
      const pending = data?.all === true
        ? (await db.collection("platformInbox").where("read", "==", false).limit(300).get()).docs.map((d) => d.ref)
        : [db.doc(inboxPath(cleanText(data?.eventId, "الحدث", 3, 200).replace(/\//g, "")))];
      const batch = db.batch();
      for (const ref of pending) if (data?.all === true || (await ref.get()).exists) batch.update(ref, { read: true });
      await batch.commit();
      return {};
    },
    /** قائمة الإسطبلات: الاسم والمدينة وتاريخ التسجيل والحالة وأعداد إجمالية فقط. */
    async stables(data) {
      // إسطبلي: يُقرأ صف زائد ليُعرف هل بعد الصفحة شيء (كان «عرض المزيد» يظهر عند 30 بالضبط ولا يحمّل شيئاً).
      let query = db.collection("stables").orderBy("createdAt", "desc").limit(PAGE + 1);
      if (typeof data?.before === "string" && data.before) query = query.startAfter(data.before);
      const snapshot = await query.get(), pageDocs = snapshot.docs.slice(0, PAGE);
      const items = await Promise.all(pageDocs.map(async (doc) => {
        const stable = doc.data(), users = db.collection(`${doc.ref.path}/users`);
        const reason = isSuspended(stable) ? String((await db.doc(suspensionPath(doc.id)).get()).data()?.reason || stable.suspension?.reason || "") : "";
        const [horses, members, removed] = await Promise.all([
          count(db.collection(`${doc.ref.path}/horses`).where("status", "!=", "archived")),
          count(users), count(users.where("deleted", "==", true)),
        ]);
        return {
          id: doc.id, name: String(stable.name || ""), city: String(stable.city || ""), district: String(stable.district || ""),
          createdAt: String(stable.createdAt || ""), suspended: isSuspended(stable), suspensionReason: reason,
          page: String(stable.page?.state || "draft"), pagePending: stable.page?.pending === true,
          badges: Array.isArray(stable.badges) ? stable.badges.map(String) : [], horses, members: members - removed,
        };
      }));
      return { items, more: snapshot.size > PAGE, before: items.length ? items[items.length - 1].createdAt : "" };
    },
    async reviews() {
      const snapshot = await db.collection("platformReviews").orderBy("submittedAt").limit(PAGE).get();
      return {
        items: snapshot.docs.map((doc) => ({
          stableId: doc.id, version: Number(doc.data().version), name: String(doc.data().content?.name || ""),
          city: String(doc.data().content?.city || ""), submittedAtMs: ms(doc.data().submittedAt),
        })),
      };
    },
    /** نسخة محددة بانتظار المراجعة بصورها، مع المنشور حالياً للمقارنة. */
    async review(data) {
      const stableId = stableIdOf(data);
      const [review, live, logo, cover] = await Promise.all([
        db.doc(reviewPath(stableId)).get(), db.doc(publicPath(stableId)).get(),
        db.doc(reviewImagePath(stableId, "logo")).get(), db.doc(reviewImagePath(stableId, "cover")).get(),
      ]);
      ensure(review.exists, "لا يوجد طلب مراجعة لهذا الإسطبل الآن");
      const { version, content } = review.data()!;
      const shown = (c: Record<string, any>) => ({
        name: String(c.name || ""), city: String(c.city || ""), district: String(c.district || ""), description: String(c.description || ""), mapUrl: String(c.mapUrl || ""),
        whatsapp: String(c.whatsapp || ""), website: String(c.website || ""),
        boardingPrice:typeof c.boardingPrice==="number"?c.boardingPrice:null,
        reception: readReception(c.reception || ""), receptionDate: String(c.receptionDate || ""),
      });
      return {
        stableId, version: Number(version), content: shown(content),
        logo: content.logo ? dataUrl(logo.data()) : "", cover: content.cover ? dataUrl(cover.data()) : "",
        live: live.exists ? { ...shown(live.data()!), version: Number(live.data()!.version) } : null,
      };
    },
    /** الموافقة مرتبطة بنسخة محددة: إن تغيّر الطلب أو سُحب أثناء المراجعة تُرفض العملية ولا يُنشر شيء. */
    async decide(data) {
      const stableId = stableIdOf(data), version = Number(data?.version), approve = data?.approve === true;
      const reason = approve ? "" : cleanText(data?.reason, "سبب الرفض", 3, 200);
      const changed = "تغيّر هذا الطلب أو سُحب أثناء المراجعة. حدّث القائمة وراجع النسخة الحالية";
      await db.runTransaction(async (tx) => {
        const review = await tx.get(db.doc(reviewPath(stableId))),
          page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
          stable = await tx.get(db.doc(stablePath(stableId))),
          images = { logo: await tx.get(db.doc(reviewImagePath(stableId, "logo"))), cover: await tx.get(db.doc(reviewImagePath(stableId, "cover"))) },
          services = approve ? await tx.get(db.collection(`${stablePath(stableId)}/services`).limit(300)) : null;
        ensure(review.exists && review.data()!.version === version && page.request?.version === version && page.request.status === "pending", changed);
        ensure(!approve || (stable.exists && !isSuspended(stable.data())), "الإسطبل موقوف؛ لا تُنشر صفحته");
        // إسطبلي (D-127): القرار يصل مالك الإسطبل ونائبه في «الإشعارات» وعلى الجوال (staffAlertPush)، مع سبب الرفض.
        const managers = await tx.get(db.collection(`${stablePath(stableId)}/users`).where("role", "==", "admin"));
        const decidedAt = new Date().toISOString();
        for (const manager of managers.docs) {
          const u = manager.data();
          if (u.disabled || u.deleted || u.membershipApproved !== true) continue;
          tx.set(manager.ref.collection("staffAlerts").doc(`page_review_${version}`), pageReviewAlert(manager.id, version, approve, reason, decidedAt, u.language));
        }
        logPlatform(tx, stableId, `page_review_${version}`, approve ? "page.approved" : "page.rejected");
        removeReview(tx, stableId);
        tx.set(db.doc(inboxPath(`page_${stableId}_${version}`)), { read: true }, { merge: true });
        if (!approve) return writePage(tx, stableId, { ...page, request: { version, status: "rejected", reason } });
        const content = review.data()!.content as PageContent;
        tx.set(db.doc(publicPath(stableId)), publicDocument(content, version, page.badges,
          publicServices(services!.docs.map((d) => d.data())), Timestamp.now()));
        for (const kind of KINDS)
          if (content[kind] && images[kind].exists) tx.set(db.doc(publicImagePath(stableId, kind)), { contentType: images[kind].data()!.contentType, data: images[kind].data()!.data, version });
          else tx.delete(db.doc(publicImagePath(stableId, kind)));
        writePage(tx, stableId, { ...page, live: { version }, hidden: null, request: null });
      });
      return {};
    },
    /** إخفاء صفحة فوراً بسبب مكتوب يراه مدير الإسطبل. الإسطبل نفسه يبقى يعمل. */
    async hide(data) {
      const stableId = stableIdOf(data), reason = cleanText(data?.reason, "سبب الإخفاء", 3, 200);
      await db.runTransaction(async (tx) => {
        const stable = await tx.get(db.doc(stablePath(stableId))), page = readPage((await tx.get(db.doc(pagePath(stableId)))).data());
        ensure(stable.exists, "الإسطبل غير موجود");
        // إسطبلي (D-131): الإخفاء يصل مالك الإسطبل ونائبه بسببه (staffAlertPush)، ويُسجَّل في «سجل العمليات» باسم إدارة المنصة.
        const at = new Date().toISOString();
        for (const manager of await activeManagers(tx, stableId))
          tx.set(manager.ref.collection("staffAlerts").doc("page_hidden_" + Date.parse(at)), pageHiddenAlert(manager.id, reason, at, manager.data().language));
        logPlatform(tx, stableId, "page_hide_" + Date.parse(at), "page.hidden");
        removePublic(tx, stableId);
        // إسطبلي: نسخة تنتظر المراجعة تُسحب مع الإخفاء (كانت تبقى في الطابور بلا أثر عند المدير).
        removeReview(tx, stableId);
        if (page.request?.status === "pending") tx.set(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)), { read: true }, { merge: true });
        writePage(tx, stableId, { ...page, live: null, hidden: { by: "platform", reason }, request: withdrawn(page) });
      });
      return {};
    },
    /** تعليق إسطبل مخالف: يوقف صفحته العامة والدعوات الجديدة وانضمام الزوار، ولا يحذف شيئاً ولا يوقف عمله الداخلي. */
    async suspend(data) {
      const stableId = stableIdOf(data), reason = cleanText(data?.reason, "سبب الإيقاف", 3, 200);
      await db.runTransaction(async (tx) => {
        const stable = await tx.get(db.doc(stablePath(stableId))), page = readPage((await tx.get(db.doc(pagePath(stableId)))).data());
        ensure(stable.exists, "الإسطبل غير موجود");
        // إسطبلي (P-079، D-131): يصل مالك الإسطبل ونائبه بسببه، مثل إخفاء الصفحة.
        const at = new Date().toISOString();
        for (const manager of await activeManagers(tx, stableId))
          tx.set(manager.ref.collection("staffAlerts").doc("stable_suspended_" + Date.parse(at)), stableSuspendedAlert(manager.id, reason, at, manager.data().language));
        removePublic(tx, stableId);
        removeReview(tx, stableId);
        if (page.request?.status === "pending") tx.set(db.doc(inboxPath(`page_${stableId}_${page.request.version}`)), { read: true }, { merge: true });
        // إسطبلي: السبب في وثيقة للخادم وحده؛ وثيقة الإسطبل (يقرؤها الزوار) تحمل الحالة والوقت فقط.
        tx.set(db.doc(stablePath(stableId)), { status: "suspended", suspension: { at } }, { merge: true });
        tx.set(db.doc(suspensionPath(stableId)), { reason, at });
        writePage(tx, stableId, { ...page, live: null, hidden: page.live || page.hidden ? { by: "platform", reason } : null, request: withdrawn(page) });
      });
      return {};
    },
    /** إرجاع الإسطبل. لا ينشر الصفحة تلقائياً: صفحة كانت منشورة أو مخفية تعود بعد مراجعة نسخة يرسلها مالكه. */
    async restore(data) {
      const stableId = stableIdOf(data);
      await db.runTransaction(async (tx) => {
        const stable = await tx.get(db.doc(stablePath(stableId)));
        ensure(stable.exists, "الإسطبل غير موجود");
        tx.set(stable.ref, { status: "active", suspension: null }, { merge: true });
        tx.delete(db.doc(suspensionPath(stableId)));
      });
      return {};
    },
    /** شارات تعريفية يكتب نصها المشرف. لا تؤثر في الترتيب إطلاقاً. */
    async badges(data) {
      const stableId = stableIdOf(data);
      if (!Array.isArray(data?.badges) || data.badges.length > LAYER_LIMITS.badgesPerStable) throw new InputError(`الحد ${LAYER_LIMITS.badgesPerStable} شارات`);
      const badges = [...new Set((data.badges as unknown[]).map((badge) => cleanText(badge, "نص الشارة", 2, 24)))];
      await db.runTransaction(async (tx) => {
        const stable = await tx.get(db.doc(stablePath(stableId))), page = readPage((await tx.get(db.doc(pagePath(stableId)))).data()),
          live = await tx.get(db.doc(publicPath(stableId)));
        ensure(stable.exists, "الإسطبل غير موجود");
        if (live.exists) tx.update(live.ref, { badges });
        writePage(tx, stableId, { ...page, badges });
      });
      return {};
    },
    async reports() {
      const snapshot = await db.collection("platformReports").orderBy("createdAt", "desc").limit(PAGE).get();
      return {
        items: snapshot.docs.map((doc) => ({
          id: doc.id, kind: doc.data().kind || "problem", tracking: String(doc.data().tracking), text: String(doc.data().text), path: String(doc.data().path || ""),
          email: String(doc.data().email || ""), status: String(doc.data().status), resolution: String(doc.data().resolution || ""),
          createdAtMs: ms(doc.data().createdAt),
        })),
      };
    },
    async resolveReport(data) {
      const id = String(data?.reportId || ""), resolution = cleanText(data?.resolution, "ملاحظة الحل", 2, 500);
      if (!/^[a-f0-9]{24}$/.test(id)) throw new InputError("البلاغ غير موجود");
      await db.runTransaction(async (tx) => {
        const report = await tx.get(db.doc(`platformReports/${id}`));
        ensure(report.exists, "البلاغ غير موجود");
        // إسطبلي (D-131): صاحب البلاغ يصله حله مرة واحدة، في الإسطبل الذي أرسل منه (أو أول إسطبل له لبلاغ أقدم). من لا إسطبل له لا صندوق له.
        // بلاغ أرسله مالك الإسطبل من صندوقه له نسختان: التنبيه بمعرّف حل نسخة الإسطبل، فلا يتكرر.
        const note = report.data()!, reporter = String(note.uid || "");
        if (note.status !== "resolved" && reporter) {
          const from = note.stableId ? [String(note.stableId)] : (await tx.get(db.collection(`users/${reporter}/memberships`).where("disabled", "==", false).limit(10))).docs.map((d) => d.id);
          for (const sid of from) {
            const member = await tx.get(db.doc(memberPath(sid, reporter)));
            if (!activeMember(member.data())) continue;
            const ref = member.ref.collection("staffAlerts").doc(note.feedbackId
              ? createHash("sha256").update("feedback_resolved_" + note.feedbackId).digest("hex").slice(0, 40) : "platform_report_" + id);
            if (!(await tx.get(ref)).exists) tx.create(ref, platformReportResolvedAlert({ id, uid: reporter, text: note.text }, new Date().toISOString(), member.data()!.language));
            break;
          }
        }
        tx.update(report.ref, { status: "resolved", resolution, resolvedAt: new Date().toISOString() });
        tx.set(db.doc(inboxPath(`report_${id}`)), { read: true }, { merge: true });
      });
      return {};
    },
    /** سطر الشفافية في صفحة «عن إسطبلي»: يكتبه المشرف بنفسه، وفارغه يعرض النص الافتراضي. */
    async about(data) {
      if (data?.transparency === undefined) {
        const saved = await db.doc("platformPublic/about").get();
        return { transparency: String(saved.data()?.transparency || ""), fallback: DEFAULT_TRANSPARENCY };
      }
      const transparency = optionalText(data.transparency, "سطر الشفافية", 400);
      await db.doc("platformPublic/about").set({ transparency, updatedAt: new Date().toISOString() });
      return { transparency, fallback: DEFAULT_TRANSPARENCY };
    },
    // إسطبلي (D-130): المفاتيح العامة: switches للعرض وعدد الإسطبلات، وswitchesSave للحفظ.
    ...platformSwitches(db, count),
  };

  /** لوحة مشرف المنصة: صفة مستقلة من إعداد الخادم PLATFORM_ADMIN_EMAILS، لا من الواجهة ولا من قاعدة البيانات. */
  const platformAdmin = onCall(options, async (request: CallableRequest) => {
    const who = await verify(request);
    const isAdmin = isPlatformAdmin(process.env.PLATFORM_ADMIN_EMAILS, who.identity.email, who.identity.emailVerified);
    // إسطبلي: «هل أنا مشرف؟» يسأله التطبيق عند كل دخول؛ جوابه «لا» لغير المشرف ردٌّ عادي لا رفض (كان يملأ سجل المتصفح بأخطاء 403).
    if (request.data?.action === "whoami") return { ok: true, admin: isAdmin };
    if (!isAdmin) throw new HttpsError("permission-denied", NOT_PLATFORM_ADMIN);
    const name = request.data?.action;
    const action = typeof name === "string" && Object.hasOwn(admin, name) ? admin[name] : null;
    if (!action) throw new HttpsError("invalid-argument", "إجراء غير معروف");
    try { return { ok: true, ...(await action(request.data, who.u.uid)) }; }
    catch (e) { refuse(e, "تعذر تنفيذ الإجراء"); }
  });

  async function activeReportMembers(tx: Transaction, who: Verified) {
    const uid = who.u.uid;
    const index = await tx.get(db.collection(`users/${uid}/memberships`).where("disabled", "==", false));
    const members = [];
    for (const row of index.docs) {
      const actual = (await tx.get(db.doc(memberPath(row.id, uid)))).data();
      if (!actual || actual.disabled || actual.deleted) continue;
      members.push({ id: row.id, role: resolveAccess(who.identity, actual), name: safeName(row.data().stableName) });
    }
    return members;
  }

  /** خيارات البلاغ وإرساله للحساب الموثق. تُفحص الجهة وتُحسم الحصص داخل معاملة الإرسال. */
  const reportProblem = onCall(options, async (request) => {
    const who = await verify(request);
    try {
      const data = request.data || {};
      const context = data.stableId === undefined ? "" : stableIdOf(data);
      if (data.action === "memberships") return await db.runTransaction(async tx => {
        const members = await activeReportMembers(tx, who);
        const page = context ? (await tx.get(db.doc(memberPath(context, who.u.uid)))).data() : undefined;
        const pageStatus = page?.deleted ? "former" : page?.disabled ? "blocked" : "none";
        return { members, pageStatus };
      });
      const text = cleanText(data.text, "وصف المشكلة", 5, 1000);
      const destination = data.destination;
      if (destination === undefined) throw new InputError("حدّث التطبيق ثم اختر جهة البلاغ وأعد الإرسال");
      if (destination !== "platform" && destination !== "stable") throw new InputError("اختر جهة البلاغ");
      const inquiry = data.action === "inquiry";
      const photo=data.image ? decodeImage(data.image) : null;
      ensure(!photo || (destination==="stable" && !inquiry),"يمكن إرفاق الصورة في بلاغ الإسطبل");
      if(inquiry) ensure(context && destination==="stable" && data.kind==="note", "اختر إسطبلًا منشورًا لإرسال السؤال");
      const kind = reportKind(data.kind);
      const requestId = cleanRequestId(data.requestId), uid = who.u.uid, now = Date.now(), day = dayKey(now);
      const usage = db.doc(`platformReportUsage/${uid}_${day}`);
      return await db.runTransaction(async tx => {
        await requireActiveAccount(db, tx, uid);
        let sid = context;
        if (!sid) {
          const active = await activeReportMembers(tx, who);
          ensure(active.length < 2, "اختر إسطبلك لإرسال البلاغ");
          sid = active[0]?.id || "";
        }
        const member = sid ? (await tx.get(db.doc(memberPath(sid, uid)))).data() : undefined;
        const guest = !member || member.deleted === true;
        ensure(!photo || (!guest && member.membershipApproved===true),"إرفاق الصور متاح لأعضاء الإسطبل النشطين");
        if (inquiry) {
          ensure(!member?.disabled, "عضويتك في هذا الإسطبل موقوفة");
          if(!guest) resolveAccess(who.identity,member);
          const [published,stable] = await Promise.all([tx.get(db.doc(publicPath(sid))), tx.get(db.doc(stablePath(sid)))]);
          ensure(published.exists && stable.exists && !isSuspended(stable.data()), "هذا الإسطبل غير متاح للأسئلة");
        } else if (!guest) {
          ensure(!member.disabled, "عضويتك في هذا الإسطبل موقوفة. تواصل مع إدارة الإسطبل لمراجعتها");
          // إسطبلي (D-035، D-127): العضو يختار إدارة إسطبله أو إدارة التطبيق. مالك الإسطبل ونائبه هما إدارة الإسطبل، فبلاغهما للتطبيق وحده.
          ensure(resolveAccess(who.identity, member) !== "admin" || destination === "platform", "اختر جهة البلاغ الخاصة بعضويتك");
        } else {
          // الفهرس يرشّح العضويات فقط. قد تبقى فيه إشارة لوثيقة عضو لم تعد موجودة.
          if (sid && !(member?.deleted && destination === "stable")) {
            const active = await activeReportMembers(tx, who);
            ensure(active.length === 0, "اختر جهة البلاغ الخاصة بعضويتك");
          }
          if (destination === "stable") {
            ensure(sid, "اختر إسطبلًا لإرسال البلاغ");
            const live = await tx.get(db.doc(publicPath(sid)));
            const stable = await tx.get(db.doc(stablePath(sid)));
            ensure(live.exists && stable.exists && !isSuspended(stable.data()), "هذا الإسطبل غير متاح للبلاغ");
          }
        }
        const id = destination === "stable" ? derivedId("stable-report", sid, uid, requestId) : derivedId("report", uid, requestId);
        const tracking = trackingCode(id);
        const ref = destination === "stable" ? db.doc(stablePath(sid) + "/appFeedback/" + id) : db.doc("platformReports/" + id);
        const existing = await tx.get(ref);
        if (existing.exists) return { ok: true, tracking };
        const limits: { ref: typeof usage; max: number; message: string }[] = [{
          ref: usage, max: LAYER_LIMITS.reportsPerAccountPerDay, message: "وصلت حد البلاغات اليوم؛ حاول غدًا",
        }];
        if (guest && destination === "stable") {
          const counters = db.collection(stablePath(sid) + "/guestReportUsage");
          limits.push(
            { ref: counters.doc(derivedId("sender", uid) + "_" + day), max: LAYER_LIMITS.guestReportsPerSenderPerStablePerDay,
              message: "وصل بلاغاك لهذا الإسطبل اليوم. يمكنك إرسال بلاغ آخر غدًا" },
            { ref: counters.doc(day), max: LAYER_LIMITS.guestReportsPerStablePerDay,
              message: "اكتمل عدد بلاغات الزوار لهذا الإسطبل اليوم. حاول غدًا" },
          );
        }
        const counts = await Promise.all(limits.map(async ({ ref, max, message }) => {
          const used = Number((await tx.get(ref)).data()?.count) || 0;
          ensure(used < max, message);
          return { ref, count: used + 1 };
        }));
        const managers = destination === "stable" ? await inboxMembers(tx, db, sid) : null;
        const createdAt = new Date(now).toISOString();
        for (const {ref, count} of counts) tx.set(ref, {count});
        if (managers) {
          const files=[];
          if(photo){
            const bytes=Buffer.from(photo.bytes), extension=photo.contentType==="image/jpeg"?"jpg":photo.contentType.split("/")[1];
            files.push({index:0,name:"صورة البلاغ."+extension,extension,mime:photo.contentType,size:bytes.length,chunks:1,sha256:createHash("sha256").update(bytes).digest("hex")});
            tx.create(ref.collection("files").doc("0").collection("chunks").doc("0"),{base64:bytes.toString("base64")});
          }
          const authorName = safeName(member?.deleted ? undefined : member?.displayName, safeName(who.u.displayName, ""));
          tx.create(ref, { destination, kind, ...(inquiry ? { inquiry:true } : {}), text, tracking, status: "new", createdAt, syncState: "queued", files,
            createdBy: uid, createdByName: authorName || "زائر", ...(authorName ? {} : {visitorNameFallback: true}), title: text.slice(0, 80) });
          for (const manager of managers) {
            const u = manager.data();
            tx.create(manager.ref.collection("staffAlerts").doc("report_" + id), { kind: "app_feedback", key: "report_" + id,
              userId: manager.id, page: "feedback", feedbackId: id,
              // إسطبلي (الجولة ٢٩، D64): النصان معًا، فيُقرأ التنبيه بلغة القارئ الحالية.
              ...(inquiry ? { inquiry: true } : {}),
              ...(inquiry
                ? storedAlertText(alertTexts({title: "سؤال جديد من زائر", body: text.slice(0, 200)}, {title: "New question from a visitor", body: text.slice(0, 200)}), u.language)
                : storedAlertText(alertTexts({title: "بلاغ لإدارة الإسطبل", body: "افتح صندوق البلاغات للاطلاع عليه."},
                  {title: "Report for stable management", body: "Open the reports inbox to review it."}), u.language)),
              read: false, createdAt, deliveryState: "pending" });
          }
        } else {
          // إسطبلي (D-131): إسطبل العضو المرسل، ليصله حل البلاغ في صندوقه. ليس في شاشة إدارة المنصة.
          tx.create(ref, { uid, email: who.u.email, kind, text, path: reportPath(data.path), tracking, status: "new", createdAt, ...(sid && activeMember(member) ? { stableId: sid } : {}) });
          tx.create(db.doc(inboxPath("report_" + id)), { type: "report", tracking, read: false, createdAt });
        }
        return { ok: true, tracking };
      });
    } catch (e) { refuse(e, "تعذر إرسال البلاغ"); }
  });

  return { stableImage, stableInvites, invitePreview, inviteAccept, stablePage, joinAsVisitor, platformAdmin, reportProblem };
}
