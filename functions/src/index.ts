import { onDocumentWritten } from "firebase-functions/v2/firestore";
import {onSchedule} from "firebase-functions/v2/scheduler";
import { purgeExpiredAccounts,finishDeletion, requestDeletion, requireActiveAccount } from "./account-deletion";
import { businessDay } from "./dates";
import { hideSalaryNames } from "./accounts";
import { unpaidSavedMonths } from "./unpaid-expenses";
import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, FieldValue, type DocumentSnapshot } from "firebase-admin/firestore";
import { HttpsError, serverFailure } from "./localized-error";
import { onCall, type CallableRequest } from "firebase-functions/v2/https";
import { ACCOUNTING_START_ACTIONS, TRANSFERRED_ACCOUNT } from "./owner-transfer";
import { assertOwnerLink, memberOwnerLink, VISITOR_NO_OWNER_LINK, withoutVisitorLink } from "./owners";
import { commandContent, RECEIPT_DIFFERENT, RECEIPT_REASON, savedRef, type SavedReceipt } from "./command-receipt";
import { needs } from "./operate-needs";
import { EXIT_CANCELS_BOOKING, HORSE_SAVE_BOOKING_STATUSES } from "./services";
import { visitorLeaveProblem } from "./visitor-leave";
import { VISITOR_SERVICES, visitorServiceChanges } from "./visitor-services";
import { storageCollection, normalizeRecord } from "./records";
import { storedRow, withoutSamePhotos } from "./stored-pack";
import { assertSession, sessionRevoked } from "./session-policy";
import { ledgerMarker } from "./ledger-refresh";
import { pushFunctions } from "./push-server";
import { notificationFunctions } from "./notification-server";
import { feedbackFunctions } from "./feedback-server";
import { employeeAttendanceAlert, employeeWaiverAlert } from "./alerts";
import {
  employeeLedger,
  employeeMonth,
  applyCommand,
  assertActionAllowed,
  emptyState,
  collections,
  Actor,
  Command,
  Row,
  ensure,
} from "./domain";
import {
  activeMember,
  canManageMembership,
  requireVerifiedAccount,
  resolveAccess,
  normalizeEmail,
  ROLES,
} from "./access";
import {
  stableIdOf,
  stablePath,
  memberPath,
  membershipPath,
  membershipIndex,
  membershipIndexStale,
  memberFieldsProblem,
  MAX_STABLES_PER_ACCOUNT,
  STABLE_NAME_MAX,
  memberCreateAllowed,
  filePath,
  pagePath,
  publicPath,
  inboxPath,
} from "./stables";
import { MEMBER_TYPE_HAS_HORSES, memberTypeLocked } from "./visibility-guards";
import { layerFunctions } from "./layers";
import { termsFunctions, termsGate, termsKindFor } from "./terms";
import { previewFunctions } from "./preview";
import { sampleDataFunction, samplePath, editedSampleKeys } from "./sample-data";
import { ensureStableCreate, ensureSwitch, loadSwitches, memberSwitchFunctions } from "./switches-server";
import { InputError, LAYER_LIMITS, cleanText, optionalText, cleanMapUrl, emptyPage, decodeImage, publicServices, publishedDetailsChange, publishedPageEvent, readPage, safeName, safePhone } from "./layer-rules";
import { recordPhone } from "./layer-text";
initializeApp();
// قاعدة البيانات الافتراضية للمشروع (المحاكي المحلي حتى الجولة ٥).
const databaseId = process.env.FIRESTORE_DATABASE_ID || "(default)";
const db = getFirestore();
// سجل قديم ينقصه حقل (اسم المالك مثلًا) لا يوقف حفظ العملية كلها: الحقل الغائب يبقى غائبًا.
db.settings({ ignoreUndefinedProperties: true });
// بلاغات التطبيق للمديرين: تُحفظ داخل إسطبلهم ويتابعها مديره الأساسي (بلا جسر GitHub ولا بريد).
export const appFeedback = feedbackFunctions(db, verifiedAccount).appFeedback;
const auth = getAuth();
// التنبيهات داخل التطبيق والمهام المجدولة للتغذية والتحصيل والمخزون. لا إشعارات جوال ولا تحديثات APK.
const notificationExports = notificationFunctions(db, databaseId, optionsForNotifications(), verifiedAccount);
export const sendManagementMessage = notificationExports.sendManagementMessage;
export const synchronizeFeeding = notificationExports.synchronizeFeeding;
export const closeMonthlyReports = notificationExports.closeMonthlyReports;
export const remindCollections = notificationExports.remindCollections;
export const inventoryAlert = notificationExports.inventoryAlert;
// إسطبلي: المهام المجدولة تمر على كل الإسطبلات بالتتابع؛ مهلة تسع دقائق بدل الافتراضية (دقيقة) كي لا تنقطع في منتصفها.
function optionsForNotifications() { return { region: process.env.FUNCTIONS_REGION || "us-central1", maxInstances: 5, timeoutSeconds: 540, memory: "1GiB" as const }; }
// invoker: الوظائف المستدعاة من التطبيق مفتوحة للنداء (والتحقق من الدخول والصلاحية داخل كل وظيفة).
// تُكتب صراحة لأن رفعاً تعثّر مرة ترك وظائف بلا هذه الصلاحية فرفضت كل الطلبات.
const options = {
  region: process.env.FUNCTIONS_REGION || "us-central1",
  maxInstances: 5,
  invoker: "public" as const,
  // إسطبلي (T-147): الأمر المالي يقرأ لقطات كل الأشهر؛ 256 ميجابايت الافتراضية لا تكفي إسطبلًا بخدمة يومية بعد سنة.
  memory: "1GiB" as const,
};
function bookingWindowStart(days: number, instant: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date(instant));
  return new Date(Date.parse(today + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}
/**
 * إسطبلي: التحقق الوحيد من الحساب لكل وظيفة مستدعاة: جلسة الأيام السبعة، ثم سجل الحساب نفسه، ثم requireVerifiedAccount
 * (Google أو بريد وكلمة مرور، وبريد مؤكَّد في السجل والرمز معاً). حساب بريد وكلمة مرور لم يؤكَّد بريده لا ينجح له أي طلب.
 */
async function verifiedAccount(request: { auth?: { uid: string; token: any } }) {
  if (!request.auth)
    throw new HttpsError("unauthenticated", "سجل الدخول أولًا");
  try { assertSession(request.auth.token.auth_time); }
  catch (error) { throw serverFailure(error, "انتهت جلسة الدخول", "account", "unauthenticated"); }
  const u = await auth.getUser(request.auth.uid);
  // جلسة صدرت قبل إبطال جلسات الحساب (إعادة تعيين كلمة المرور، أو استبدال Google لكلمة مرور غير مؤكَّدة) لا تُقبل.
  if (sessionRevoked(request.auth.token.auth_time, u.tokensValidAfterTime))
    throw new HttpsError("unauthenticated", "انتهت جلسة الدخول؛ سجّل الدخول مجددًا");
  const identity = {
    email: u.email,
    emailVerified:
      u.emailVerified && request.auth.token.email_verified === true,
    signInProvider: request.auth.token.firebase?.sign_in_provider,
    linkedProviders: (u.providerData || []).map((provider) => provider.providerId),
    disabled: u.disabled,
  };
  try {
    requireVerifiedAccount(identity);
  } catch (e) {
    throw serverFailure(e, "الدخول غير مسموح", "account", "permission-denied");
  }
  return { u, identity };
}
// إسطبلي (المرحلة ٣): طبقات ما قبل الدخول — الشعار، روابط الدعوة، الصفحة العامة، الزائر، مشرف المنصة، البلاغات.
export const deleteAccount = onCall(options, async request => {
  const { u } = await verifiedAccount(request);
  await requestDeletion(db, u.uid, u.email || "", request.data?.confirmation,request.data?.stableNames);
  return { accepted: true };
});
export const completeAccountDeletion = onDocumentWritten({
  document: "users/{uid}", region: options.region, database: databaseId, retry: true, timeoutSeconds: 540, memory: options.memory,
}, async event => {
  if (event.data?.after.data()?.deleting === true) await finishDeletion(db, auth, event.params.uid);
});
export const purgeDeletionArchive=onSchedule({region:options.region,schedule:"0 3 1 * *",timeZone:"Asia/Riyadh",retryCount:3,timeoutSeconds:540,memory:options.memory},
  async()=>{await purgeExpiredAccounts(db,auth,new Date().toISOString());});
const mobile = pushFunctions(db, options, databaseId, verifiedAccount);
export const { updatePushDevice, bookingPush, boardingPush, inviteAcceptedPush, reminderPush, boardingStatusPush, staffAlertPush, paymentPush } = mobile;
const layerExports = layerFunctions(db, options, verifiedAccount);
export const stableImage = layerExports.stableImage;
export const stableInvites = layerExports.stableInvites;
export const invitePreview = layerExports.invitePreview;
export const inviteAccept = layerExports.inviteAccept;
export const stablePage = layerExports.stablePage;
export const joinAsVisitor = layerExports.joinAsVisitor;
export const platformAdmin = layerExports.platformAdmin;
export const reportProblem = layerExports.reportProblem;
// إسطبلي: معاينة رابط صفحة الإسطبل العامة (/s/<المعرّف>) وصورتها (/og/<المعرّف>/<logo|cover>) لمن يجلب الرابط آلياً.
// وظيفة HTTP عامة تقرأ النسخة العامة المنشورة وحدها؛ الاستضافة توجّه المسارين إليها (scripts/live-config.mjs).
export const stablePreview = previewFunctions(db, options).stablePreview;
// إسطبلي: «جرّب ببيانات تجريبية» للمدير الأساسي: تعبئة الإسطبل ببيانات واضحة ومسح ما أُنشئ بالضبط.
export const sampleData = sampleDataFunction(db, options, verifiedAccount);
// إسطبلي: شروط وأحكام كل إسطبل (الإيواء والزيارة) وسجل الموافقات عليها.
export const stableTerms = termsFunctions(db, options, verifiedAccount).stableTerms;
// إسطبلي (D-130): مالك الإسطبل ونائبه يغيّران مفاتيح أعضائهما. المفاتيح العامة من platformAdmin.
export const memberSwitches = memberSwitchFunctions(db, options, verifiedAccount).memberSwitches;
/**
 * إنشاء إسطبل جديد: أي حساب بريده مؤكَّد (Google أو بريد وكلمة مرور)، بحد أقصى ثلاثة إسطبلات لكل حساب.
 * المنشئ يصير مديره الأساسي (primary). المعرّف مشتق من الحساب ومعرّف الطلب، فإعادة الطلب نفسه
 * تعيد الإسطبل نفسه، ولا يصطدم حسابان بمعرّف واحد (فلا يُكشف وجود إسطبل لغير أعضائه).
 */
export const createStable = onCall(options, async (request) => {
  const { u } = await verifiedAccount(request);
  const requestId = request.data?.requestId;
  if (typeof requestId !== "string" || !/^[a-zA-Z0-9_-]{6,100}$/.test(requestId))
    throw new HttpsError("invalid-argument", "معرف الطلب غير صحيح");
  // إسطبلي: الاسم بلا أسطر ولا رموز اتجاه أو تحكم مخفية (يظهر في الدعوات وقوائم الإسطبلات ووارد المنصة).
  let name: string;
  try { name = cleanText(request.data?.name, "اسم الإسطبل", 2, STABLE_NAME_MAX); }
  catch { throw new HttpsError("invalid-argument", `اكتب اسم الإسطبل (حتى ${STABLE_NAME_MAX} حرفًا)`); }
  // إسطبلي (المرحلة ٣): المدينة مطلوبة (يُرتَّب بها دليل الإسطبلات)، والحي والشعار اختياريان.
  let city: string, district: string, logo: ReturnType<typeof decodeImage> | null, description: string, mapUrl: string;
  try {
    city = cleanText(request.data?.city, "المدينة", 2, LAYER_LIMITS.cityMax);
    district = optionalText(request.data?.district, "الحي", LAYER_LIMITS.districtMax);
    // إسطبلي: الوصف وموقع الخريطة يطلبهما نموذج التسجيل (مع الشعار)، ويُحفظان مسودةً للصفحة العامة.
    description = optionalText(request.data?.description, "وصف الإسطبل", LAYER_LIMITS.descriptionMax);
    mapUrl = cleanMapUrl(request.data?.mapUrl);
    logo = request.data?.logo == null || request.data.logo === "" ? null : decodeImage(request.data.logo);
  } catch (e) {
    throw new HttpsError("invalid-argument", e instanceof InputError ? e.message : "بيانات الإسطبل غير صحيحة");
  }
  const stableId = "st" + createHash("sha256").update(`${u.uid}\n${requestId}`).digest("hex").slice(0, 24);
  try {
    return await db.runTransaction(async (tx) => {
      await requireActiveAccount(db, tx, u.uid);
      const ref = db.doc(stablePath(stableId)),
        old = await tx.get(ref);
      if (old.exists) {
        ensure(old.data()?.createdBy === u.uid, "تعذر إنشاء الإسطبل؛ أعد المحاولة");
        return { ok: true, stableId, created: false };
      }
      await ensureStableCreate(tx, db, u.uid);
      // إسطبلي: عداد إسطبلات الحساب وثيقة واحدة تُقرأ وتُكتب في المعاملة، فطلبان متزامنان لا يتجاوزان الحد
      // (الاستعلام وحده لا يمنع إدراجين متوازيين). الحسابات القديمة بلا عداد يبدأ عدادها من استعلام إسطبلاتها.
      const counterRef = db.doc(`accountLimits/${u.uid}`),
        counter = await tx.get(counterRef);
      const created = counter.exists
        ? Number(counter.data()?.stablesCreated || 0)
        : (await tx.get(db.collection("stables").where("createdBy", "==", u.uid).limit(MAX_STABLES_PER_ACCOUNT))).size;
      ensure(
        created < MAX_STABLES_PER_ACCOUNT,
        "وصلت إلى الحد: ثلاثة إسطبلات لكل حساب",
      );
      tx.set(counterRef, { stablesCreated: created + 1, updatedAt: new Date().toISOString() });
      const now = new Date().toISOString();
      const member = {
        uid: u.uid,
        displayName: safeName(u.displayName, "مالك الإسطبل"),
        email: u.email,
        phoneNumber: safePhone(u.phoneNumber),
        role: "admin",
        primary: true,
        disabled: false,
        membershipApproved: true,
        createdAt: now,
      };
      const logoVersion = logo ? Date.parse(now) : 0;
      tx.create(ref, { name, city, district, createdBy: u.uid, createdAt: now, status: "active", logo: logoVersion });
      tx.create(db.doc(memberPath(stableId, u.uid)), member);
      tx.create(db.doc(`${stablePath(stableId)}/settings/main`), {
        stableName: name,
        city,
        district,
        updatedAt: Timestamp.fromDate(new Date(now)),
      });
      if (description || mapUrl)
        tx.create(db.doc(pagePath(stableId)), { ...emptyPage(), options: { ...emptyPage().options, description, mapUrl } });
      if (logo)
        tx.create(db.doc(filePath(stableId, "logo")), {
          contentType: logo.contentType, data: Buffer.from(logo.bytes), size: logo.bytes.length,
          version: logoVersion, updatedBy: u.uid, updatedAt: now,
        });
      // حدث «إسطبل جديد» في وارد مشرف المنصة: معرّفه من معرّف الإسطبل فلا يتكرر، وفيه حقول تشغيلية فقط.
      tx.create(db.doc(inboxPath(`stable_${stableId}`)), { type: "stable", stableId, name, city, read: false, createdAt: now });
      tx.set(db.doc(membershipPath(u.uid, stableId)), membershipIndex(name, member));
      return { ok: true, stableId, created: true };
    });
  } catch (e) {
    throw serverFailure(e, "تعذر إنشاء الإسطبل", "createStable");
  }
});
/** إسطبلي (س5): يكتب فرق نسخ الزائر عن الخدمات داخل المعاملة القائمة. */
function writeVisitorServices(tx: FirebaseFirestore.Transaction, stableId: string, services: Row[], saved: FirebaseFirestore.QuerySnapshot) {
  const ref = db.collection(`${stablePath(stableId)}/${VISITOR_SERVICES}`);
  const { set, remove } = visitorServiceChanges(services, saved.docs.map((d) => ({ ...d.data(), id: d.id }) as Row));
  for (const { id, data } of set) tx.set(ref.doc(id), data);
  for (const id of remove) tx.delete(ref.doc(id));
}
/** التحقق من عضوية الحساب في الإسطبل المطلوب عند فتح التطبيق، وإصلاح فهرس عضويته إن اختلف. */
export const ensureProfile = onCall(options, async (request) => {
  const { u, identity } = await verifiedAccount(request);
  const stableId = stableIdOf(request.data);
  try {
    return await db.runTransaction(async (tx) => {
      const ref = db.doc(memberPath(stableId, u.uid)),
        snap = await tx.get(ref);
      resolveAccess(identity, snap.exists ? snap.data() : undefined);
      const member = snap.data()!;
      // كشف التشغيل بلا رواتب: للموظف، ولمن توقف عنه من الإدارة «الرواتب وصافي الشهر والتقارير» (D-130): القواعد تحجب عنه المصروفات نفسها.
      const ensureLedgerView = async () => ensure(member.role === "employee" || (member.role === "admin" && !(await loadSwitches(tx, db, stableId, member)).on.financeReports), "كشف التشغيل للموظف فقط");
      // إسطبلي (T-132 ب): شهر محفوظ واحد يعرضه الموظف. العضوية من وثيقته في الإسطبل المطلوب نفسه، والفلترة هنا: وثيقة الشهر محجوبة عنه في القواعد.
      if (request.data?.view === "employeeMonth") {
        await ensureLedgerView();
        const month = String(request.data?.month ?? "");
        ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), "الشهر غير صحيح");
        const saved = await tx.get(db.doc(`${stablePath(stableId)}/${storageCollection("financialPeriods")}/${month}`));
        const payments = await tx.get(db.collection(`${stablePath(stableId)}/${storageCollection("expensePayments")}`).where("period", "==", month));
        return { month, saved: saved.exists ? employeeMonth(normalizeRecord("financialPeriods", month, saved.data()!), payments.docs.map((d) => normalizeRecord("expensePayments", d.id, d.data()))) : null };
      }
      if (request.data?.view === "employeeLedger") {
        await ensureLedgerView();
        const state = emptyState();
        const part = request.data?.part;
        const names: ("expenses"|"expensePayments"|"income")[] = part === "income" ? ["income"]
          : part === "costs" ? ["expenses","expensePayments"] : ["expenses","expensePayments","income"];
        for (const name of names) {
          const rows = await tx.get(db.collection(stablePath(stableId) + "/" + storageCollection(name)).limit(4001));
          ensure(rows.size <= 4000, "تجاوز الكشف حد العرض؛ تواصل مع مالك الإسطبل");
          state[name] = rows.docs.map(d => normalizeRecord(name, d.id, d.data()));
        }
        // إسطبلي (P-047): توزيع السند قد يحمل اسم راتب محمّل على خيل: تُعرف الرواتب من وثائقها.
        if (part === "income") {
          const salaries = await tx.get(db.collection(stablePath(stableId) + "/expenses").where("expenseCategory", "==", "salary").select("name", "expenseCategory"));
          return { income: hideSalaryNames(state.income, salaries.docs.map((d) => ({ id: d.id, ...d.data() }))) };
        }
        const ledger = employeeLedger(state);
        const base = db.doc(stablePath(stableId));
        const saved = await tx.get(base.collection("financialPeriods").orderBy("basis").startAfter(null).select("closed", "reopened", "basis.accountingStart", "basis.expenses", "basis.mealTypes", "basis.packed"));
        // إسطبلي (D-141): أي الأشهر المحفوظة عليها غير مسدد يراه، بتعريف كل شهر: مصروف حُذف بعد إقفاله أو نقص يبقى. لا يخرج من هنا إلا معرّف الشهر.
        const settings = await tx.get(base.collection("settings"));
        state.settings = settings.docs.map((d) => normalizeRecord("settings", d.id, d.data()));
        state.financialPeriods = saved.docs.map((d) => { const p = normalizeRecord("financialPeriods", d.id, d.data()); return { ...p, basis: { ...p.basis, horses: [], income: [], mealTypes: p.basis?.mealTypes || [], expenses: p.basis?.expenses || [] } }; });
        const unpaidMonths = unpaidSavedMonths(state, businessDay(new Date().toISOString()).slice(0, 7));
        const closedIds = saved.docs.filter(doc => doc.get("closed") === true).map(doc => doc.id).sort();
        // إسطبلي (الجولة ٣١، الإصلاح الرابع، B): معرّفات الأشهر المقفلة وحدها (بلا أي رقم من التقارير)، لتطابق
        // معاينة الموظف عند تسجيل خيل جديد ما يحفظه الخادم في «أشهر سابقة».
        // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٣): والأشهر المفتوحة (المعرّفات وحدها)، ليقفل تجهيز المعاينة ما انقضى منها كالخادم.
        const openIds = saved.docs.filter(doc => doc.get("closed") !== true).map(doc => doc.id).sort();
        return part === "costs" ? {expenses:ledger.expenses,expensePayments:ledger.expensePayments,closedMonths:closedIds,openMonths:openIds,unpaidMonths}
          : {...ledger,closedMonths:closedIds,openMonths:openIds,unpaidMonths};
      }
      const stable = await tx.get(db.doc(stablePath(stableId))),
        indexRef = db.doc(membershipPath(u.uid, stableId)),
        index = await tx.get(indexRef);
      // إسطبلي (س5): نسخ الخدمات التي يقرؤها الزائر تُطابَق بالخدمات عند دخوله (الترحيل، وما كُتب خارج service.save). القراءة قبل أي كتابة.
      const shown = member.role === "visitor" ? {
        services: await tx.get(db.collection(`${stablePath(stableId)}/services`).where("visitorVisible", "==", true).limit(400)),
        saved: await tx.get(db.collection(`${stablePath(stableId)}/${VISITOR_SERVICES}`).limit(400)),
      } : null;
      // إسطبلي: اسم أو جوال مخزّن بغير نص (أو طويل أو برموز مخفية) يُصلَح عند الدخول، فلا يصل إلى شاشات غيره.
      const repair: Record<string, string | boolean> = {};
      if (request.data?.language !== undefined) {
        const language = request.data.language;
        ensure(language === "ar" || language === "en", "لغة غير معتمدة");
        ensure(request.data.uid === undefined || request.data.uid === u.uid, "حدد حسابك");
        if (member.language !== language) repair.language = language;
      }
      if (member.disabled === undefined) repair.disabled = false;
      const name = safeName(member.displayName, safeName(u.displayName, "عضو")), phone = safePhone(member.phoneNumber);
      if (member.displayName !== name) repair.displayName = name;
      if (member.phoneNumber !== undefined && member.phoneNumber !== phone) repair.phoneNumber = phone;
      if (Object.keys(repair).length) tx.update(ref, repair);
      if (shown) writeVisitorServices(tx, stableId, shown.services.docs.map((d) => normalizeRecord("services", d.id, d.data())), shown.saved);
      const wanted = membershipIndex(stable.data()?.name, member);
      // إسطبلي (الجولة ٣٣، ج-01): primary الغائب (فهرس قبل الجولة ٣٢) يُكتب true أو false صريحًا (membershipIndexStale).
      if (membershipIndexStale(index.exists ? index.data() : undefined, wanted))
        tx.set(indexRef, wanted);
      return { ok: true };
    });
  } catch (e) {
    throw serverFailure(e, "الدخول غير مسموح", "ensureProfile", "permission-denied");
  }
});
/** إيصالات الأوامر ببصماتها: يكتبها الخادم ولا يقرؤها أي حساب (firestore.rules). */
const RECEIPTS = "commandReceipts", fingerprint = (content: string) => createHash("sha256").update(content).digest("hex");
// الوقت مصدره الخادم. التجربة المحلية تستدعي المعالج نفسه بساعة أعمال تاريخية.
export const operate = onCall(options, request => operateRequest(request, new Date().toISOString()));
export async function operateRequest(request: Pick<CallableRequest, "auth" | "data">, instant: string): Promise<{ ok: true; returned?: boolean; saved?: SavedReceipt }> {
  const { identity } = await verifiedAccount(request);
  const { stableId: _stable, ...command } = (request.data ?? {}) as Command & { stableId?: unknown };
  const c = command as Command;
  if (
    typeof c.action !== "string" || !Object.hasOwn(needs, c.action) ||
    // إسطبلي: معرّف الطلب نص إلزامي (التعبير وحده كان يقبل undefined بعد تحويله لنص).
    typeof c.requestId !== "string" || !/^[a-zA-Z0-9_-]{6,100}$/.test(c.requestId)
  )
    throw new HttpsError("invalid-argument", "عملية غير معروفة");
  // كل قراءة وكتابة في هذه العملية تحت مسار الإسطبل المطلوب فقط.
  const stableId = stableIdOf(request.data),
    base = stablePath(stableId);
  // معرّف السجل اختياري (التطبيق يرسله فارغاً عند الإنشاء)؛ إن وُجد فهو اسم وثيقة واحدة لا مسار.
  if (c.id != null && c.id !== "" && (typeof c.id !== "string" || !/^[^/]{1,200}$/.test(c.id)))
    throw new HttpsError("invalid-argument", "معرف السجل غير صحيح");
  try {
    return await db.runTransaction(async (tx) => {
      const p = await tx.get(db.doc(memberPath(stableId, request.auth!.uid)));
      resolveAccess(identity, p.exists ? p.data() : undefined);
      ensure(p.exists, "الحساب غير متاح");
      // إسطبلي (D-143): إعادة أمر حُفظ وضاع رده تنجح لصاحبه، ولو أُوقف مفتاحه بعد الحفظ. لا يُكتب شيء ولا يُقرأ غير الإيصال وبصمته.
      // إسطبلي (T-157): المحتوى نفسه: كانت محفوظة. محتوى آخر: رفض مرمّز. إيصال أقدم من البصمة: لا يُعرف. ويصله معرّف السجل وحده، فيعرضه من بياناته التي يقرؤها.
      const receipt = await tx.get(db.doc(`${base}/activities/${c.requestId}`)), mark = db.doc(`${base}/${RECEIPTS}/${c.requestId}`);
      if (receipt.exists && receipt.data()?.performedBy === p.id) {
        const saved = (await tx.get(mark)).data(), record = saved ? saved.record : savedRef(c);
        if (saved && saved.fingerprint !== fingerprint(commandContent(c)))
          throw new HttpsError("failed-precondition", RECEIPT_DIFFERENT, { reason: RECEIPT_REASON, ...(record ? { record } : {}) });
        return { ok: true, ...(saved?.returned ? { returned: true } : {}), saved: { match: saved ? "same" : "unknown", ...(record ? { record } : {}) } };
      }
      // إسطبلي (D-130): المفاتيح تُقرأ مع كل أمر داخل معاملته، فالإيقاف يسري على الجهاز المفتوح من أول أمر بعده.
      const { on, openers } = await loadSwitches(tx, db, stableId, p.data());
      const actor: Actor = { ...withoutVisitorLink(p.data() as Actor), uid: p.id, switches: on, switchOpeners: openers };
      // إسطبلي: صفة العضو تُفحص قبل قراءة أي مجموعة؛ أمر للإدارة من زائر أو مالك يُرفض بلا قراءة.
      assertActionAllowed(actor, c.action, c.data);
      ensure(!receipt.exists, "معرف عملية مستخدم");
      // إسطبلي: طلب الإيواء وحجز الزائر يشترطان الموافقة على شروط الإسطبل الحالية؛ سجل الموافقة يُكتب مع الأمر نفسه.
      const recordTerms = await termsGate(tx, db, stableId, termsKindFor(c.action, String(actor.role)), (c.data as any)?.termsVersion,
        { uid: actor.uid, name: actor.displayName, email: p.data()?.email, phone: p.data()?.phoneNumber }, { action: c.action, requestId: c.requestId });
      // (أُزيل شرط إصدار تطبيق أندرويد: إسطبلي تطبيق ويب، والنسخة دائماً الأحدث.)
      const state = emptyState();
      state.users = [normalizeRecord("users", p.id, p.data()!)];
      // Read only collections required by the operation, inside the same transaction.
      for (const name of needs[c.action]) {
        const ref = db.collection(`${base}/${storageCollection(name)}`);
        // إسطبلي (D-139): صورة خيل واحد: تُقرأ وثيقته وحدها، لا خيل الإسطبل كله بصورهم.
        if (name === "horses" && c.action === "horse.photo") {
          const one = c.id ? await tx.get(ref.doc(c.id)) : undefined;
          state.horses = one?.exists ? [normalizeRecord("horses", one.id, one.data()!)] : [];
          continue;
        }
        if (name === "owners" && c.action === "request.create") {
          if (actor.ownerRecordId) {
            const owner = await tx.get(ref.doc(actor.ownerRecordId));
            if (owner.exists) state.owners = [normalizeRecord("owners",owner.id,owner.data()!)];
          }
          continue;
        }
        // إسطبلي (الجولة ٣١، الإصلاح التاسع): حفظ الخيل يقرأ الحجوزات المؤكدة على هذا الخيل وحده (قفل المالك للموظف)، أيًّا كان تاريخها؛
        // وإنشاء خيل جديد لا حجز عليه.
        if (name === "bookings" && c.action === "horse.save") {
          // إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١ وCx٧-٤): والمعلّقة أيضًا (قفل المالك وتحويل «ملك الإسطبل» يعدّان الحجز المفتوح برسوم).
          // إسطبلي (الجولة ٣٢، الإصلاح، R-1/R-2): وحجوزات الخيل التي قد تكون أموالها على كشفه (حضر، لم يحضر، إلغاء متأخر) يتبع مبلغها
          // اختيار نقل الملكية (bookingOnHorseAccount)؛ كل حالة باستعلام محدود كالمؤكد.
          const snaps = [];
          if (c.id) for (const status of HORSE_SAVE_BOOKING_STATUSES)
            snaps.push(await tx.get(ref.where("horseId", "==", c.id).where("status", "==", status).limit(4001)));
          ensure(snaps.every((snap) => snap.size <= 4000), "حجم السجلات يتجاوز حد التشغيل الحالي؛ يلزم ترقية الاستعلامات قبل المتابعة");
          state.bookings = snaps.flatMap((snap) => snap.docs.map((doc) => normalizeRecord(name, doc.id, doc.data())));
          continue;
        }
        // إسطبلي (الجولة ٣٢، N-08): الإخراج يقرأ حجوزات هذا الخيل المؤكدة وحدها (يلغي ما بعد تاريخ الخروج)، أيًّا كان تاريخها.
        // إسطبلي (الجولة ٣٣، مراجعة ٦): والمعلّقة أيضًا (EXIT_CANCELS_BOOKING)، باستعلام المساواة نفسه لكل حالة (كـhorse.save)، بلا فهرس مركّب.
        // (مراجعة ٩، القراءة بلا حد زمني: خارج الجولة ٣٣؛ تحتاج فهرسًا مركّبًا.)
        if (name === "bookings" && c.action === "horse.checkout") {
          const reads = [];
          if (c.id) for (const status of EXIT_CANCELS_BOOKING)
            reads.push(tx.get(ref.where("horseId", "==", c.id).where("status", "==", status).limit(4001)));
          const snaps = await Promise.all(reads);
          ensure(snaps.every((snap) => snap.size <= 4000), "حجم السجلات يتجاوز حد التشغيل الحالي؛ يلزم ترقية الاستعلامات قبل المتابعة");
          state.bookings = snaps.flatMap((snap) => snap.docs.map((doc) => normalizeRecord(name, doc.id, doc.data())));
          continue;
        }
        // Bookings and slot counts grow every day; a command only needs the recent window.
        const recent = name === "bookings" ? bookingWindowStart(-60, instant)
          : name === "bookingSlots" ? bookingWindowStart(-2, instant) : "";
        let snapshot = await tx.get(
          (recent ? ref.where("date", ">=", recent) : ref).limit(4001),
        );
        // إسطبلي: نافذة الحجوزات تضيق إلى أسبوع قبل اليوم إن امتلأت (ما بعده كله يُقرأ)، فلا يتوقف الحجز كله.
        if (name === "bookings" && snapshot.size > 4000)
          snapshot = await tx.get(ref.where("date", ">=", bookingWindowStart(-7, instant)).limit(4001));
        ensure(
          snapshot.size <= 4000,
          "حجم السجلات يتجاوز حد التشغيل الحالي؛ يلزم ترقية الاستعلامات قبل المتابعة",
        );
        state[name] = snapshot.docs.map((doc) =>
          normalizeRecord(name, doc.id, doc.data()),
        );
      }
      // إسطبلي (T-153): كشوف الخيل المنقول المحفوظة وحدها من «سجل العمليات»، لتُقارن بالمحسوبة.
      if (ACCOUNTING_START_ACTIONS.includes(c.action))
        state.activities = (await tx.get(db.collection(`${base}/activities`).where("action", "==", TRANSFERRED_ACCOUNT))).docs.map((doc) => normalizeRecord("activities", doc.id, doc.data()));
      if (["income.collect", "income.pay"].includes(c.action))
        ensure(
          !state.expenses.some(
            (e) =>
              e.frequency === "once" &&
              e.horseIds?.includes(c.id) &&
              !e.allocations,
          ),
          "توجد مصروفات قديمة تحتاج اعتماد توزيعها من مالك الإسطبل قبل الدفعات المستلمة",
        );
      if (!["booking.create", "horse.save", "horse.checkout"].includes(c.action) && c.id && needs[c.action].includes("bookings")
        && !state.bookings.some((b) => b.id === c.id)) {
        const one = await tx.get(db.doc(`${base}/bookings/${c.id}`));
        if (one.exists) state.bookings.push(normalizeRecord("bookings", one.id, one.data()!));
      }
      // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٦): الحجز الجديد يُنشأ بمعرّف العملية؛ حجز قديم بالمعرّف نفسه خارج نافذة القراءة يُقرأ،
      // فيرفض الإنشاء بدل أن يستبدله.
      if (c.action === "booking.create" && !state.bookings.some((b) => b.id === c.requestId)) {
        const one = await tx.get(db.doc(`${base}/bookings/${c.requestId}`));
        if (one.exists) state.bookings.push(normalizeRecord("bookings", one.id, one.data()!));
      }
      // إسطبلي: عداد يوم الحجز المستهدف يُقرأ دائماً، ولو كان خارج نافذة القراءة (طلب معلّق قديم يُرفض مثلاً).
      const target = c.id && needs[c.action].includes("bookingSlots") ? state.bookings.find((b) => b.id === c.id) : undefined;
      if (target && !state.bookingSlots.some((x) => x.id === `${target.serviceId}_${target.date}`)) {
        const slot = await tx.get(db.doc(`${base}/bookingSlots/${target.serviceId}_${target.date}`));
        if (slot.exists) state.bookingSlots.push(normalizeRecord("bookingSlots", slot.id, slot.data()!));
      }
      const next = applyCommand(state, actor, c, instant);
      // إسطبلي: اسم الإسطبل محفوظ أيضاً في وثيقة الإسطبل وفهرس عضويات الأعضاء؛ يتغير معها في نفس المعاملة.
      const savedName = (rows: typeof state.settings) => String(rows.find((x) => x.id === "main")?.stableName || "");
      const renamed = c.action === "settings.save" && savedName(next.settings) !== savedName(state.settings);
      // إسطبلي (المرحلة ٣): المدينة والحي تُحفظان أيضاً في وثيقة الإسطبل؛ وترقية الزائر لمالك تحدّث فهرس عضويته؛
      // وخدمات الحجز المعروضة في الصفحة العامة المنشورة تتبع دليل الخدمات. كل ذلك في نفس المعاملة.
      const stable = ["settings.save", "request.accept"].includes(c.action) ? await tx.get(db.doc(base)) : undefined;
      const live = ["service.save", "settings.save"].includes(c.action) ? await tx.get(db.doc(publicPath(stableId))) : undefined;
      const livePage = live?.exists ? readPage((await tx.get(db.doc(pagePath(stableId)))).data()) : undefined;
      // إسطبلي (D-128، P-031): موظف ألغى رسوم عدم الحضور: إشعار لمالك الإسطبل ونائبه يُكتب مع الإلغاء نفسه. إلغاء مالك الإسطبل أو نائبه بلا إشعار.
      const waiverManagers = c.action === "booking.fee.waive" && actor.role === "employee"
        ? (await tx.get(db.collection(`${base}/users`).where("role", "==", "admin"))).docs.filter((doc) => activeMember(doc.data())) : [];
      const visitorCopies = c.action === "service.save" || (c.action === "stable.setup" && c.data?.boardingPrices) ? await tx.get(db.collection(`${base}/${VISITOR_SERVICES}`).limit(400)) : undefined;
      // إسطبلي: سجلات «البيانات التجريبية» التي يغيّرها هذا الأمر تُعلَّم فلا يمسحها «مسح البيانات التجريبية».
      const sample = await tx.get(db.doc(samplePath(stableId)));
      const changedKeys: string[] = [];
      let writes=0;
      for (const name of collections) {
        const before = new Map(state[name].map((r) => [r.id, r]));
        for (const row of next[name]) {
          if (JSON.stringify(before.get(row.id)) !== JSON.stringify(row)) {
            ensure(++writes<=450,"حجم العملية يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية");
            const { id, ...value } = row;
            for (const key of ["createdAt", "updatedAt", "collectedAt"])
              if (typeof value[key] === "string")
                value[key] = Timestamp.fromDate(new Date(value[key]));
            if (name === "income") {
              value.dueDate = Timestamp.fromDate(new Date(value.dueDate));
              value.status = row.status || "collected";
            }
            const ref = db.doc(`${base}/${storageCollection(name)}/${id}`), stored = storedRow(name, value), part = withoutSamePhotos(name, before.get(id), stored);
            if (part) tx.update(ref, { ...part.fields, ...Object.fromEntries(part.removed.map((k) => [k, FieldValue.delete()])) });
            else tx.set(ref, stored);
            changedKeys.push(`${name}/${id}`);
          }
          before.delete(row.id);
        }
        for (const id of before.keys()) {
          ensure(++writes<=450,"حجم العملية يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية");
          tx.delete(db.doc(`${base}/${storageCollection(name)}/${id}`));
          changedKeys.push(`${name}/${id}`);
        }
      }
      const { content, ...kept } = next.commandReceipts!.at(-1)!;
      tx.set(mark, { ...(kept.record ? { record: kept.record } : {}), ...(kept.returned ? { returned: true } : {}), fingerprint: fingerprint(String(content)), createdAt: Timestamp.fromDate(new Date(instant)) });
      const marker = ledgerMarker(changedKeys,c.requestId,businessDay(instant).slice(0,7));
      if (marker) tx.set(db.doc(base+"/operationUpdates/ledger"),marker,{merge:true});
      recordTerms?.();
      // إسطبلي: صيانة الفتح التلقائية (finance.rollover) ليست تعديلاً من المستخدم، فلا تعلّم السجلات التجريبية.
      const edited = editedSampleKeys(sample.data(), c.requestId, changedKeys, c.action);
      if (edited.length) tx.update(sample.ref, { edited: FieldValue.arrayUnion(...edited) });
      if (c.action === "settings.save" && stable) {
        const main = next.settings.find((x) => x.id === "main") || { id: "main" };
        const place = { city: String(main.city || stable.data()?.city || ""), district: String(main.district ?? stable.data()?.district ?? "") };
        if (place.city !== stable.data()?.city || place.district !== stable.data()?.district) tx.set(db.doc(base), place, { merge: true });
      }
      // إسطبلي (الجولة ٢٧): موعد استحقاق رسوم الإيواء يُنسخ إلى وثيقة الإسطبل، فيقرؤه طالب الإيواء (والزائر لا يقرأ الإعدادات).
      // الخادم يتحقق من الطلب بالإعداد نفسه داخل المعاملة؛ النسخة للعرض فقط.
      if (c.action === "stable.setup") {
        const timing = next.settings.find((x) => x.boardingDueTiming)?.boardingDueTiming;
        if (timing) tx.set(db.doc(base), { boardingDueTiming: timing }, { merge: true });
      }
      if (c.action === "request.accept" && stable) {
        const me = next.users.find((user) => user.id === actor.uid);
        if (me && me.role !== actor.role) tx.set(db.doc(membershipPath(actor.uid, stableId)), membershipIndex(stable.data()?.name, me));
      }
      // إسطبلي (D-128): الاسم والمدينة والحي ورقم واتساب المعروض تنتقل إلى الصفحة المنشورة مع حفظ «بيانات الإسطبل»، أيًّا كان من حفظها، ويصل مدير
      // المنصة إشعار «صفحة معدّلة». (كان الرقم القديم يُسحب وحده، والباقي ينتظر مراجعة نسخة جديدة.) الشعار المنشور يتغير بنشر مالك الإسطبل.
      if (c.action === "settings.save" && livePage && live?.exists) {
        const main = next.settings.find((x) => x.id === "main") || ({ id: "main" } as Row);
        const details = { name: savedName(next.settings), city: String(main.city || stable?.data()?.city || ""),
          district: String(main.district ?? stable?.data()?.district ?? ""), whatsapp: String(main.whatsapp || "") };
        const change = publishedDetailsChange(live.data()!, details, livePage.options.publishWhatsapp);
        if (change) {
          const version = livePage.lastVersion + 1;
          tx.update(live.ref, { ...change, version });
          tx.set(db.doc(pagePath(stableId)), { ...livePage, lastVersion: version, live: { version } });
          tx.set(db.doc(inboxPath(`page_${stableId}_${version}`)), publishedPageEvent(stableId, version, details, "edit", instant));
        }
      }
      const waived = waiverManagers.length ? next.bookings.find((b) => b.id === c.id) : undefined;
      const undone = waived?.attendanceUndone?.at === instant;
      if (undone) for (const manager of waiverManagers) {
        const alert = employeeAttendanceAlert(manager.id, waived!, String(waived!.attendanceUndone.byName || ""), String(c.data?.reason || "").trim(), instant, manager.data().language);
        tx.set(manager.ref.collection("staffAlerts").doc(alert.key), alert);
      } else if (waived?.feeWaiver) for (const manager of waiverManagers)
        tx.set(manager.ref.collection("staffAlerts").doc("employee_waiver_" + waived.id), employeeWaiverAlert(manager.id, waived, String(waived.feeWaiver.byName || ""), String(c.data?.reason || "").trim(), instant, manager.data().language));
      // إسطبلي (س5): نسخة الزائر تتغير مع الخدمة في المعاملة نفسها، فلا يرى سعرًا قديمًا بعد حفظ الجديد.
      if (visitorCopies) writeVisitorServices(tx, stableId, next.services, visitorCopies);
      if (c.action === "service.save" && live?.exists) {
        const services = publicServices(next.services);
        const shown = (live.data()?.services || []) as { name: string }[];
        // إسطبلي (D-128، P-077): خدمة انضافت للصفحة المنشورة أو تغيّر اسمها نص جديد يراه الناس، فيصل مدير المنصة «صفحة معدّلة». السعر والمدة بلا إشعار.
        const added = services.some((x) => !shown.some((y) => y.name === x.name));
        if (JSON.stringify(services) !== JSON.stringify(shown)) {
          const version = livePage!.lastVersion + 1;
          tx.update(live.ref, { services, ...(added ? { version } : {}) });
          if (added) {
            tx.set(db.doc(pagePath(stableId)), { ...livePage, lastVersion: version, live: { version } });
            tx.set(db.doc(inboxPath(`page_${stableId}_${version}`)), publishedPageEvent(stableId, version, { name: String(live.data()?.name || ""), city: String(live.data()?.city || "") }, "edit", instant));
          }
        }
      }
      if (c.action === "settings.save" && stable && (renamed || stable.data()?.name !== savedName(next.settings))) {
        const name = savedName(next.settings);
        tx.set(db.doc(base), { name }, { merge: true });
        for (const member of next.users.filter((user) => !user.deleted)) {
          ensure(++writes<=450,"حجم العملية يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية");
          tx.set(db.doc(membershipPath(member.id, stableId)), membershipIndex(name, member));
        }
      }
      // إسطبلي (D-142): وافق على عرض تغيّرت خدمته، فعاد إلى الإسطبل ولم يُسجَّل شيء.
      const answered = ["request.accept", "service.add.respond"].includes(c.action) ? next.registrationRequests.find((r) => r.id === c.id) : undefined;
      return { ok: true, ...(answered?.returned ? { returned: true } : {}) };
    });
  } catch (e) {
    throw serverFailure(e, "تعذر حفظ العملية", "operate " + c.action);
  }
}
type Tx = FirebaseFirestore.Transaction;
/** معرّف سجل المالك المقبول (حروف لاتينية وأرقام و_ و-، حتى ١٢٨). */
const OWNER_RECORD_ID = /^[a-zA-Z0-9_-]{1,128}$/;
/** دعوات مفتوحة أنشأها حساب في إسطبل (تُقرأ قبل أي كتابة في المعاملة). */
const openInvitesOf = async (tx: Tx, stableId: string, uid: string) =>
  (await tx.get(db.collection("invites").where("stableId", "==", stableId).where("createdBy", "==", uid).where("status", "==", "open").limit(100))).docs;
