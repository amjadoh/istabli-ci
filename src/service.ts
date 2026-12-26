import { t } from "./i18n";
import { language } from "./i18n";
import { initializeApp } from "firebase/app";
import {
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  reload,
  signOut,
  User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  onSnapshotsInSync,
  query,
  where,
  updateDoc,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { connectAuthEmulator } from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
import { assertSession,sessionExpiresAt } from "../functions/src/session-policy";
// تطبيق أندرويد المستقل: دخول Google الأصلي واستئناف التطبيق. في المتصفح هذه بدائل ويب لا تفعل شيئاً (scripts/web-shims.ts).
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { ledgerChanges } from "../functions/src/ledger-refresh";
import { androidPush, detachPush, optedIn, pushDeviceId } from "./native-push";
import { createPersistentAuth } from "./persistent-auth";
import { authFailureAction, type AuthPhase } from "./auth-recovery";
// الدخول بالبريد وكلمة المرور: لا يُفتح شيء ولا يُطلب من الخادم شيء قبل تأكيد البريد (منطق خالص في account-auth.ts).
import {
  cleanEmail, needsEmailVerification, tokenNeedsRefresh, remembersDeviceAccount, resendWaitSeconds,
  registerProblem, resetProblem, signInProblem, NOT_VERIFIED_YET_TEXT,
} from "./account-auth";
// الدخول بالبصمة (تطبيق أندرويد فقط). في المتصفح biometricPlatform تساوي false فلا يتغير شيء.
import {
  biometricFailureText, biometricSettingOn, expiredSessionRefusal, forgetDeviceAccount, readDeviceAccount, sameAccount,
  saveBiometricSetting, saveDeviceAccount, tokenMatchesAccount, type BiometricLoginFailure, type DeviceAccount,
} from "./session-renewal";
import { biometricPlatform, biometricStatus, confirmBiometric, silentGoogleIdToken } from "./session-renew-native";
import { BRAND } from "./brand";
import { createStartupDataGate, requiresStartupMaintenance, type StartupDataProgress } from "./startup-data";
import { businessDay } from "../functions/src/dates";
import { storageCollection, normalizeRecord } from "../functions/src/records";
import { VISITOR_SERVICES } from "../functions/src/visitor-services";
import { EMPLOYEE_MEMBER_ROLES, readsOf, readsStaffLedger, withOwnProfile } from "./member-scope";
import { memberSwitches, type SwitchDoc } from "../functions/src/switches";
import { TRANSFERRED_ACCOUNT } from "../functions/src/owner-transfer";
import { validStableId } from "../functions/src/access";
import { commandContent, RECEIPT_REASON, type SavedReceipt } from "../functions/src/command-receipt";
import { startIntent } from "./router";
import {
  Actor,
  State,
  Row,
  Command,
  collections,
  emptyState,
  visibleState,
  ensure,
  staff,
} from "../functions/src/domain";
export { staff, bill, money, nextMonth } from "../functions/src/domain";
/** قراءات يوقفها مفتاح (firestore.rules، memberSwitch). */
const SWITCHED_READS: string[] = ["activities", "users", "income", "expenses", "expensePayments", "financialReports", "financialPeriods"];
export type { Actor, State, Row, Command, Role } from "../functions/src/domain";
/** إسطبل من إسطبلات صاحب الحساب (من فهرس عضوياته الذي يكتبه الخادم). */
/** primary: منشئ الإسطبل (مالك الإسطبل)؛ إدارة بلا primary = «نائب مالك الإسطبل» (الجولة ٣٢، D-06، الصف 50). */
export type StableMembership = { id: string; name: string; role: string; primary?: boolean };
/** إسطبلي (الجولة ٣٣، ج-01): primary كما في الفهرس: true أو false، وبلا قيمة لفهرس قديم لم يُصلح بعد (لا يُحوَّل إلى false). */
export const membershipPrimary = (value: unknown): boolean | undefined => value === true ? true : value === false ? false : undefined;
/** إسطبلات الحساب، والإسطبل المفتوح الآن (إن وُجد)، وبريد الحساب ليعطيه العضو المدعو لمديره. */
export type StableSession = {
  membershipsReady?: boolean; disabledStableIds?: string[];
  /** إسطبلي (D-131): إسطبلات عضوية الحساب فيها موقوفة، ليُقال له ذلك بدل «أنشئ إسطبلك» وحدها. */
  disabledStables?: { id: string; name: string }[];
  list: StableMembership[]; current: string | null; email: string; uid?: string; name?: string;
  /** تطبيق أندرويد وهو خارج الحساب: الحساب المحفوظ على الجهاز للدخول بالبصمة، وهل خرج لانتهاء جلسة الأيام السبعة. */
  deviceLogin?: { account: DeviceAccount; expired: boolean };
  /** إسطبلي (العطل 30): «حساب|إسطبل» اكتملت بياناته ثم انقطع الاتصال، والخدمة تعيد التحقق وحدها: تبقى شاشته معروضة (session-hold.ts). */
  recovering?: string;
};
// إسطبلي على مشروع Firebase خاص به. حتى الجولة ٥ يعمل على المحاكي المحلي فقط (معرّف demo-)،
// والمتصفح يصل للمحاكي عبر نفس عنوان الصفحة (وسيط العرض يوزّع الطلبات)، فلا منافذ مكشوفة.
const projectId = import.meta.env.VITE_PROJECT_ID || "";
const configured = import.meta.env.MODE !== "native" && import.meta.env.MODE !== "live" && import.meta.env.VITE_EMULATOR === "1" && projectId.startsWith("demo-");
// المشروع الحقيقي (وضع البناء live): إعداداته من ملف .env.live المحلي (خارج المستودع). انظر docs/الحالة.md.
const live = !configured && !!projectId && !!import.meta.env.VITE_FIREBASE_API_KEY;
const region = import.meta.env.VITE_FUNCTIONS_REGION || "us-central1";
const app = configured
  ? initializeApp({ apiKey: "demo-key", authDomain: location.host, projectId, appId: "demo-app" })
  : live
    ? initializeApp({
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
        projectId, appId: import.meta.env.VITE_FIREBASE_APP_ID,
      })
    : null;
const persistentAuth = app ? createPersistentAuth(app) : null;
const auth = persistentAuth?.auth || null,
  // بلا تخزين دائم للبيانات في المتصفح، وعبر نفس عنوان الصفحة (http محلياً أو https عبر رابط العرض).
  db = !app ? null : live ? initializeFirestore(app, {})
    : initializeFirestore(app, { host: location.host, ssl: location.protocol === "https:", experimentalForceLongPolling: true }),
  functions = !app ? null : live ? getFunctions(app, region) : getFunctions(app, `${location.origin}/${projectId}/us-central1`);
if (auth && configured) connectAuthEmulator(auth, location.origin, { disableWarnings: true });
// رسائل تأكيد البريد وإعادة تعيين كلمة المرور تصل بالعربية.
if (auth) auth.languageCode = "ar";
let state: State = emptyState(),
  actor: Actor | null = null;
let authError: string | undefined;
let authPhase: AuthPhase = "restoring";
let retryAuthentication = () => {};
// آخر مرة أُرسل فيها رابط تأكيد البريد من هذا الجهاز (لمنع الإرسال المتكرر).
let verificationSentAt = 0;
// إسطبلي: هل تأكد أن بريد الحساب الداخل مؤكَّد (في السجل والرمز)؟ قبل ذلك لا يُنشر معرّف الحساب للشاشات،
// فلا تبدأ أي شاشة طلباً للخادم باسمه (شاشات ما قبل الدخول تعامله كجلسة ما زالت تُستعاد).
let accountVerified = false;
// إسطبلي (العطل 30): اكتملت بيانات هذا الحساب مرة، وانقطاع عابر يُستعاد منه (لا خروج ولا تبديل ولا سحب عضوية).
let readyOnce = "", recovering = "";
let startupProgress: StartupDataProgress = { stage: "session", completed: 0, total: 1 };
let emit: (s: State, a: Actor | null, error?: string, phase?: AuthPhase, progress?: StartupDataProgress, stables?: StableSession) => void = () => {};
let subscriptions: (() => void)[] = [];
// إسطبلي (عزل الإسطبلات): الإسطبل المفتوح الآن. كل اشتراك وكل طلب للخادم مربوط به،
// وعند تبديل الإسطبل أو الحساب تُمسح الحالة كلها أولاً فلا يظهر شيء من إسطبل داخل آخر.
let membershipsReady = false;
let disabledStableIds: string[] = [];
let disabledStables: { id: string; name: string }[] = [];
let memberships: StableMembership[] = [],
  currentStable: string | null = null,
  accountEmail = "",
  accountUid = "",
  accountName = "";
let chooseStable: (id: string | null) => void = () => {};
// الدخول بالبصمة: المحفوظ على الجهاز معرّف الحساب وبريده واسمه فقط (لا رموز ولا كلمات سر)، والإعداد لكل جهاز.
const deviceStore = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: (key: string) => localStorage.removeItem(key),
};
/** الحساب المحفوظ للدخول بالبصمة (في تطبيق أندرويد والإعداد مفعّل)، وإلا null. */
const deviceAccount = () => biometricPlatform && biometricSettingOn(deviceStore) ? readDeviceAccount(deviceStore) : null;
// خرج الحساب لأن جلسة الأيام السبعة انتهت (لا بطلب صاحبه): تُعرض له شاشة «جدّد دخولك ببصمتك».
let sessionEnded = false;
let expireNow = () => {};
const deviceLogin = () => {
  if (authPhase !== "signed-out") return undefined;
  const account = deviceAccount();
  return account ? { account, expired: sessionEnded } : undefined;
};
// المحفوظ في المتصفح معرّف الإسطبل المختار لكل حساب فقط (لا بيانات).
const stableKey = (uid: string) => "stables.current." + uid;
const rememberedStable = (uid: string) => {
  try { return localStorage.getItem(stableKey(uid)) || ""; } catch { return ""; }
};
const rememberStable = (uid: string, id: string | null) => {
  try { if (id) localStorage.setItem(stableKey(uid), id); else localStorage.removeItem(stableKey(uid)); } catch {}
};
const stablePath = (...segments: string[]) => ["stables", currentStable || "", ...segments] as [string, ...string[]];
// إسطبلي: لغير الإدارة والزائر استعلامان على الحجوزات: حجوزات خيله، وحجوزاته هو كزائر (قبل أن يصير مالكاً).
const OWN_BOOKINGS = "bookings", OWN_VISITS = "bookings.visits";
const publish = (error?: string) =>
  emit(
    // قبل الدخول لإسطبل لا تُعرض أي بيانات (صفحة الترحيب بهوية إسطبلي فقط).
    actor ? visibleState(state, actor) : emptyState(),
    actor,
    error,
    authPhase,
    startupProgress,
    { membershipsReady, disabledStableIds, ...(disabledStables.length ? { disabledStables } : {}), list: memberships, current: currentStable, email: accountEmail, uid: accountVerified ? accountUid : "", name: accountName, ...(biometricPlatform && deviceLogin() ? { deviceLogin: deviceLogin() } : {}), ...(recovering ? { recovering } : {}) },
  );
const stop = () => {
  subscriptions.forEach((fn) => fn());
  subscriptions = [];
};
export function connect(callback: typeof emit) {
  emit = callback;
  if (!auth || !db || !functions) {
    authPhase = "signed-out";
    publish(t("signInSetupIsIncompleteGoogleMust"));
    return () => {};
  }
  let disposed = false, generation = 0, expiresAt = 0, retryCount = 0;
  // صاحب الحساب طلب شاشة اختيار الإسطبل («تبديل الإسطبل»)، فلا يُفتح المحفوظ تلقائياً.
  let pickManually = false;
  // إسطبلي (D-130): رفض قراءة يحكمها مفتاح يعيد الدخول بالمفاتيح الجديدة، ولا يقفل الحساب. رفض ثانٍ بالمفاتيح نفسها قبل اكتمال البيانات رفض حقيقي.
  let switchDenied = "";
  let dataGate: ReturnType<typeof createStartupDataGate> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let sessionTimer: ReturnType<typeof setTimeout> | undefined;
  /** `again`: إعادة محاولة بعد انقطاع، للحساب والإسطبل نفسيهما. */
  const authenticate = async (current: User | null, again = false) => {
    const attempt = ++generation;
    if (!again) readyOnce = recovering = "";
    if (current?.uid !== accountUid) switchDenied = "";
    let failedAttempt = false;
    const superseded = () => disposed || attempt !== generation || auth?.currentUser?.uid !== current?.uid;
    const stale = () => failedAttempt || superseded();
    expiresAt = 0;
    clearTimeout(retryTimer); clearTimeout(sessionTimer);
    stop(); dataGate = undefined;
    actor = null;
    state = emptyState();
    membershipsReady = false; disabledStableIds = []; disabledStables = [];
    memberships = []; currentStable = null;
    accountVerified = false;
    accountEmail = current?.email || "";
    accountUid = current?.uid || ""; accountName = current?.displayName || "";
    startupProgress = { stage: "session", completed: 0, total: 1 };
    authPhase = current ? "restoring" : "signed-out";
    publish(authError);
    if (!current) { pickManually = false; verificationSentAt = 0; return; }
    const failAuthentication = async (error: unknown) => {
      if (stale()) return;
      failedAttempt = true;
      authError = errorText(error);
      stop(); dataGate = undefined;
      actor = null;
      state = emptyState();
      const action = authFailureAction(error);
      if (action === "retry") recovering = readyOnce; else readyOnce = recovering = "";
      if (action !== "sign-out") {
        authPhase = action === "block" ? "blocked" : "waiting";
        publish(authError);
        if (action === "retry") {
          const delay = Math.min(30000, 5000 * 2 ** Math.min(retryCount++, 3));
          retryTimer = setTimeout(async () => {
            if (superseded()) return;
            try { await current.getIdToken(true); }
            catch (refreshError) {
              if (superseded()) return;
              if (authFailureAction(refreshError) === "sign-out") { await logout(false); return; }
            }
            if (!superseded()) void authenticate(current, true);
          }, delay);
        }
        return;
      }
      authPhase = "signed-out";
      // جلسة منتهية: يبقى حساب الجهاز ليجددها صاحبه ببصمته. حساب معطّل أو مسحوب: يُنسى ويُسأل عن Google من جديد.
      if ((error as { code?: string })?.code === "auth/session-expired") sessionEnded = true;
      else forgetDeviceAccount(deviceStore);
      publish(authError);
      if (Capacitor.isNativePlatform() && !deviceAccount()) await FirebaseAuthentication.signOut().catch(() => {});
      if (!superseded()) await signOut(auth!).catch(() => {});
    };
    try {
      await persistentAuth!.ready;
      if (stale()) return;
      let token = await current.getIdTokenResult();
      if (stale()) return;
      try { assertSession(token.claims.auth_time); }
      catch (e) { throw Object.assign(e instanceof Error ? e : new Error(t("sessionExpired")), { code: "auth/session-expired" }); }
      expiresAt = sessionExpiresAt(token.claims.auth_time);
      // دخول صالح: يُحفظ الحساب على الجهاز للدخول بالبصمة لاحقاً (تطبيق أندرويد والإعداد مفعّل).
      // إسطبلي: لحسابات Google فقط. حساب البريد وكلمة المرور لا يُحفظ، ويُنسى الحساب المحفوظ قبله (الجهاز صار لحساب آخر)،
      // فبعد انتهاء مدته يرى شاشة الدخول العادية لا «جدّد دخولك ببصمتك».
      sessionEnded = false;
      if (biometricPlatform && biometricSettingOn(deviceStore)) {
        if (remembersDeviceAccount(token.signInProvider))
          saveDeviceAccount(deviceStore, { uid: current.uid, email: current.email, name: current.displayName });
        else forgetDeviceAccount(deviceStore);
      }
      sessionTimer = setTimeout(() => { if (!superseded()) expireSession(); }, Math.max(0, expiresAt - Date.now()));
      // إسطبلي: البريد غير المؤكَّد لا يفتح شيئاً. قبل الحكم نقرأ حالة الحساب من الخادم (قد يكون أكّده من جهاز آخر)،
      // وبعد التأكيد يُجدَّد الرمز ليحمل علامة التأكيد التي يشترطها الخادم والقواعد. جلسة الأيام السبعة تبقى كما هي.
      const verification = () => ({ recordVerified: current.emailVerified, tokenVerified: token.claims.email_verified });
      if (needsEmailVerification(verification())) {
        try {
          if (!current.emailVerified) await reload(current);
          if (stale()) return;
          if (tokenNeedsRefresh(verification())) token = await current.getIdTokenResult(true);
        } catch (error) {
          // حساب معطّل أو جلسة أُبطلت: خروج. انقطاع الاتصال: تبقى شاشة التأكيد وزرها يعيد المحاولة.
          if (authFailureAction(error) === "sign-out") throw error;
        }
        if (stale()) return;
        if (needsEmailVerification(verification())) {
          authPhase = "unverified"; retryCount = 0;
          publish(authError);
          return;
        }
      }
      accountVerified = true;
      startupProgress = { stage: "access", completed: 0, total: 1 };
      publish(authError);
      // إسطبلات الحساب من فهرس عضوياته على الخادم. نسخة مخزنة لا تكفي، والانتظار محدود.
      const membershipTimer = setTimeout(() => {
        if (!stale()) void failAuthentication(Object.assign(
          new Error(t("unableToLoadYourStablesCheckYour")),
          { code: "startup/profile-timeout" },
        ));
      }, 15000);
      subscriptions.push(() => clearTimeout(membershipTimer));
      let entered = false;
      subscriptions.push(onSnapshot(collection(db!, "users", current.uid, "memberships"), { includeMetadataChanges: true }, snap => {
        if (stale()) return;
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        clearTimeout(membershipTimer);
        membershipsReady = true;
        disabledStables = snap.docs.filter(d => validStableId(d.id) && d.data().disabled === true).map(d => ({ id: d.id, name: String(d.data().stableName || "") }));
        disabledStableIds = disabledStables.map(d => d.id);
        memberships = snap.docs
          .filter(d => validStableId(d.id) && d.data().disabled !== true)
          .map(d => ({ id: d.id, name: String(d.data().stableName || ""), role: String(d.data().role || ""), primary: membershipPrimary(d.data().primary) }))
          .sort((x, y) => x.name.localeCompare(y.name, "ar") || x.id.localeCompare(y.id));
        if (entered) {
          if (memberships.some(m => m.id === currentStable)) { publish(authError); return; }
          // سُحبت العضوية من الإسطبل المفتوح: تُمسح بياناته ويعود صاحب الحساب لإسطبلاته الباقية.
          rememberStable(current.uid, null);
          authError = t("yourAccountNoLongerHasAccessTo");
          void authenticate(current);
          return;
        }
        // إسطبلي: «إسطبلاتي وإنشاء إسطبل جديد» أو «عندي إسطبل» من الترحيب يفتحان شاشة الإسطبلات ولو كان للحساب إسطبل واحد
        // (كان الإسطبل الوحيد يُفتح تلقائياً فلا يصل صاحبه أبداً إلى «أنشئ إسطبلك»).
        const wantsGate = pickManually || startIntent.get() === "stable";
        const remembered = wantsGate ? "" : rememberedStable(current.uid);
        const choice = memberships.find(m => m.id === remembered) || (!wantsGate && memberships.length === 1 ? memberships[0] : undefined);
        if (!choice) {
          // لا إسطبل بعد (أنشئ إسطبلك) أو أكثر من إسطبل بلا اختيار محفوظ (اختر الإسطبل).
          readyOnce = recovering = "";
          authPhase = "choosing"; retryCount = 0;
          publish(authError);
          return;
        }
        entered = true; pickManually = false;
        // سُحبت عضوية الإسطبل المعروض أثناء الانقطاع وفُتح غيره: بيانات الأول تُمسح الآن، لا حين تكتمل بيانات الثاني.
        if (recovering && recovering !== current.uid + "|" + choice.id) readyOnce = recovering = "";
        currentStable = choice.id;
        rememberStable(current.uid, choice.id);
        authPhase = "restoring";
        publish(authError);
        void enter(choice.id).catch(failAuthentication);
      }, error => {
        if (stale()) return;
        membershipsReady = false;
        void failAuthentication(error);
      }));
    } catch (error) { await failAuthentication(error); }
    async function enter(stableId: string) {
      // A fresh server validation is required on launch; cache never grants access.
      await httpsCallable(functions!, "ensureProfile")({ stableId, language });
      if (stale()) return;
      // إسطبلي (D-130): المفاتيح قبل أول اشتراك: قراءة متوقفة ترفضها القواعد، فلا تُفتح. وثيقة الإسطبل محجوبة عن الزائر، ويكفيه العام.
      const saved = (path: string) => getDoc(doc(db!, path)).then((snap) => snap.data() as SwitchDoc | undefined, (error) => {
        if ((error as { code?: string })?.code === "permission-denied") return undefined;
        throw error;
      });
      const [general, stable] = await Promise.all([saved("platformPublic/switches"), saved(`stables/${stableId}/switches/main`)]);
      const switches = { general, stable };
      if (stale()) return;
      // A cached profile never approves access, but must not leave the opening
      // screen waiting forever when the listener cannot reach the server.
      const profileTimer = setTimeout(() => {
        if (!stale()) void failAuthentication(Object.assign(
          new Error(t("unableToVerifyYourStableMembershipCheck")),
          { code: "startup/profile-timeout" },
        ));
      }, 15000);
      subscriptions.push(() => clearTimeout(profileTimer));
      const pUnsub = onSnapshot(doc(db!, "stables", stableId, "users", current!.uid), { includeMetadataChanges: true }, snap => {
        if (stale()) return;
        const authoritative = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
        if (!authoritative) {
          if (actor) actor.dataReady = false;
          dataGate?.snapshot("profile", false);
          return;
        }
        clearTimeout(profileTimer);
        const profile = snap.data();
        if (!profile || profile.disabled || profile.deleted || profile.membershipApproved !== true) {
          void failAuthentication(Object.assign(new Error(t("accountDisabledOrUnavailable")), { code: "functions/permission-denied" }));
          return;
        }
        if (actor && (actor.role !== profile.role || actor.ownerRecordId !== (profile.role === "visitor" ? undefined : profile.ownerRecordId) || actor.primary !== (profile.primary === true))) {
          // Re-check a changed role without discarding the valid seven-day session.
          void authenticate(current);
          return;
        }
        if (actor) {
          actor.displayName = profile.displayName;
          actor.tourVersion = Number(profile.tourVersion || 0);
          if (!staff(actor)) state.users = [normalizeRecord("users", current!.uid, profile)];
          else if (actor.role === "employee") state.users = withOwnProfile(state.users, normalizeRecord("users", current!.uid, profile));
          dataGate?.snapshot("profile", true);
          return;
        }
        const a: Actor = {
          uid: current!.uid, displayName: profile.displayName, role: profile.role,
          disabled: profile.disabled, ownerRecordId: profile.role === "visitor" ? undefined : profile.ownerRecordId,
          photoURL: current!.photoURL || "", dataReady: false, tourVersion: Number(profile.tourVersion || 0),
          primary: profile.primary === true, switches: memberSwitches({ role: profile.role, primary: profile.primary }, switches.general, switches.stable),
        };
        actor = a;
        // تغيّر مفتاح والجهاز مفتوح: الأزرار تتبعه فورًا. وما يغيّر الاشتراكات نفسها يعيد الدخول كتغيّر نوع العضوية.
        const follow = (part: "general" | "stable", path: string) => subscriptions.push(onSnapshot(doc(db!, path), { includeMetadataChanges: true }, (snap) => {
          if (stale() || actor !== a || snap.metadata.fromCache) return;
          switches[part] = snap.data() as SwitchDoc | undefined;
          const next = memberSwitches({ role: a.role, primary: a.primary }, switches.general, switches.stable);
          if (JSON.stringify(next) === JSON.stringify(a.switches)) return;
          if (readsOf(a.role, next) !== readsOf(a.role, a.switches!)) { void authenticate(current); return; }
          a.switches = next;
          publish(authError);
        }, () => {}));
        follow("general", "platformPublic/switches");
        if (a.role !== "visitor") follow("stable", `stables/${stableId}/switches/main`);
        // من الإدارة من توقفت عنه «الرواتب وصافي الشهر والتقارير»: مصروفاته وسنداته من الخادم كالموظف.
        const staffLedger = readsStaffLedger(a);
        authPhase = "ready";
        authError = undefined;
        retryCount = 0;
        if (!staff(a)) state.users = [normalizeRecord("users", current!.uid, profile)];
        // إسطبلي (M2): الموظف يقرأ وثيقته مباشرة، ومن بقية العضويات مالكي الخيل والزوار فقط (member-scope.ts).
        else if (a.role === "employee") state.users = [normalizeRecord("users", current!.uid, profile)];
        // إسطبلي (المرحلة ٣): الزائر يتابع طلبات إيواء خيله أيضاً.
        // إسطبلي: الزائر لا يقرأ الإعدادات (فيها أرقام التواصل غير المنشورة)؛ اسم الإسطبل من بطاقة الإسطبل.
        const visitorCollections = ["services", "bookings", "bookingSlots", "visitorAccounts", "registrationRequests"];
        // إسطبلي: حساب الزائر الخاص بالعضو يُقرأ مهما كانت صفته (زائر صار مالكاً يبقى يرى رصيد زياراته).
        const watched = collections.filter(c => staffLedger ? !["expenses", "expensePayments", "income", "financialPeriods", "financialReports"].includes(c) : staff(a) || (a.role === "visitor" ? visitorCollections.includes(c) : ![
          "users", "owners", "mealTypes", "inventoryTransactions", "expenses",
          "expensePayments", "financialReports", "financialPeriods", "ownerPeriods",
        ].includes(c)));
        // وحجوزاته كزائر تُقرأ باستعلام ثانٍ بجانب حجوزات خيله، وتُدمج النتيجتان في قائمة حجوزاته.
        const ownVisits = !staff(a) && a.role !== "visitor";
        const bookingParts: Record<string, Row[]> = { [OWN_BOOKINGS]: [], [OWN_VISITS]: [] };
        const feeds = [...watched.map(c => ({ key: c as string, c })), ...(ownVisits ? [{ key: OWN_VISITS, c: "bookings" as const }] : [])];
        let maintenanceRequestId: string | undefined;
        dataGate = createStartupDataGate({
          collections: ["profile", ...(staffLedger ? ["ledger"] : []), ...feeds.map(feed => feed.key)],
          active: () => !stale() && actor === a,
          needsMaintenance: () => a.role === "admin" && !staffLedger && requiresStartupMaintenance(state, businessDay(new Date().toISOString())),
          maintain: () => {
            maintenanceRequestId ||= crypto.randomUUID();
            return httpsCallable(functions!, "operate")({ action: "finance.rollover", requestId: maintenanceRequestId, stableId });
          },
          progress: progress => {
            if (stale() || actor !== a) return;
            startupProgress = progress;
            a.dataReady = progress.stage === "ready";
            if (a.dataReady) {
              authError = undefined; retryCount = 0; maintenanceRequestId = undefined;
              switchDenied = "";
              readyOnce = current!.uid + "|" + stableId; recovering = "";
              clearTimeout(retryTimer);
            }
            publish(authError);
          },
          failed: error => {
            if (stale() || actor !== a) return;
            if (authFailureAction(error) !== "retry") { void failAuthentication(error); return; }
            // Catch-up failure is not an authentication failure. Keep the verified
            // identity while blocking balances and mutations until data is current.
            authError = errorText(error); a.dataReady = false;
            publish(authError);
            clearTimeout(retryTimer);
            // A clock mismatch or missing listener confirmation needs an explicit
            // retry; repeatedly writing the same financial request cannot fix it.
            if ((error as { code?: string }).code === "startup/snapshot-timeout") return;
            retryTimer = setTimeout(() => {
              if (!stale() && actor === a) dataGate?.retry();
            }, Math.min(30000, 5000 * 2 ** Math.min(retryCount++, 3)));
          },
        });
        const gate = dataGate;
        subscriptions.push(() => gate.dispose());
        gate.snapshot("profile", true);
        if (staffLedger) {
          let revision = 0;
          let loaded: Parameters<typeof ledgerChanges>[0];
          subscriptions.push(onSnapshot(doc(db!, "stables", stableId, "operationUpdates", "ledger"), { includeMetadataChanges: true }, async snap => {
            const request = ++revision;
            if (stale() || actor !== a) return;
            a.dataReady = false;
            gate.snapshot("ledger", false);
            if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            const marker = snap.data() || {};
            const part = ledgerChanges(loaded,marker);
            if (!part) { gate.snapshot("ledger",true); gate.synchronize(); return; }
            try {
              const result = await httpsCallable<unknown, Partial<Pick<State, "expenses" | "expensePayments" | "income" | "closedMonths" | "openMonths" | "unpaidMonths">>>(functions!, "ensureProfile")({ stableId, view: "employeeLedger", part });
              if (stale() || actor !== a || request !== revision) return;
              loaded = marker;
              if (part !== "income") staffMonthsEpoch++;
              Object.assign(state, result.data, part === "income" ? {} : { staffMonths: [] });
              gate.snapshot("ledger", true);
              gate.synchronize();
            } catch (err) { if (!stale() && actor === a && request === revision) void failAuthentication(err); }
          }, err => { if (!stale() && actor === a) void failAuthentication(err); }));
        }
        for (const { key, c } of feeds) {
          // إسطبلي (س5): خدمات الزائر من نسخته (بلا سعر مالك الخيل ولا تاريخ الأسعار)؛ وثيقة الخدمة نفسها محجوبة عنه.
          const ref = collection(db!, "stables", stableId, c === "services" && a.role === "visitor" ? VISITOR_SERVICES : storageCollection(c));
          const today = businessDay(new Date().toISOString());
          // «سجل العمليات» متوقف: يبقى منه كشف الخيل المنقول وحده، وهو من «كشفه وما عليه» (P-033).
          const logOnly = c === "activities" && a.role !== "visitor" && !a.switches!.activityLog ? [where("action", "==", TRANSFERRED_ACCOUNT)] : [];
          const q = c === "users" && a.role === "employee" && a.switches!.membersManage ? ref
            : c === "users" && a.role === "employee" ? query(ref, where("role", "in", [...EMPLOYEE_MEMBER_ROLES]))
            : staff(a) ? (logOnly.length ? query(ref, ...logOnly) : ref)
            : ["horses", "registrationRequests", "income", "activities"].includes(c)
              ? query(ref, where("ownerId", "==", a.ownerRecordId || a.uid), ...logOnly)
            : c === "bookings" ? (a.role === "visitor" || key === OWN_VISITS
              ? query(ref, where("who", "==", "visitor"), where("visitorId", "==", a.uid))
              : query(ref, where("who", "==", "owner"), where("ownerId", "==", a.ownerRecordId || a.uid)))
            : c === "visitorAccounts" ? query(ref, where("visitorId", "==", a.uid))
            : c === "bookingSlots" ? query(ref, where("date", ">=", today))
            : ref;
          subscriptions.push(onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
            if (stale() || actor !== a) return;
            // Never publish a partly delivered transaction through another listener.
            a.dataReady = false;
            const rows = snapshot.docs.map(d => normalizeRecord(c, d.id, d.data()));
            if (c === "bookings" && ownVisits) {
              bookingParts[key] = rows;
              // الحجز الواحد لا يظهر مرتين ولو وصل من الاستعلامين.
              state.bookings = [...new Map([...bookingParts[OWN_BOOKINGS], ...bookingParts[OWN_VISITS]].map(row => [row.id, row])).values()];
            } else if (c === "users" && a.role === "employee") state.users = withOwnProfile(rows, state.users.find(u => u.id === a.uid));
            else state[c] = rows;
            gate.snapshot(key, !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites);
          }, error => {
            if (stale() || actor !== a) return;
            // القواعد قد تقطع القراءة قبل أن يصل تغيّر المفتاح نفسه.
            const now = JSON.stringify(a.switches);
            if ((error as { code?: string }).code === "permission-denied" && SWITCHED_READS.includes(c) && switchDenied !== now) { switchDenied = now; void authenticate(current); return; }
            void failAuthentication(error);
          }));
        }
        subscriptions.push(onSnapshotsInSync(db!, () => {
          if (!stale() && actor === a) gate.synchronize();
        }));
        startupProgress = { stage: "data", completed: 1, total: feeds.length + 1 };
        publish();
      }, error => { if (!stale()) void failAuthentication(error); });
      subscriptions.push(pUnsub);
    }
  };
  function expireSession() {
    generation++; expiresAt = 0; clearTimeout(retryTimer); clearTimeout(sessionTimer);
    sessionEnded = true; readyOnce = recovering = "";
    authError = t("yourSevenDaySessionExpiredSignIn");
    actor = null; authPhase = "signed-out"; stop(); publish(authError); void logout(false, true);
  }
  expireNow = () => { if (!disposed && auth?.currentUser) expireSession(); };
  function checkSession() { if (!disposed && expiresAt && Date.now() >= expiresAt) expireSession(); }
  // شاشة تأكيد البريد: عند العودة للتطبيق (بعد فتح الرابط في المتصفح) يُفحص التأكيد بهدوء، وإن تم يكمل الدخول.
  const recheckVerification = async () => {
    const user = auth.currentUser;
    if (!user || authPhase !== "unverified") return;
    try { await reload(user); } catch { return; }
    if (!disposed && user.emailVerified && auth.currentUser === user && authPhase === "unverified") void authenticate(user);
  };
  const resume = () => {
    checkSession();
    if (authPhase === "unverified") void recheckVerification();
    else if (authPhase === "waiting") retryAuthentication();
    else if (actor && authPhase === "ready") dataGate?.resume();
  };
  const visibility = () => { if (document.visibilityState === "visible") resume(); else dataGate?.pause(); };
  document.addEventListener("visibilitychange", visibility);
  let removeResume: undefined | (() => void);
  if (Capacitor.isNativePlatform()) void NativeApp.addListener("appStateChange", ({ isActive }) => {
    if (isActive) resume(); else dataGate?.pause();
  }).then(h => { if (disposed) void h.remove(); else removeResume = () => void h.remove(); });
  const unsub = onAuthStateChanged(auth, (user) => authenticate(user));
  retryAuthentication = () => {
    if (disposed || !auth?.currentUser) return;
    checkSession();
    if (actor && authPhase === "ready" && dataGate) dataGate.retry();
    else if (authPhase !== "signed-out") void authenticate(auth.currentUser, true);
  };
  // فتح إسطبل آخر (أو شاشة الاختيار عند null): يبدأ من جديد، فتُمسح بيانات الإسطبل السابق قبل أي تحميل.
  chooseStable = (id) => {
    if (disposed || !auth?.currentUser) return;
    checkSession();
    if (!auth.currentUser) return;
    if (id) { rememberStable(auth.currentUser.uid, id); pickManually = false; }
    else pickManually = true;
    authError = undefined;
    void authenticate(auth.currentUser);
  };
  const online = () => {
    if (authPhase === "waiting" || actor && !actor.dataReady) retryAuthentication();
  };
  window.addEventListener("online", online);
  return () => {
    disposed = true; clearTimeout(retryTimer); clearTimeout(sessionTimer);
    document.removeEventListener("visibilitychange", visibility); removeResume?.();
    window.removeEventListener("online", online); retryAuthentication = () => {}; chooseStable = () => {}; expireNow = () => {};
    stop(); dataGate = undefined; unsub();
  };
}