/** إسطبلي: من فقد صفة المدير (أُوقف أو حُذف أو غادر أو تغيّرت صفته) تُلغى دعواته المفتوحة. */
const revokeAll = (tx: Tx, invites: FirebaseFirestore.QueryDocumentSnapshot[]) => {
  for (const invite of invites) tx.update(invite.ref, { status: "revoked", revokedAt: Timestamp.now(), revokedReason: "creator" });
};
export const manageMember = onCall(options, async (request) => {
  const { identity } = await verifiedAccount(request);
  const caller = request.auth!.uid,
    { action, data = {}, id } = request.data ?? {};
  // إسطبلي: الأعضاء عضويات داخل الإسطبل المطلوب. المدير يدير أعضاء إسطبله فقط، ولا يمس حساب Google نفسه
  // (التعطيل والحذف يخصان العضوية في هذا الإسطبل؛ فالحساب قد يكون عضواً في إسطبل آخر).
  const stableId = stableIdOf(request.data),
    base = stablePath(stableId),
    callerRef = db.doc(memberPath(stableId, caller));
  const assertAdmin = (p: DocumentSnapshot, message: string) => {
    resolveAccess(identity, p.exists ? p.data() : undefined);
    ensure(p.data()?.role === "admin" && !p.data()?.disabled, message);
  };
  /** إسطبلي (D-130، P-059): «إدارة الأعضاء والموظفين» بمفتاحها. موظف فُتحت له يدير غير الإدارة فقط. */
  const assertManager = async (tx: Tx, p: DocumentSnapshot, message: string) => {
    const role = resolveAccess(identity, p.exists ? p.data() : undefined);
    ensure((role === "admin" || role === "employee") && !p.data()?.disabled, message);
    await ensureSwitch(tx, db, stableId, p.data()!, "membersManage", message);
  };
  try {
    // إسطبلي: «مغادرة الإسطبل» لأي عضو غير المدير الأساسي، على عضويته هو فقط. خيله وسجلاته تبقى في الإسطبل.
    if (action === "leave") {
      await db.runTransaction(async (tx) => {
        const me = await tx.get(callerRef);
        resolveAccess(identity, me.exists ? me.data() : undefined);
        ensure(me.data()?.primary !== true, "مالك الإسطبل لا يغادر إسطبله");
        const ownerRef = me.data()?.ownerRecordId ? db.doc(`${base}/owners/${me.data()!.ownerRecordId}`) : null;
        const owner = ownerRef ? await tx.get(ownerRef) : null;
        const mine = await openInvitesOf(tx, stableId, caller);
        // إسطبلي (س6): الزائر يسدد رسومه ويلغي حجوزاته القادمة قبل المغادرة.
        if (me.data()?.role === "visitor") {
          const account = await tx.get(db.doc(`${base}/visitorAccounts/${caller}`));
          const visits = await tx.get(db.collection(`${base}/bookings`).where("who", "==", "visitor").where("visitorId", "==", caller).limit(4000));
          const problem = visitorLeaveProblem(account.exists ? normalizeRecord("visitorAccounts", account.id, account.data()!) : undefined,
            visits.docs.map((d) => normalizeRecord("bookings", d.id, d.data())), Date.now());
          ensure(!problem, problem);
        }
        if (ownerRef && owner?.exists && owner.data()?.linkedUserId === caller)
          tx.update(ownerRef, { linkedUserId: "", updatedAt: Timestamp.now() });
        tx.update(callerRef, { disabled: true, deleted: true, deletedAt: new Date().toISOString(), leftBySelf: true });
        tx.delete(db.doc(membershipPath(caller, stableId)));
        // دعواته المفتوحة (إن كان مديراً) تُلغى معه.
        revokeAll(tx, mine);
      });
      await db.collection(`${base}/activities`).add({ action: "member.leave", performedBy: caller, ownerId: caller, createdAt: new Date().toISOString() });
      return { ok: true };
    }
    // مفتاح الإدارة يُفحص داخل معاملة الأمر نفسه؛ هنا العضوية، ومفتاح الموظف (متوقف افتراضيًا) قبل أي ردّ آخر.
    await db.runTransaction(async (tx) => {
      const me = await tx.get(callerRef);
      if (me.data()?.role === "admin") assertAdmin(me, "إدارة الأعضاء لمالك الإسطبل فقط");
      else await assertManager(tx, me, "إدارة الأعضاء لمالك الإسطبل فقط");
    });
    ensure(
      ["create", "update", "disable", "enable", "delete"].includes(
        action,
      ),
      "عملية غير معروفة",
    );
    // إسطبلي: إضافة عضو ببريده (بلا موافقته) كانت تضع إسطبلاً في قائمة أي حساب، وتنشئ حسابات لأي بريد،
    // وتعيد معرّف حساب أي بريد. التطبيق يضيف الأعضاء بروابط الدعوة وحدها (يقبلها صاحبها بنفسه)؛ «create» باقٍ
    // لبيانات العرض والفحوص على المحاكي (مشروع demo-) فقط، ولا يعيد معرّف الحساب.
    if (action === "create") {
      ensure(memberCreateAllowed(process.env.GCLOUD_PROJECT), "أضف الأعضاء برابط دعوة من «الأعضاء»؛ الإضافة بالبريد غير متاحة");
      ensure(
        (ROLES as readonly string[]).includes(data.role),
        "حدد نوع العضوية",
      );
      ensure(
        typeof data.email === "string" &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email),
        "البريد غير صحيح",
      );
      ensure(!memberFieldsProblem("create", data), memberFieldsProblem("create", data));
      let u;
      try {
        u = await auth.getUserByEmail(normalizeEmail(data.email));
      } catch (e: any) {
        if (e.code !== "auth/user-not-found") throw e;
        u = await auth.createUser({
          email: normalizeEmail(data.email),
          displayName: data.displayName.trim(),
          emailVerified: false,
        });
      }
      await db.runTransaction(async (tx) => {
        await requireActiveAccount(db, tx, u.uid);
        const callerMember = await tx.get(callerRef);
        assertAdmin(callerMember, "هذا الإجراء لمالك الإسطبل ونائبه");
        await assertManager(tx, callerMember, "هذا الإجراء لمالك الإسطبل ونائبه");
        ensure(canManageMembership(callerMember.data()!, undefined, data.role), "إدارة النواب لمالك الإسطبل فقط");
        const stable = await tx.get(db.doc(base));
        const ref = db.doc(memberPath(stableId, u.uid)),
          old = await tx.get(ref);
        // عضوية محذوفة سابقاً في هذا الإسطبل تُعاد إضافتها كعضوية جديدة (الحساب نفسه لم يُحذف).
        const previous = old.exists && !old.data()?.deleted ? old.data() : undefined;
        ensure(
          !previous ||
            (!previous.membershipApproved && !previous.disabled && previous.primary !== true),
          "العضو مسجل بالفعل؛ استخدم تعديل العضو",
        );
        ensure(data.role !== "visitor" || !data.ownerRecordId, VISITOR_NO_OWNER_LINK);
        const ownerId =
          data.ownerRecordId || (data.role === "owner" ? u.uid : "");
        ensure(
          !ownerId || OWNER_RECORD_ID.test(ownerId),
          "معرف المالك غير صحيح",
        );
        const ownerRef = ownerId ? db.doc(`${base}/owners/${ownerId}`) : null;
        const ownerSnap = ownerRef ? await tx.get(ownerRef) : null;
        if (data.role === "viewer" && ownerRef) {
          ensure(ownerSnap?.exists, "سجل المالك غير موجود");
        } else if (data.ownerRecordId || ownerSnap?.exists) {
          assertOwnerLink(
            ownerSnap?.exists
              ? { ...ownerSnap.data(), id: ownerId }
              : undefined,
            u.uid,
            u.email!,
            previous?.ownerRecordId,
          );
          const legacy = await tx.get(
            db.collection(`${base}/horses`).where("ownerId", "==", u.uid).limit(1),
          );
          ensure(
            ownerId === u.uid || legacy.empty,
            "الحساب مرتبط بخيل قديمة؛ يلزم توحيد سجل المالك قبل الربط",
          );
        }
        if (ownerRef && data.role !== "viewer")
          tx.set(
            ownerRef,
            {
              ...(!ownerSnap?.exists
                ? {
                    displayName: safeName(data.displayName, "مالك"),
                    phoneNumber: recordPhone(data.phoneNumber),
                    email: u.email,
                    notes: "",
                    createdAt: Timestamp.now(),
                  }
                : {}),
              linkedUserId: u.uid,
              updatedAt: Timestamp.now(),
            },
            { merge: true },
          );
        const member = {
          uid: u.uid,
          email: u.email,
          displayName: safeName(data.displayName, "عضو"),
          phoneNumber: recordPhone(data.phoneNumber),
          role: data.role,
          disabled: false,
          membershipApproved: true,
          approvedBy: caller,
          ...(ownerId ? { ownerRecordId: ownerId } : {}),
          createdAt: new Date().toISOString(),
        };
        tx.set(ref, member);
        tx.set(db.doc(membershipPath(u.uid, stableId)), membershipIndex(stable.data()?.name, member));
      });
      await db.collection(`${base}/activities`).add({
        action: "member.create",
        performedBy: caller,
        ownerId: u.uid,
        createdAt: new Date().toISOString(),
      });
      return { ok: true };
    }
    ensure(
      typeof id === "string" && id !== caller,
      "لا يمكنك تغيير نوع عضويتك أو تعطيل حسابك أو حذفه من هذه الشاشة",
    );
    ensure(/^[^/]{1,128}$/.test(id), "العضو غير موجود");
    const ref = db.doc(memberPath(stableId, id)),
      indexRef = db.doc(membershipPath(id, stableId));
    // العضوية وفهرسها يتغيران في معاملة واحدة. كل قاعدة قراءة وكل عملية تفحص disabled في هذا الإسطبل.
    await db.runTransaction(async (tx) => {
      const admin = await tx.get(callerRef),
        target = await tx.get(ref);
      await assertManager(tx, admin, "هذا الإجراء لمالك الإسطبل ونائبه");
      ensure(target.exists && !target.data()?.deleted, "العضو غير موجود");
      ensure(
        target.data()?.primary !== true,
        "لا يمكن تغيير نوع عضوية مالك الإسطبل أو تعطيل حسابه أو إزالته",
      );
      ensure(admin.data()!.role === "employee" ? target.data()?.role !== "admin" && data?.role !== "admin"
        : canManageMembership(admin.data()!, target.data()?.role, data?.role), "إدارة النواب لمالك الإسطبل فقط");
      const member = target.data()!,
        stableName = (await tx.get(db.doc(base))).data()?.name,
        theirInvites = ["admin", "employee"].includes(member.role) ? await openInvitesOf(tx, stableId, id) : [];
      if (action === "delete") {
        const horses = await tx.get(
          db
            .collection(`${base}/horses`)
            .where("ownerId", "==", member.ownerRecordId || id),
        );
        ensure(
          member.role === "viewer" || !horses.docs.some((h) => h.data().status !== "archived"),
          "لا يمكن إزالة عضو مرتبط بخيل نشط",
        );
        const ownerRef = member.ownerRecordId
          ? db.doc(`${base}/owners/${member.ownerRecordId}`)
          : null;
        const owner = ownerRef ? await tx.get(ownerRef) : null;
        if (ownerRef && owner?.exists && owner.data()?.linkedUserId === id)
          tx.update(ownerRef, { linkedUserId: "", updatedAt: Timestamp.now() });
        tx.update(ref, {
          disabled: true,
          deleted: true,
          deletedAt: new Date().toISOString(),
        });
        tx.delete(indexRef);
        revokeAll(tx, theirInvites);
      } else if (action === "update") {
        ensure(
          (ROLES as readonly string[]).includes(data.role),
          "اختر نوع عضوية معروفًا",
        );
        // إسطبلي (الجولة ٣٣، B-03): تغيير نوع العضوية لا يُلزم بالجوال (العضو المنضم بدعوة بلا جوال)؛ الاسم وحده.
        ensure(!memberFieldsProblem("update", data), memberFieldsProblem("update", data));
        // إسطبلي (الجولة ٣٣ الإصلاح، Codex ٦): الغائب يُبقي الربط، و«بلا ربط» الصريح ("") يفكه (memberOwnerLink).
        // إسطبلي (العطل 52): مالك له خيل نشط لا يتغيّر نوع عضويته.
        if (data.role !== member.role && member.role === "owner") {
          const theirs = await tx.get(db.collection(`${base}/horses`).where("ownerId", "==", member.ownerRecordId || id));
          ensure(!memberTypeLocked(theirs.docs.map((h) => ({ ...h.data(), id: h.id }) as Row), { ...member, id }), MEMBER_TYPE_HAS_HORSES);
        }
        const { ownerId, clear: clearLink } = memberOwnerLink(member, data.role, data.ownerRecordId);
        ensure(
          !ownerId || OWNER_RECORD_ID.test(ownerId),
          "معرف المالك غير صحيح",
        );
        const ownerRef = ownerId ? db.doc(`${base}/owners/${ownerId}`) : null;
        const ownerSnap = ownerRef ? await tx.get(ownerRef) : null;
        // سجل المالك السابق المربوط بهذا الحساب يُفك عنه حين يُفك الربط (كما في الإزالة)، فلا يبقى سجل يشير إلى حساب لا يشير إليه.
        const previousRef = clearLink && member.ownerRecordId && OWNER_RECORD_ID.test(member.ownerRecordId) ? db.doc(`${base}/owners/${member.ownerRecordId}`) : null;
        const previous = previousRef ? await tx.get(previousRef) : null;
        if (ownerRef && data.role === "viewer") {
          ensure(ownerSnap?.exists, "سجل المالك غير موجود");
        } else if (ownerRef) {
          assertOwnerLink(
            ownerSnap?.exists
              ? { ...ownerSnap.data(), id: ownerId }
              : undefined,
            id,
            member.email,
            member.ownerRecordId,
          );
          const legacy = await tx.get(
            db.collection(`${base}/horses`).where("ownerId", "==", id).limit(1),
          );
          ensure(
            ownerId === id || legacy.empty,
            "الحساب مرتبط بخيل قديمة؛ يلزم توحيد سجل المالك قبل الربط",
          );
          tx.update(ownerRef, { linkedUserId: id, updatedAt: Timestamp.now() });
        }
        if (previousRef && previous?.exists && previous.data()?.linkedUserId === id)
          tx.update(previousRef, { linkedUserId: "", updatedAt: Timestamp.now() });
        tx.update(ref, {
          role: data.role,
          membershipApproved: true,
          approvedBy: caller,
          disabled: member.disabled === true,
          displayName: safeName(data.displayName, "عضو"),
          // إسطبلي (الجولة ٣٣، B-03): الجوال اختياري؛ إن لم يُرسل يبقى المحفوظ.
          phoneNumber: recordPhone(data.phoneNumber === undefined ? member.phoneNumber : data.phoneNumber, member.phoneNumber),
          ...(ownerId ? { ownerRecordId: ownerId } : clearLink ? {ownerRecordId:FieldValue.delete()} : {}),
        });
        // إسطبلي: مدير صار غير مدير تُلغى دعواته المفتوحة. إسطبلي (D-128): وموظف تغيّرت عضويته كذلك (إلا إن صار نائبًا).
        if (data.role !== "admin" && data.role !== member.role) revokeAll(tx, theirInvites);
        tx.set(indexRef, membershipIndex(stableName, { role: data.role, disabled: member.disabled === true }));
      } else {
        const disabled = action === "disable";
        if (disabled) revokeAll(tx, theirInvites);
        tx.update(ref, { disabled });
        tx.set(indexRef, membershipIndex(stableName, { role: member.role, disabled }));
      }
    });
    await db.collection(`${base}/activities`).add({
      action: "member." + action,
      performedBy: caller,
      ownerId: id,
      createdAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (e) {
    throw serverFailure(e, "تعذر تحديث العضو؛ أعد المحاولة", "manageMember", "failed-precondition");
  }
});