import { errorText, OFFLINE_TEXT } from "./error-text";
export { errorText, OFFLINE_TEXT } from "./error-text";
/**
 * إسطبلي: دخول Google الأصلي. الطريقة الحديثة (Credential Manager) تتعطل في بعض الأجهزة والأوقات بلا رسالة
 * (جُرّب على جهاز حقيقي: خدمات Google تنتهي مهلتها ولا تظهر نافذة الحساب)؛ عندها نجرّب نافذة Google القديمة.
 * إلغاء المستخدم نفسه لا يُعاد بعده شيء.
 */
async function nativeGoogleSignIn() {
  try { return await FirebaseAuthentication.signInWithGoogle(); }
  catch (error) {
    const text = String((error as { message?: string; code?: string })?.message || "") + " " + String((error as { code?: string })?.code || "");
    if (/cancel/i.test(text) && !/timed? ?out|interrupted|unknown|no credential/i.test(text)) throw error;
    return await FirebaseAuthentication.signInWithGoogle({ useCredentialManager: false });
  }
}
/** الدخول بالبريد وكلمة المرور. حساب لم يؤكَّد بريده يدخل ويقف عند شاشة «أكّد بريدك الإلكتروني». */
export async function loginWithPassword(email: string, password: string) {
  authError = undefined;
  ensure(auth, t("signInIsNotConfiguredYet"));
  ensure(!signInProblem(email, password), signInProblem(email, password));
  await persistentAuth!.ready;
  await signInWithEmailAndPassword(auth, cleanEmail(email), password);
}
/**
 * إنشاء حساب بالبريد وكلمة المرور: يُحفظ الاسم ويُرسل رابط التأكيد، ثم يقف الحساب عند شاشة التأكيد حتى يؤكَّد بريده.
 * تعذُّر إرسال الرابط لا يلغي الحساب: زر «إعادة إرسال رابط التأكيد» في الشاشة التالية.
 */
export async function registerWithPassword(name: string, email: string, password: string) {
  authError = undefined;
  ensure(auth, t("signInIsNotConfiguredYet"));
  ensure(!registerProblem(name, email, password), registerProblem(name, email, password));
  await persistentAuth!.ready;
  const { user } = await createUserWithEmailAndPassword(auth, cleanEmail(email), password);
  verificationSentAt = 0;
  try { await updateProfile(user, { displayName: name.trim() }); } catch {}
  if (auth.currentUser === user) { accountName = user.displayName || name.trim(); publish(authError); }
  try { await sendEmailVerification(user); verificationSentAt = Date.now(); } catch {}
}
/** «نسيت كلمة المرور؟»: يُرسل رابط التعيين إن كان للبريد حساب، والرد واحد في الحالتين (لا يُكشف هل البريد مسجَّل). */
export async function requestPasswordReset(email: string) {
  ensure(auth, t("signInIsNotConfiguredYet"));
  ensure(!resetProblem(email), resetProblem(email));
  try { await sendPasswordResetEmail(auth, cleanEmail(email)); }
  catch (error) { if ((error as { code?: string })?.code !== "auth/user-not-found") throw error; }
}
/** «تحققت من بريدي»: تُقرأ حالة الحساب من الخادم ويُجدَّد رمز الدخول ليحمل علامة التأكيد، ثم يكمل الدخول كالعادة. */
export async function confirmEmailVerified() {
  const user = auth?.currentUser;
  ensure(user, t("signInFirst2"));
  await reload(user);
  if (!user.emailVerified) throw Object.assign(new Error(NOT_VERIFIED_YET_TEXT), { code: "account/email-not-verified" });
  await user.getIdToken(true);
  authError = undefined;
  retryAuthentication();
}
/** «إعادة إرسال رابط التأكيد»، بمهلة بين كل إرسال وآخر. */
export async function resendVerification() {
  const user = auth?.currentUser;
  ensure(user, t("signInFirst2"));
  const wait = resendWaitSeconds(verificationSentAt, Date.now());
  ensure(!wait, t("serviceText2", {value1: wait}));
  await sendEmailVerification(user);
  verificationSentAt = Date.now();
}
/** كم ثانية بقيت قبل السماح بإرسال رابط تأكيد جديد (لعدّاد الزر). */
export const verificationWaitSeconds = () => resendWaitSeconds(verificationSentAt, Date.now());
export async function login() {
  authError = undefined;
  ensure(auth, t("googleSignInIsUnavailableContactThe"));
  await persistentAuth!.ready;
  if (Capacitor.isNativePlatform()) {
    // تطبيق أندرويد: نافذة حسابات Google الأصلية تعيد رمز الهوية، ثم يدخل به Firebase داخل التطبيق.
    const result = await nativeGoogleSignIn().catch((error: unknown) => {
      const message = (error as { message?: string })?.message || "";
      if (/[\u0600-\u06ff]/.test(message) || (error as { code?: string })?.code === "auth/network-request-failed") throw error;
      throw new Error(t("unableToSignInWithGoogleTry"));
    });
    ensure(result.credential?.idToken, t("signInIncomplete"));
    await signInWithCredential(auth, GoogleAuthProvider.credential(result.credential.idToken));
  } else {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  }
}
/** وضع التجربة على المحاكي فقط: الدخول بحساب Google مصطنع دون نافذة Google. */
export async function loginDemo(account: { sub: string; email: string; name: string }) {
  ensure(auth && configured, t("demoSignInIsAvailableOnlyOn"));
  await persistentAuth!.ready;
  await signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: account.sub, email: account.email, email_verified: true, name: account.name })));
}
export const demoMode = configured;
export function retryLoginSession(){retryAuthentication();}
export async function logout(clearError=true, retainPush=false) {
  // إسطبلي (العطل 62): الخروج يفصل الجهاز ويشيل ما في درج الجوال من إشعارات الحساب.
  if (!retainPush && androidPush && auth?.currentUser)
    await detachPush(optedIn(auth.currentUser.uid) ? auth.currentUser.uid : "", async () => { if (functions) await httpsCallable(functions,"updatePushDevice",{timeout:8000})({action:"remove",scope:"account",deviceId:pushDeviceId()}); });
  if(clearError){authError = undefined;sessionEnded = false;}
  // تطبيق أندرويد: يُنسى حساب Google المختار أيضاً، فيُسأل عنه عند الدخول التالي. تعذره لا يمنع الخروج.
  // الاستثناء: الدخول بالبصمة مفعّل وللجهاز حساب محفوظ. مسح حالة حساب Google يعطّل الاختيار التلقائي في الدخول
  // التالي، فيبقى كما هو؛ والخروج من التطبيق نفسه (Firebase) يتم كاملاً، ولا يُفتح الحساب بعده إلا ببصمة ودخول Google جديد.
  if (Capacitor.isNativePlatform() && !deviceAccount()) await FirebaseAuthentication.signOut().catch(() => {});
  if (auth) await signOut(auth);
}
const biometricFailure = (reason: BiometricLoginFailure) =>
  Object.assign(new Error(biometricFailureText(reason)), { code: `biometric-login/${reason}` });
const failureCode = (error: unknown) => String((error as { code?: unknown })?.code || "");
/**
 * الدخول بالبصمة (تطبيق أندرويد): تأكيد بالبصمة ← رمز هوية Google جديد للحساب المحفوظ نفسه (بالاختيار التلقائي إن أمكن،
 * وإلا نافذة حسابات Google العادية) ← دخول Firebase به، فيصدر رمز بوقت دخول جديد يقبله الخادم سبعة أيام أخرى.
 * حساب مختلف لا يدخل. أي تعذّر يرمي خطأ بنص عربي ويبقى الدخول العادي متاحاً.
 */
export async function biometricLogin() {
  authError = undefined;
  ensure(auth, t("googleSignInIsUnavailableContactThe"));
  const expected = deviceAccount();
  if (!expected) throw biometricFailure("biometric-unavailable");
  await persistentAuth!.ready;
  try { await confirmBiometric(t("serviceText1", {value1: BRAND.name}), expected.email); }
  catch (error) {
    throw biometricFailure(failureCode(error) === "cancelled" ? "cancelled" : failureCode(error) === "unavailable" ? "biometric-unavailable" : "failed");
  }
  let idToken = "";
  try { idToken = await silentGoogleIdToken(); }
  catch (error) {
    if (failureCode(error) === "cancelled") throw biometricFailure("cancelled");
    // لم يجد النظام حساباً يختاره تلقائياً: نافذة حسابات Google العادية، والتحقق من الحساب نفسه يبقى.
    try { idToken = (await nativeGoogleSignIn()).credential?.idToken || ""; }
    catch (fallbackError) { throw biometricFailure(/cancel/i.test(String((fallbackError as Error)?.message || "")) ? "cancelled" : "failed"); }
  }
  if (!idToken) throw biometricFailure("failed");
  if (!tokenMatchesAccount(expected, idToken)) throw biometricFailure("different-account");
  let user: User;
  try { user = (await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))).user; }
  catch (error) { throw biometricFailure(errorText(error) === OFFLINE_TEXT ? "offline" : "failed"); }
  if (!sameAccount(expected, user)) {
    await forgetDeviceLogin();
    await signOut(auth).catch(() => {});
    throw biometricFailure("different-account");
  }
}
/** «تسجيل الدخول بحساب آخر» أو إيقاف الإعداد: يُنسى حساب الجهاز وحساب Google المختار، فيُسأل عنه في الدخول التالي. */
export async function forgetDeviceLogin() {
  forgetDeviceAccount(deviceStore);
  sessionEnded = false;
  if (Capacitor.isNativePlatform()) await FirebaseAuthentication.signOut().catch(() => {});
  publish(authError);
}
/** الحساب المحفوظ على الجهاز للدخول بالبصمة (تطبيق أندرويد والإعداد مفعّل)، وإلا null. */
export const deviceLoginAccount = () => deviceAccount();
export const biometricLoginEnabled = () => biometricPlatform && biometricSettingOn(deviceStore);
/** إعداد «الدخول بالبصمة» لهذا الجهاز. إيقافه ينسى الحساب المحفوظ؛ تفعيله يحفظ الحساب الداخل الآن. */
export async function setBiometricLogin(on: boolean) {
  if (!biometricPlatform) return;
  saveBiometricSetting(deviceStore, on);
  if (!on) { await forgetDeviceLogin(); return; }
  const current = auth?.currentUser;
  if (current) saveDeviceAccount(deviceStore, { uid: current.uid, email: current.email, name: current.displayName });
}
/** نسخة التجربة (debug) فقط: إنهاء الجلسة الآن كما لو مرّت الأيام السبعة، لتجربة التجديد بالبصمة دون انتظار. */
export async function simulateSessionExpiry() {
  if ((await biometricStatus()).debuggable) expireNow();
}
/** Remember on the member's own profile that they finished or skipped the app tour. */
export async function saveTourVersion(uid: string, version: number) {
  if (!db || !currentStable) return;
  await updateDoc(doc(db, ...stablePath("users", uid)), { tourVersion: version });
}
/** خدمات الإشعارات والبلاغات داخل الإسطبل المفتوح: path يبني المسار تحت stables/{stableId}. */
export function getNotificationServices() {
  const stableId = currentStable;
  return db && functions && stableId
    ? { db, functions, stableId, path: (...segments: string[]) => ["stables", stableId, ...segments] as [string, ...string[]] }
    : null;
}
export async function feedbackCommand(data: Record<string, any>) {
  ensure(actor?.role === "admin" && authPhase === "ready" && actor.dataReady, t("signInAsTheStableOwnerTo"));
  ensure(functions && currentStable, t("connectionUnavailable"));
  return (await httpsCallable(functions, "appFeedback", { timeout: 120000 })({ ...data, stableId: currentStable })).data as any;
}
/** فتح إسطبل من إسطبلات الحساب، أو شاشة اختيار الإسطبل عند null. */
export function selectStable(id: string | null) {
  ensure(id === null || memberships.some(m => m.id === id), t("thisStableIsUnavailableToYourAccount"));
  chooseStable(id);
}
/**
 * إسطبلي (المرحلة ٣): ما تحتاجه طبقات ما قبل الدخول (src/layer-service.ts) من هذه الخدمة:
 * الاتصال بقاعدة البيانات والوظائف، الحساب الحالي، الإسطبل المفتوح، وفتح إسطبل بعد الانضمام إليه.
 */
export function layerHandles() {
  // إسطبلي: حساب لم يؤكَّد بريده لا يصل منه طلب إلى وظائف الخادم من أي شاشة (الخادم يرفضه أصلاً).
  const unverified = authPhase === "unverified" || (!!auth?.currentUser && !accountVerified);
  return { db, functions: authPhase === "unverified" ? null : functions, uid: unverified ? "" : auth?.currentUser?.uid || "", stableId: currentStable, enter: (stableId: string) => chooseStable(stableId) };
}
const pendingStables = new Map<string, string>();
/** إنشاء إسطبل جديد باسم صاحب الحساب ثم فتحه. إعادة المحاولة بعد انقطاع لا تنشئ إسطبلاً ثانياً. */
export async function createStable(name: string, details: { city?: string; district?: string; logo?: string; description?: string; mapUrl?: string } = {}) {
  ensure(auth?.currentUser && functions, t("signInFirst"));
  ensure(authPhase !== "unverified", t("verifyYourEmailFirst"));
  const clean = name.trim();
  ensure(clean, t("enterTheStableName2"));
  const key = JSON.stringify([auth.currentUser.uid, clean]);
  const requestId = pendingStables.get(key) || crypto.randomUUID();
  pendingStables.set(key, requestId);
  try {
    const result = (await httpsCallable(functions, "createStable", { timeout: 60000 })({
      requestId, name: clean, city: (details.city || "").trim(), district: (details.district || "").trim(), ...(details.logo ? { logo: details.logo } : {}),
      ...(details.description?.trim() ? { description: details.description.trim() } : {}), ...(details.mapUrl?.trim() ? { mapUrl: details.mapUrl.trim() } : {}),
    })).data as { stableId: string };
    pendingStables.delete(key);
    chooseStable(result.stableId);
    return result.stableId;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && !["functions/unavailable", "functions/deadline-exceeded", "functions/internal", "functions/unknown"].includes(code))
      pendingStables.delete(key);
    throw error;
  }
}
/** أمر أُرسل ولم يُعرف أحُفظ أم لا: إعادة المحاولة ترسله بمعرّفه نفسه، ولو أُغلق نموذجه وفُتح. المفتاح محتواه بلا ما يحرسه (GUARD_FIELDS)، فلا يجعله تغيّر رقم الملكية أو الشهر أمرًا جديدًا. */
const pendingCommands = new Map<string, { requestId: string; countedMonth?: unknown }>();
/** يزيد كلما مُسحت أشهر الموظف: رد طُلب قبل المسح يحمل مبلغ ما قبل التعديل، فلا يُحفظ. */
let staffMonthsEpoch = 0;
/** إسطبلي (T-132 ب): لقطة شهر محفوظ للموظف، تُطلب حين يُعرض وتبقى في الذاكرة فقط. شهر بلا لقطة يُحفظ بمعرّفه كي لا يُطلب ثانية. */
export async function loadStaffMonth(month: string): Promise<void> {
  const stableId = currentStable, asked = actor, epoch = staffMonthsEpoch;
  if (!functions || !stableId || !asked || !readsStaffLedger(asked)) return;
  const { data } = await httpsCallable<unknown, { month: string; saved: Row | null }>(functions, "ensureProfile")({ stableId, view: "employeeMonth", month });
  if (currentStable !== stableId || actor?.uid !== asked.uid || !readsStaffLedger(actor)) return;
  if (epoch !== staffMonthsEpoch) return loadStaffMonth(month);
  // شهر انقضى ولم يُقفل بعد: يُعرض بالحساب الحالي ويُعاد طلبه (recheckStaffMonths)، فلا يبقى على أرقام ما قبل إقفاله.
  state.staffMonths = [...(state.staffMonths || []).filter((p) => p.id !== month), data.saved || { id: month, unsettled: true }];
  publish(authError);
}
/** عند فتح شهر أو صفحة: الأشهر التي لم تكن محفوظة حين طُلبت. الأرقام المعروضة تبقى حتى يصل الرد، وتعذّره لا يغيّر شيئًا. */
export function recheckStaffMonths() {
  for (const p of state.staffMonths || []) if (p.unsettled) void loadStaffMonth(String(p.id)).catch(() => {});
}
/** المعرّف الذي أُرسل به كل نموذج أول مرة: معرّفه، أو معرّف محاولة معلّقة بالمحتوى نفسه من نموذج أُغلق. يبقى عليه مهما تغيّر ما كُتب فيه، فلا يكتب نموذج واحد سجلين. */
const formRequests = new Map<string, string>();
/** `returned`: موافقة على عرض تغيّرت خدمته، فعاد إلى الإسطبل ولم يُسجَّل شيء (D-142). `saved`: كان الأمر محفوظًا من قبل ولم يُكتب ثانية (T-157). `requestId`: المعرّف الذي أُرسل به، وهو معرّف السجل الجديد. */
export type CommandResult = { returned?: boolean; saved?: SavedReceipt; requestId?: string };
export async function execute(
  c: Omit<Command, "requestId"> & { requestId?: string },
): Promise<CommandResult> {
  ensure(actor, t("signInFirst"));
  ensure(authPhase === "ready" && actor.dataReady, t("waitUntilYourAccountDetailsFinishUpdating"));
  const stableId = currentStable;
  ensure(stableId, t("chooseAStableFirst"));
  // إسطبلي (T-157): النموذج يعلن معرّفه ويبقى طوال فتحه، والخادم يقارن المحتوى ببصمته. وأمر بلا رد أُغلق نموذجه وكُتب من جديد: بمعرّفه الأول. ورقم الملكية كما
  // يعرضه النموذج الآن: إن لم يكن الأول محفوظًا يُحفظ على من رآه المستخدم وأكّده، لا على من كان قبله.
  // وشهر الاحتساب (D-148، أحكام المراجعة، 5) يكتبه النموذج من ساعته فيتغيّر وحده بعد منتصف ليل آخر الشهر: يُعاد بشهره الأول. إن لم يكن محفوظًا يرفضه الخادم، والمحاولة التالية بالشهر المعروض.
  // نسخة السجل الذي يغيّره الأمر تبقى في المفتاح: قرار على نسخة أخرى أمر آخر.
  const retryKey = JSON.stringify([actor.uid, stableId, commandContent(c), c.data?.version, c.data?.expected]);
  const pending = pendingCommands.get(retryKey), requestId = (c.requestId && formRequests.get(c.requestId)) || pending?.requestId || c.requestId || crypto.randomUUID(), waiting = pending?.requestId === requestId ? pending : undefined, { countedMonth, ...data } = c.data || {}, month = waiting ? waiting.countedMonth : countedMonth;
  const command = { ...c, ...(c.data ? { data: { ...data, ...(month === undefined ? {} : { countedMonth: month }) } } : {}), stableId, requestId };
  ensure(functions, t("connectionUnavailable"));
  if (c.requestId) formRequests.set(c.requestId, requestId);
  pendingCommands.set(retryKey, { requestId, countedMonth: month });
  /** عُرف مصير هذا المعرّف: كل محتوى أُرسل به لم يعد معلقًا. */
  const settled = () => { for (const [key, sent] of pendingCommands) if (sent.requestId === requestId) pendingCommands.delete(key); };
  try {
    const { data: reply } = await httpsCallable<unknown, CommandResult | null>(functions, "operate")(command);
    settled();
    return { ...reply, requestId };
  } catch (error) {
    // الخادم رفض الطلب لأن الجلسة انتهت (ساعة الجهاز متأخرة مثلاً): نفس مسار انتهاء الجلسة في التطبيق.
    if (expiredSessionRefusal(error)) expireNow();
    if ((error as { details?: { reason?: unknown } } | null)?.details?.reason === RECEIPT_REASON) settled(); // حُفظ أوله، وعُرض له.
    // Keep the receipt ID after an ambiguous network failure so a retry is safe.
    const code = (error as { code?: string }).code;
    if (
      code &&
      ![
        "functions/unavailable",
        "functions/deadline-exceeded",
        "functions/internal",
        "functions/unknown",
      ].includes(code)
    )
      pendingCommands.delete(retryKey);
    throw error;
  }
}
export async function member(
  action: string,
  id?: string,
  data: Record<string, any> = {},
) {
  ensure(actor, t("signInFirst")); // إسطبلي (D-130): المنع في الخادم (manageMember) حسب المفاتيح.
  ensure(authPhase === "ready" && actor.dataReady, t("waitUntilYourAccountDetailsFinishUpdating"));
  ensure(functions && currentStable, t("connectionUnavailable"));
  await httpsCallable(functions, "manageMember")({ action, id, data, stableId: currentStable });
}
