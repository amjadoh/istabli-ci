import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as domain from "../functions/src/domain";
import * as ledgerRefresh from "../functions/src/ledger-refresh";
import * as records from "../functions/src/records";
import * as visitorServices from "../functions/src/visitor-services";
import * as session from "../functions/src/session-policy";
import * as dates from "../functions/src/dates";
import * as access from "../functions/src/access";
import * as recovery from "../src/auth-recovery";
import * as preparation from "../src/startup-data";
import * as releaseNotes from '../src/release-notes';
import * as errorTextModule from "../src/error-text";
import * as sessionRenewal from "../src/session-renewal";
import * as i18n from "../src/i18n";
import * as accountAuth from "../src/account-auth";
import * as memberScope from "../src/member-scope";
import * as switchTable from "../functions/src/switches";
import * as ownerTransfer from "../functions/src/owner-transfer";
import * as commandReceipt from "../functions/src/command-receipt";
let welcomeIntent = "";

// Execute the actual service orchestration with isolated Firebase boundaries.
// Domain, normalization, session policy and readiness gate remain the real modules.
// No Firebase SDK/network, durable user storage, or production data is touched.
const source = readFileSync(new URL("../src/service.ts", import.meta.url), "utf8")
  .replaceAll("import.meta.env", '({ VITE_EMULATOR: "1", VITE_PROJECT_ID: "demo-isolated" })');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const admin = { uid: "test-admin", role: "admin" as const, displayName: "مدير الاختبار" };
// إسطبلي: كل اشتراك وكل طلب مربوط بإسطبل. STABLE إسطبل الاختبار الافتراضي، و OTHER إسطبل ثانٍ لاختبارات التبديل.
const STABLE = "stable-aaaa", OTHER = "stable-bbbb";
type Membership = { id: string; stableName: string; role: string; disabled?: boolean };
const oneStable: Membership[] = [{ id: STABLE, stableName: "إسطبل الاختبار", role: "admin", disabled: false }];
const twoStables: Membership[] = [...oneStable, { id: OTHER, stableName: "إسطبل آخر", role: "owner", disabled: false }];
const profile = { ...admin, membershipApproved: true, disabled: false };
function fixture() {
  return domain.applyCommand(domain.emptyState(), admin,
    { action: "finance.rollover", requestId: "isolated_fixture" }, new Date().toISOString());
}
function deferred() {
  let resolve!: () => void, reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
type Subscription = { path: string; filters?: string[]; next: (snapshot: any) => void; error?: (error: any) => void; active: boolean };
/** تطبيق أندرويد المصطنع للدخول بالبصمة: نافذة البصمة، رمز Google التلقائي، ونافذة Google العادية. */
type NativeDevice = { confirm?: () => Promise<void>; silent?: () => Promise<string>; interactive?: () => Promise<any> };
const googleToken = (email: string) => `h.${Buffer.from(JSON.stringify({ email, email_verified: true })).toString("base64url")}.s`;
function harness(authTime = Math.floor(Date.now() / 1000) - 3600, memberships: Membership[] = oneStable, native?: NativeDevice) {
  let nativeSignOuts = 0; const credentialSignIns: string[] = [], nativeCalls: string[] = [];
  const storage = new Map<string, string>();
  const subscriptions: Subscription[] = [], sync: { next: () => void; active: boolean }[] = [];
  const calls: { name: string; data: any }[] = [], outputs: any[] = [];
  const timers = new Map<number, () => void>(); let nextTimer = 1, signOuts = 0;
  let snapshotWait: (() => void) | undefined;
  // إسطبلي (D-130): وثيقتا المفاتيح على الخادم. الفارغة = لا مفتاح محفوظ. `denied`: وثيقة تمنعها القواعد.
  const saved: Record<string, any> = {}, denied = new Set<string>();
  let authChanged!: (user: any) => Promise<void>;
  let operate: (data: any) => Promise<any> = async () => ({ data: { ok: true } });
  // إسطبلي: حساب الاختبار حساب Google ببريد مؤكَّد في السجل والرمز (كما تصدره Firebase)؛ التطبيق لا يفتح شيئاً لبريد غير مؤكَّد.
  const user = { uid: admin.uid, email: "admin@example.test", photoURL: "", emailVerified: true,
    getIdTokenResult: async () => ({ claims: { auth_time: authTime, email_verified: true }, signInProvider: "google.com" }), getIdToken: async () => "isolated-token" };
  const auth = { currentUser: user as any };
  // بريد وكلمة مرور مصطنعان: serverVerified ما في سجل الحساب على الخادم؛ الرمز لا يحمل علامة التأكيد حتى يُجدَّد.
  const mail = { serverVerified: false, verificationsSent: 0, resets: [] as string[], reloads: 0, refreshes: 0, sendFails: false, reloadError: undefined as any, sdkCalls: [] as string[] };
  const passwordUser = (email: string) => {
    const account: any = { uid: "password-uid", email, displayName: "", photoURL: "", emailVerified: mail.serverVerified, tokenVerified: mail.serverVerified, signedInAt: Math.floor(Date.now() / 1000) };
    const refresh = (force?: boolean) => { if (force) { mail.refreshes++; account.tokenVerified = account.emailVerified; } };
    account.getIdTokenResult = async (force?: boolean) => { refresh(force); return { claims: { auth_time: account.signedInAt, email_verified: account.tokenVerified }, signInProvider: "password" }; };
    account.getIdToken = async (force?: boolean) => { refresh(force); return "password-token"; };
    return account;
  };
  const enterPassword = (email: string) => { const account = passwordUser(email); auth.currentUser = account; void authChanged(account); return { user: account }; };
  const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
  const deps: Record<string, any> = {
    './release-notes': releaseNotes,
    "firebase/app": { initializeApp: () => ({}) },
    "firebase/auth": {
      onAuthStateChanged: (_: any, next: any) => { authChanged = next; return () => {}; },
      signOut: async () => { signOuts++; auth.currentUser = null; },
      connectAuthEmulator: () => {},
      signInWithEmailAndPassword: async (_: any, email: string, password: string) => {
        mail.sdkCalls.push("signIn:" + email);
        if (password !== "right-password") throw authError("auth/invalid-credential");
        return enterPassword(email);
      },
      createUserWithEmailAndPassword: async (_: any, email: string, password: string) => {
        mail.sdkCalls.push("create:" + email);
        if (email === "taken@example.test") throw authError("auth/email-already-in-use");
        assert.ok(password.length >= 8);
        mail.serverVerified = false;
        return enterPassword(email);
      },
      updateProfile: async (account: any, change: { displayName: string }) => { mail.sdkCalls.push("name:" + change.displayName); account.displayName = change.displayName; },
      sendEmailVerification: async (account: any) => { if (mail.sendFails) throw authError("auth/too-many-requests"); mail.verificationsSent++; mail.sdkCalls.push("verify:" + account.email); },
      sendPasswordResetEmail: async (_: any, email: string) => {
        if (email === "nobody@example.test") throw authError("auth/user-not-found");
        if (email === "offline@example.test") throw authError("auth/network-request-failed");
        mail.resets.push(email);
      },
      reload: async (account: any) => { mail.reloads++; if (mail.reloadError) throw mail.reloadError; account.emailVerified = mail.serverVerified; },
      GoogleAuthProvider: { credential: (idToken: string) => ({ idToken }) },
      // دخول جديد برمز Google: حساب بالبريد الذي في الرمز وبوقت دخول جديد (كما تفعل Firebase).
      signInWithCredential: async (_: any, credential: { idToken: string }) => {
        credentialSignIns.push(credential.idToken);
        const email = sessionRenewal.googleTokenIdentity(credential.idToken)!.email;
        const same = email.toLowerCase() === user.email;
        const fresh = { ...user, email: same ? user.email : email, uid: same ? user.uid : "other-uid",
          getIdTokenResult: async () => ({ claims: { auth_time: Math.floor(Date.now() / 1000), email_verified: true }, signInProvider: "google.com" }) };
        auth.currentUser = fresh; void authChanged(fresh);
        return { user: fresh };
      },
    },
    "firebase/firestore": {
      getFirestore: () => ({}), initializeFirestore: () => ({}), doc: (_: any, ...path: string[]) => ({ path: path.join("/") }),
      // إسطبلي: شروط الاستعلام تُحفظ مع الاشتراك (where)، ليُفحص أن كل عضو يطلب حجوزاته هو فقط.
      collection: (_: any, ...path: string[]) => ({ path: path.join("/") }),
      query: (ref: any, ...filters: string[]) => ({ path: ref.path, filters }),
      getDoc: async (ref: any) => {
        if (denied.has(ref.path)) throw Object.assign(new Error("denied"), { code: "permission-denied" });
        return { data: () => saved[ref.path] };
      },
      where: (field: string, op: string, value: unknown) => `${field}${op}${value}`,
      onSnapshot: (ref: any, options: any, callback?: any, error?: any) => {
        const next = typeof options === "function" ? options : callback;
        const item = { path: ref.path, filters: ref.filters as string[] | undefined, next, error, active: true };
        subscriptions.push(item); return () => { item.active = false; };
      },
      onSnapshotsInSync: (_: any, next: () => void) => {
        const item = { next, active: true }; sync.push(item); return () => { item.active = false; };
      },
    },
    "firebase/functions": {
      getFunctions: () => ({}),
      httpsCallable: (_: any, name: string) => (data: any) => {
        calls.push({ name, data });
        if (name === "createStable") return Promise.resolve({ data: { ok: true, stableId: "stable-new1" } });
        return name === "operate" ? operate(data) : Promise.resolve({ data: { ok: true } });
      },
    },
    "@capacitor/core": { Capacitor: { isNativePlatform: () => !!native } },
    "@capacitor/app": { App: { addListener: async () => ({ remove: async () => {} }) } },
    "@capacitor-firebase/authentication": { FirebaseAuthentication: {
      signOut: async () => { nativeSignOuts++; },
      signInWithGoogle: async () => { nativeCalls.push("interactive"); return native!.interactive!(); },
    } },
    "./session-renewal": sessionRenewal,
    "./account-auth": accountAuth,
    "./session-renew-native": {
      biometricPlatform: !!native,
      biometricStatus: async () => ({ biometric: !!native, debuggable: !!native }),
      confirmBiometric: async () => { nativeCalls.push("confirm"); await native!.confirm?.(); },
      silentGoogleIdToken: async () => { nativeCalls.push("silent"); return native!.silent!(); },
    },
    "./brand": { BRAND: { name: "إسطبلي" } },
    "./persistent-auth": { createPersistentAuth: () => ({ auth, ready: Promise.resolve() }) },
    // إسطبلي: اختيار شاشة الترحيب («عندي إسطبل») يقرؤه الخادم عند الدخول؛ هنا متغير يتحكم فيه الاختبار.
    "./router": { startIntent: { get: () => welcomeIntent, set: (value: string) => { welcomeIntent = value; } } },
    // إسطبلي: تستخدم الخدمة لغة الجلسة نفسها لتأكيد ملف العضو.
    "./i18n": i18n,
    "./error-text": errorTextModule,
    "./native-push": { androidPush: false },
    "./firebase-project.json": { projectId: "isolated-test", apiKey: "isolated-key", databaseId: "isolated-db" },
    "../functions/src/session-policy": session, "../functions/src/domain": domain,
    "../functions/src/switches": switchTable, "../functions/src/owner-transfer": ownerTransfer, "../functions/src/command-receipt": commandReceipt,
    "../functions/src/ledger-refresh": ledgerRefresh, "../functions/src/records": records, "../functions/src/visitor-services": visitorServices, "../functions/src/dates": dates, "../functions/src/access": access,
    // إسطبلي (M2، ٥ ديسمبر): نطاق عضويات الموظف (مالكو الخيل والزوار ووثيقته) وحدة خالصة بلا اتصال.
    "./member-scope": memberScope,
    "./auth-recovery": recovery, "./startup-data": {
      ...preparation,
      createStartupDataGate: (options: Parameters<typeof preparation.createStartupDataGate>[0]) => preparation.createStartupDataGate({
        ...options, waitForSnapshots: expired => { snapshotWait = expired; return () => { snapshotWait = undefined; }; },
      }),
    },
  };
  const exported: any = {};
  runInNewContext(compiled, {
    exports: exported, require: (name: string) => {
      assert.ok(Object.hasOwn(deps, name), `Unexpected dependency ${name}`); return deps[name];
    },
    console, Error, crypto: { randomUUID },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, String(value)); },
      removeItem: (key: string) => { storage.delete(key); },
    },
    setTimeout: (callback: () => void) => { const id = nextTimer++; timers.set(id, callback); return id; },
    clearTimeout: (id: number) => timers.delete(id),
    document: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    window: { addEventListener() {}, removeEventListener() {} },
    location: { host: "127.0.0.1", origin: "http://127.0.0.1", protocol: "http:" },
  }, { filename: "isolated-service.cjs" });
  const dispose = exported.connect((state: any, actor: any, error: any, phase: any, progress: any, stables: any) => {
    outputs.push(structuredClone({ state, actor, error, phase, progress, stables }));
  });
  // فهرس عضويات الحساب (users/{uid}/memberships): منه يعرف التطبيق إسطبلات صاحبه قبل أي طلب أو اشتراك.
  const deliverMemberships = (list: Membership[] = memberships, fromCache = false) => {
    memberships = list;
    for (const item of subscriptions.filter(s => s.active && s.path === `users/${auth.currentUser?.uid}/memberships`))
      item.next({ docs: list.map(row => ({ id: row.id, data: () => row })), metadata: { fromCache, hasPendingWrites: false } });
  };
  const profilePath = (stable = STABLE) => `stables/${stable}/users/${auth.currentUser?.uid}`;
  const deliverProfile = (value: any = profile, fromCache = false, stable = STABLE) => {
    for (const item of subscriptions.filter(s => s.active && s.path === profilePath(stable)))
      item.next({ data: () => value, metadata: { fromCache, hasPendingWrites: false } });
  };
  const deliver = (state: domain.State, names: readonly domain.Collection[] = domain.collections, fromCache = false, stable = STABLE) => {
    for (const name of names) for (const item of subscriptions.filter(s => s.active && s.path === `stables/${stable}/${records.storageCollection(name)}`))
      item.next({ docs: state[name].map(row => ({ id: row.id, data: () => row })), metadata: { fromCache, hasPendingWrites: false } });
  };
  /** مفاتيح تغيّرت على الخادم: تصل للجهاز المفتوح كما تصل من Firestore. */
  const setSwitches = async (path: string, values: any, tell = true) => {
    saved[path] = { version: Number(saved[path]?.version || 0) + 1, values };
    if (tell) for (const item of subscriptions.filter(s => s.active && s.path === path)) item.next({ data: () => saved[path], metadata: { fromCache: false, hasPendingWrites: false } });
    await flush();
  };
  const synchronize = () => { for (const item of sync.filter(s => s.active)) item.next(); };
  return { mail, api: exported, auth, user, calls, outputs, subscriptions, timers, storage, dispose, deliver, deliverProfile, deliverMemberships, profilePath, synchronize, setSwitches, denied,
    expireSnapshotWait: () => snapshotWait?.(),
    // بعد التحقق من الجلسة يصل فهرس العضويات، ثم يُفتح الإسطبل (ensureProfile ثم الاشتراكات).
    start: async () => { await authChanged(user); deliverMemberships(); await flush(); },
    startWithoutMemberships: async () => { await authChanged(user); },
    authChanged: async (next: any) => { await authChanged(next); deliverMemberships(); await flush(); },
    /** إعادة المحاولة، ثم وصول فهرس العضويات إن بدأ التحقق من جديد. */
    retry: async () => { exported.retryLoginSession(); await flush(); deliverMemberships(); await flush(); },
    setOperate: (next: typeof operate) => { operate = next; },
    signOuts: () => signOuts, latest: () => outputs.at(-1),
    nativeSignOuts: () => nativeSignOuts, credentialSignIns, nativeCalls,
    /** دخول سليم حتى اكتمال البيانات، ثم مرور الأيام السبعة (مؤقت الجلسة هو المؤقت الوحيد الباقي). */
    ready: async () => {
      await authChanged(user); deliverMemberships(); await flush();
      deliverProfile(); deliver(fixture()); synchronize(); await flush();
    },
    expire: async () => { assert.equal(timers.size, 1); [...timers.values()][0](); await flush(); },
  };
}

test("actual service healthy launch performs one access call, zero rollover and no duplicate profile read", async () => {
  const h = harness(); await h.start();
  assert.deepEqual(h.calls.map(c => c.name), ["ensureProfile"]);
  // إسطبلي: التحقق من العضوية يخص الإسطبل المفتوح، وملف العضو يُقرأ من داخله مرة واحدة.
  assert.deepEqual({ ...h.calls[0].data }, { stableId: STABLE, language:"ar" });
  h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await flush();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.latest().actor.dataReady, true);
  assert.equal(h.calls.filter(c => c.name === "operate").length, 0);
  assert.equal(h.subscriptions.filter(s => s.path === h.profilePath()).length, 1);
  assert.equal(h.subscriptions.filter(s => s.path === `users/${admin.uid}`).length, 0);
  h.dispose();
});

test("actual service rejects operations and member changes until every server collection is ready", async () => {
  const h = harness(); await h.start(); h.deliverProfile();
  const s = fixture(); h.deliver(s, domain.collections.filter(name => name !== "income")); h.synchronize();
  assert.equal(h.latest().actor.dataReady, false);
  await assert.rejects(h.api.execute({ action: "income.pay" }), /انتظر اكتمال/);
  await assert.rejects(h.api.member("create"), /انتظر اكتمال/);
  h.deliver(s, ["income"], true); h.synchronize();
  assert.equal(h.latest().actor.dataReady, false);
  h.deliver(s, ["income"]); h.synchronize();
  assert.equal(h.latest().actor.dataReady, true);
  h.dispose();
});

test("actual service catch-up runs once and keeps balances blocked until committed snapshots arrive", async () => {
  const h = harness(), pending = deferred(); h.setOperate(() => pending.promise);
  await h.start(); h.deliverProfile(); h.deliver(domain.emptyState()); h.synchronize(); await flush();
  assert.equal(h.calls.filter(c => c.name === "operate").length, 1);
  // إسطبلي تطبيق ويب: لا رقم إصدار أندرويد يُرسل مع الطلب.
  assert.equal(h.latest().progress.stage, "maintenance");
  pending.resolve(); await flush();
  assert.equal(h.latest().actor.dataReady, false);
  h.deliver(fixture()); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true);
  assert.equal(h.calls.filter(c => c.name === "operate").length, 1);
  h.dispose();
});

test("actual service catch-up failure retains login and retry keeps the idempotent request", async () => {
  const h = harness(); let count = 0;
  h.setOperate(async () => { if (++count === 1) throw Object.assign(new Error("network"), { code: "functions/unavailable" }); });
  await h.start(); h.deliverProfile(); h.deliver(domain.emptyState()); h.synchronize(); await flush();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.latest().actor.uid, admin.uid);
  assert.equal(h.latest().actor.dataReady, false); assert.equal(h.signOuts(), 0);
  await h.retry();
  const calls = h.calls.filter(c => c.name === "operate");
  assert.equal(calls.length, 2); assert.equal(calls[0].data.requestId, calls[1].data.requestId);
  h.deliver(fixture()); h.synchronize(); assert.equal(h.latest().actor.dataReady, true);
  h.dispose();
});

test("actual service never accepts cached profile approval and blocks revoked membership without stale re-entry", async () => {
  const h = harness(); await h.start(); h.deliverProfile(profile, true); h.synchronize();
  assert.equal(h.latest().actor, null);
  h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  const oldProfile = h.subscriptions.find(s => s.path === h.profilePath())!;
  h.deliverProfile({ ...profile, disabled: true }); await flush();
  assert.equal(h.latest().phase, "blocked"); assert.equal(h.latest().actor, null);
  oldProfile.next({ data: () => profile, metadata: { fromCache: false, hasPendingWrites: false } });
  h.synchronize(); assert.equal(h.latest().actor, null);
  await assert.rejects(h.api.execute({ action: "horse.save" }), /سجل الدخول/);
  assert.equal(h.signOuts(), 0); h.dispose();
});

test("actual service cached-only profile has a bounded recovery while keeping durable login", async () => {
  const h = harness(); await h.start();
  const profileTimeout = [...h.timers.values()].at(-1)!;
  h.deliverProfile(profile, true); h.deliverProfile(profile, true);
  assert.equal(h.timers.size, 2, "Cached callbacks do not restart or multiply the profile deadline");
  profileTimeout(); await flush();
  assert.equal(h.latest().phase, "waiting"); assert.equal(h.latest().actor, null);
  // إسطبلي: رسالة مهلة التحقق تذكر العضوية التي تعذر تحميلها.
  assert.match(h.latest().error, /التحقق من عضويتك في الإسطبل/); assert.equal(h.signOuts(), 0);
  await h.retry();
  h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  assert.equal(h.latest().actor.dataReady, true); assert.equal(h.timers.size, 1);
  h.dispose();
});

test("actual service collection permission error discards data and ignores queued collection callbacks", async () => {
  const h = harness(); await h.start(); h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  const listener = h.subscriptions.find(s => s.path === `stables/${STABLE}/${records.storageCollection("horses")}`)!;
  listener.error!({ code: "permission-denied", message: "permission revoked" }); await flush();
  assert.equal(h.latest().phase, "blocked");
  listener.next({ docs: [{ id: "stale", data: () => ({ name: "stale" }) }], metadata: { fromCache: false, hasPendingWrites: false } });
  h.synchronize(); assert.equal(h.latest().actor, null); assert.deepEqual(h.latest().state.horses, []);
  h.dispose();
});

// إسطبلي (العطل 30، D-131): الخدمة تقول إن الانقطاع عابر لهذا الحساب والإسطبل، فتبقى الشاشة ونماذجها؛ ولا تقوله لخروج أو منع أو تبديل أو أول فتح.
test("a transient failure after data was ready is marked as recovering, and nothing else is", async () => {
  const drop = (h: ReturnType<typeof harness>, code: string) => { h.subscriptions.find(s => s.active && s.path === `stables/${STABLE}/${records.storageCollection("horses")}`)!.error!({ code, message: "x" }); return flush(); };
  const h = harness(); await h.start(); h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  assert.equal(h.latest().stables.recovering, undefined);
  await drop(h, "unavailable");
  assert.equal(h.latest().phase, "waiting"); assert.equal(h.latest().actor, null); assert.deepEqual(h.latest().state.horses, [], "الخدمة نفسها لا تحتفظ ببيانات");
  assert.equal(h.latest().stables.recovering, `${admin.uid}|${STABLE}`);
  await h.retry();
  assert.equal(h.latest().stables.recovering, `${admin.uid}|${STABLE}`, "أثناء إعادة التحقق");
  h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  assert.equal(h.latest().actor.dataReady, true); assert.equal(h.latest().stables.recovering, undefined);
  await drop(h, "unavailable");
  h.api.selectStable(null); await flush();
  assert.equal(h.latest().stables.recovering, undefined, "طلب قائمة الإسطبلات"); h.dispose();
  const blocked = harness(); await blocked.start(); blocked.deliverProfile(); blocked.deliver(fixture()); blocked.synchronize();
  await drop(blocked, "permission-denied");
  assert.equal(blocked.latest().phase, "blocked"); assert.equal(blocked.latest().stables.recovering, undefined); blocked.dispose();
  const first = harness(); await first.start(); first.deliverProfile(); await drop(first, "unavailable");
  assert.equal(first.latest().phase, "waiting"); assert.equal(first.latest().stables.recovering, undefined, "لم تكتمل بياناته بعد"); first.dispose();
});

test("actual service enforces seven original-auth days before any server access or data", async () => {
  const h = harness(Math.floor(Date.now() / 1000) - session.SESSION_SECONDS);
  await h.start(); await flush();
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.latest().actor, null);
  assert.equal(h.calls.length, 0); assert.equal(h.signOuts(), 1); h.dispose();
});

test("actual service ignores old listeners and a late maintenance result after account changes", async () => {
  const h = harness(), pending = deferred(); h.setOperate(() => pending.promise);
  await h.start(); h.deliverProfile(); h.deliver(domain.emptyState()); h.synchronize(); await flush();
  const oldProfile = h.subscriptions.find(s => s.path === h.profilePath())!;
  const next = { ...h.user, uid: "second-member" }; h.auth.currentUser = next;
  await h.authChanged(next); pending.resolve(); await flush();
  oldProfile.next({ data: () => profile, metadata: { fromCache: false, hasPendingWrites: false } });
  h.synchronize(); assert.equal(h.latest().actor, null); assert.equal(h.latest().phase, "restoring");
  h.deliverProfile({ ...profile, uid: next.uid }); h.deliver(fixture()); h.synchronize();
  assert.equal(h.latest().actor.uid, next.uid); assert.equal(h.latest().actor.dataReady, true);
  h.dispose();
});

test("actual service exposes stalled snapshot recovery without auto-writing again or clearing login", async () => {
  const h = harness(); await h.start(); h.deliverProfile(); h.deliver(domain.emptyState()); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, false);
  h.expireSnapshotWait(); await flush();
  assert.match(h.latest().error, /صحة تاريخ الجهاز/);
  assert.equal(h.latest().phase, "ready"); assert.equal(h.latest().actor.dataReady, false);
  assert.equal(h.signOuts(), 0); assert.equal(h.calls.filter(c => c.name === "operate").length, 1);
  assert.equal(h.timers.size, 1, "Only the seven-day session timer remains; no automatic financial retry");
  h.dispose();
});

// ---------------------------------------------------------------------------
// إسطبلي (المرحلة ٢): عزل الإسطبلات في طبقة بيانات التطبيق.
// ---------------------------------------------------------------------------
const horseState = (name: string) => ({ ...fixture(), horses: [{ id: "h-" + name, name, status: "private", entryDate: "2026-01-01", feeding: [] }] });
const activePaths = (h: ReturnType<typeof harness>) => h.subscriptions.filter(s => s.active).map(s => s.path);

test("an account with no stable waits in the create-stable gate without any server access or data listener", async () => {
  const h = harness(undefined, []); await h.start();
  assert.equal(h.latest().phase, "choosing"); assert.equal(h.latest().actor, null);
  // إسطبلي (المرحلة ٣): الجلسة تحمل أيضاً معرّف الحساب واسمه لشاشات ما قبل الدخول (الدعوة، دليل الإسطبلات). لا بيانات إسطبل.
  // إسطبلي: حتى الحساب الخالي لا يرسل بلاغًا قبل اكتمال فهرسه.
  assert.deepEqual(h.latest().stables, { membershipsReady: true, disabledStableIds: [], list: [], current: null, email: "admin@example.test", uid: admin.uid, name: "" });
  assert.deepEqual(h.latest().state, domain.emptyState());
  assert.equal(h.calls.length, 0);
  assert.deepEqual(activePaths(h), [`users/${admin.uid}/memberships`]);
  await assert.rejects(h.api.execute({ action: "horse.save" }), /سجل الدخول/);
  h.dispose();
});

test("a cached memberships index never opens a stable, and the wait for the server copy is bounded", async () => {
  const h = harness(); await h.startWithoutMemberships();
  assert.equal(h.latest().stables.membershipsReady, false);
  h.deliverMemberships(oneStable, true); await flush();
  assert.equal(h.latest().phase, "restoring"); assert.equal(h.calls.length, 0);
  const timeout = [...h.timers.values()].at(-1)!; timeout(); await flush();
  assert.equal(h.latest().phase, "waiting"); assert.match(h.latest().error, /إسطبلات حسابك/);
  assert.equal(h.signOuts(), 0);
  await h.retry(); h.deliverProfile(); h.deliver(fixture()); h.synchronize();
  assert.equal(h.latest().actor.dataReady, true);
  h.dispose();
});

test("creating a stable sends an idempotent named request and then opens exactly that stable", async () => {
  const h = harness(undefined, []); await h.start();
  const created = h.api.createStable("  إسطبل جديد  "); await flush();
  assert.equal(await created, "stable-new1");
  const call = h.calls.find(c => c.name === "createStable")!;
  assert.equal(call.data.name, "إسطبل جديد"); assert.match(call.data.requestId, /^[A-Za-z0-9_-]{6,100}$/);
  assert.equal(h.storage.get(`stables.current.${admin.uid}`), "stable-new1");
  h.deliverMemberships([{ id: "stable-new1", stableName: "إسطبل جديد", role: "admin", disabled: false }]); await flush();
  assert.deepEqual(h.calls.filter(c => c.name === "ensureProfile").map(c => ({ ...c.data })), [{ stableId: "stable-new1", language:"ar" }]);
  await assert.rejects(h.api.createStable("   "), /اسم الإسطبل/);
  h.dispose();
});

test("two stables without a saved choice ask the member to choose, and the choice is remembered per account", async () => {
  const h = harness(undefined, twoStables); await h.start();
  assert.equal(h.latest().phase, "choosing");
  assert.deepEqual(h.latest().stables.list.map((x: any) => [x.id, x.name, x.role]), [[OTHER, "إسطبل آخر", "owner"], [STABLE, "إسطبل الاختبار", "admin"]]);
  assert.equal(h.calls.length, 0);
  assert.throws(() => h.api.selectStable("stable-zzzz"), /غير متاح/);
  h.api.selectStable(OTHER); await flush(); h.deliverMemberships(); await flush();
  assert.deepEqual(h.calls.map(c => [c.name, c.data.stableId]), [["ensureProfile", OTHER]]);
  assert.equal(h.storage.get(`stables.current.${admin.uid}`), OTHER);
  assert.equal(h.latest().stables.current, OTHER);
  // فتح التطبيق من جديد بنفس الحساب يفتح الإسطبل المحفوظ مباشرة.
  await h.authChanged(h.user);
  assert.equal(h.calls.at(-1)!.data.stableId, OTHER); assert.equal(h.latest().phase, "restoring");
  // حساب آخر على نفس الجهاز لا يرث اختيار غيره.
  const second = { ...h.user, uid: "second-member" }; h.auth.currentUser = second;
  await h.authChanged(second);
  assert.equal(h.latest().phase, "choosing"); assert.equal(h.latest().stables.current, null);
  h.dispose();
});

test("disabled memberships and malformed stable ids are never offered or opened", async () => {
  const h = harness(undefined, [
    { id: STABLE, stableName: "معطل", role: "admin", disabled: true },
    { id: "bad", stableName: "معرف قصير", role: "admin", disabled: false },
    { id: OTHER, stableName: "إسطبل آخر", role: "owner", disabled: false },
  ]);
  h.storage.set(`stables.current.${admin.uid}`, STABLE);
  await h.start();
  assert.equal(h.latest().stables.membershipsReady, true);
  assert.deepEqual(h.latest().stables.disabledStableIds, [STABLE]);
  assert.deepEqual(h.latest().stables.list.map((x: any) => x.id), [OTHER]);
  assert.deepEqual(h.calls.map(c => [c.name, c.data.stableId]), [["ensureProfile", OTHER]]);
  h.dispose();
});

test("switching stables drops every record first, and the previous stable can never publish into the new one", async () => {
  const h = harness(undefined, twoStables);
  h.storage.set(`stables.current.${admin.uid}`, STABLE);
  await h.start(); h.deliverProfile(); h.deliver(horseState("خيل الأول")); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true); assert.deepEqual(h.latest().state.horses.map((x: any) => x.name), ["خيل الأول"]);
  assert.ok(activePaths(h).filter(path => path.startsWith("stables/")).every(path => path.startsWith(`stables/${STABLE}/`)));
  const oldListeners = h.subscriptions.filter(s => s.active && s.path.startsWith(`stables/${STABLE}/`));
  const before = h.outputs.length;
  h.api.selectStable(OTHER);
  // أول ما يُنشر بعد طلب التبديل: لا عضو ولا أي سجل.
  assert.equal(h.outputs[before].actor, null); assert.deepEqual(h.outputs[before].state, domain.emptyState());
  await flush(); h.deliverMemberships(); await flush();
  assert.ok(oldListeners.every(item => !item.active), "اشتراكات الإسطبل السابق أُلغيت كلها");
  // حتى لو وصلت ردود متأخرة من اشتراكات الإسطبل السابق فلا تُنشر.
  for (const item of oldListeners) item.next(item.path.endsWith(`/users/${admin.uid}`)
    ? { data: () => profile, metadata: { fromCache: false, hasPendingWrites: false } }
    : { docs: [{ id: "stale", data: () => ({ name: "خيل الأول" }) }], metadata: { fromCache: false, hasPendingWrites: false } });
  h.synchronize();
  assert.equal(h.latest().actor, null); assert.deepEqual(h.latest().state, domain.emptyState());
  h.deliverProfile({ ...profile, role: "admin" }, false, OTHER); h.deliver(horseState("خيل الثاني"), domain.collections, false, OTHER); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true); assert.equal(h.latest().stables.current, OTHER);
  assert.deepEqual(h.latest().state.horses.map((x: any) => x.name), ["خيل الثاني"]);
  for (const output of h.outputs.slice(before))
    assert.ok(!JSON.stringify(output.state).includes("خيل الأول"), "لا يظهر أي سجل من الإسطبل السابق بعد طلب التبديل");
  assert.ok(activePaths(h).filter(path => path.startsWith("stables/")).every(path => path.startsWith(`stables/${OTHER}/`)));
  h.dispose();
});

test("every server call carries the open stable, and retries stay inside it", async () => {
  const h = harness(undefined, twoStables);
  h.storage.set(`stables.current.${admin.uid}`, STABLE);
  await h.start(); h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await flush();
  await h.api.execute({ action: "horse.save", data: { name: "x" } });
  await h.api.member("disable", "someone");
  await h.api.feedbackCommand({ action: "create", id: "note_1" });
  const services = h.api.getNotificationServices();
  assert.equal(services.stableId, STABLE);
  assert.deepEqual([...services.path("users", "u", "staffAlerts")], ["stables", STABLE, "users", "u", "staffAlerts"]);
  const sent = h.calls.filter(c => c.name !== "ensureProfile");
  assert.deepEqual(sent.map(c => [c.name, c.data.stableId]), [["operate", STABLE], ["manageMember", STABLE], ["appFeedback", STABLE]]);
  h.api.selectStable(OTHER); await flush(); h.deliverMemberships(); await flush();
  // أثناء فتح الإسطبل الآخر لا تُنفَّذ أي عملية (لا على السابق ولا على الجديد قبل اكتمال بياناته).
  await assert.rejects(h.api.execute({ action: "horse.save", data: { name: "x" } }), /سجل الدخول|انتظر اكتمال/);
  h.deliverProfile(profile, false, OTHER); h.deliver(fixture(), domain.collections, false, OTHER); h.synchronize(); await flush();
  await h.api.execute({ action: "horse.save", data: { name: "x" } });
  assert.equal(h.calls.at(-1)!.data.stableId, OTHER);
  assert.notEqual(h.calls.at(-1)!.data.requestId, sent[0].data.requestId, "نفس الأمر في إسطبل آخر طلب مستقل");
  assert.equal(h.api.getNotificationServices().stableId, OTHER);
  h.dispose();
});

test("losing the membership of the open stable clears its data and returns to the member's remaining stables", async () => {
  const h = harness(undefined, twoStables);
  h.storage.set(`stables.current.${admin.uid}`, STABLE);
  await h.start(); h.deliverProfile(); h.deliver(horseState("خيل الأول")); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true);
  // الخادم عطّل العضوية في الإسطبل المفتوح: يختفي من الفهرس.
  h.deliverMemberships([{ ...twoStables[0], disabled: true }, twoStables[1]]); await flush();
  assert.equal(h.latest().actor, null); assert.deepEqual(h.latest().state, domain.emptyState());
  assert.equal(h.storage.has(`stables.current.${admin.uid}`), false);
  h.deliverMemberships(); await flush();
  // بقي له إسطبل واحد فيُفتح هو، برسالة توضح ما حدث.
  assert.equal(h.calls.at(-1)!.name, "ensureProfile"); assert.equal(h.calls.at(-1)!.data.stableId, OTHER);
  assert.match(h.latest().error, /لم يعد حسابك متاحًا/);
  assert.equal(h.signOuts(), 0);
  h.dispose();
});

test("the switch-stable request shows the picker again without opening the remembered stable", async () => {
  const h = harness(undefined, twoStables);
  h.storage.set(`stables.current.${admin.uid}`, STABLE);
  await h.start(); h.deliverProfile(); h.deliver(horseState("خيل الأول")); h.synchronize(); await flush();
  const ensured = h.calls.filter(c => c.name === "ensureProfile").length;
  h.api.selectStable(null); await flush(); h.deliverMemberships(); await flush();
  assert.equal(h.latest().phase, "choosing"); assert.equal(h.latest().actor, null);
  assert.deepEqual(h.latest().state, domain.emptyState());
  assert.equal(h.calls.filter(c => c.name === "ensureProfile").length, ensured);
  assert.deepEqual(activePaths(h), [`users/${admin.uid}/memberships`]);
  h.dispose();
});

// إسطبلي: حساب له إسطبل واحد (زائر أو مدعو أو مدير) يصل إلى «إسطبلاتي وإنشاء إسطبل جديد» (كان يُفتح الإسطبل نفسه من جديد).
test("an account with one stable reaches the stable gate from the menu and from «عندي إسطبل»", async () => {
  const h = harness(undefined, oneStable);
  await h.start(); h.deliverProfile(); h.deliver(horseState("خيل الأول")); h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true);
  const ensured = h.calls.filter(c => c.name === "ensureProfile").length;
  h.api.selectStable(null); await flush(); h.deliverMemberships(); await flush();
  assert.equal(h.latest().phase, "choosing");
  assert.equal(h.calls.filter(c => c.name === "ensureProfile").length, ensured, "لم يُفتح الإسطبل الوحيد من جديد");
  h.dispose();
  // «عندي إسطبل» من الترحيب ثم الدخول: الشاشة لا الإسطبل الوحيد.
  welcomeIntent = "stable";
  try {
    const g = harness(undefined, oneStable);
    g.storage.set(`stables.current.${admin.uid}`, STABLE);
    await g.start(); await flush();
    assert.equal(g.latest().phase, "choosing");
    assert.equal(g.calls.filter(c => c.name === "ensureProfile").length, 0);
    g.dispose();
  } finally { welcomeIntent = ""; }
  // بلا ذلك يُفتح الإسطبل الوحيد مباشرة كما كان.
  const d = harness(undefined, oneStable); await d.start(); await flush();
  assert.equal(d.calls.filter(c => c.name === "ensureProfile").length, 1);
  d.dispose();
});

test("إسطبلي: technical error codes become Arabic text that says what to do", () => {
  const { errorText, OFFLINE_TEXT } = errorTextModule;
  const coded = (code: string, message = code) => Object.assign(new Error(message), { code });
  for (const code of ["functions/internal", "functions/unavailable", "functions/deadline-exceeded", "functions/unknown", "auth/network-request-failed"])
    assert.equal(errorText(coded(code, "internal")), OFFLINE_TEXT, code);
  assert.equal(errorText(coded("auth/popup-closed-by-user", "Firebase: Error (auth/popup-closed-by-user).")), "", "إغلاق نافذة Google بلا رسالة");
  assert.equal(errorText(coded("auth/cancelled-popup-request")), "");
  assert.match(errorText(coded("auth/popup-blocked")), /Safari أو Chrome/);
  assert.equal(errorText(new Error("INTERNAL")), OFFLINE_TEXT);
  assert.equal(errorText(new Error("Something odd")), "تعذر تنفيذ العملية، أعد المحاولة");
  assert.equal(errorText(coded("functions/failed-precondition", "الطلب ليس بانتظار موافقتك")), "الطلب ليس بانتظار موافقتك", "رسائل الخادم العربية كما هي");
  assert.equal(errorText(new Error("Firebase: اسم الإسطبل طويل")), "اسم الإسطبل طويل");
  assert.equal(errorText("x"), "تعذر تنفيذ العملية، أعد المحاولة");
});

// إسطبلي: الزائر الذي صار مالكاً يطلب من الخادم حجوزات خيله وزياراته هو كزائر (استعلامان) وحساب الزائر الخاص به،
// وتُدمج في قائمة حجوزاته، ولا تُفتح الشاشة قبل وصول الاثنين. لا استعلام بلا شرط يخصه.
test("an owner subscribes to his horses' bookings, his own visitor bookings and his own visitor account only", async () => {
  const me = admin.uid;
  const snap = (rows: domain.Row[]) => ({ docs: rows.map(row => ({ id: row.id, data: () => row })), metadata: { fromCache: false, hasPendingWrites: false } });
  const on = (h: ReturnType<typeof harness>, name: string) => h.subscriptions.filter(s => s.active && s.path === `stables/${STABLE}/${name}`);
  const booking = (id: string, extra: Record<string, unknown>) => ({ id, serviceId: "ride", serviceName: "زيارة", date: "2026-11-20", time: "17:00", status: "pending", ...extra });
  const h = harness(); await h.start();
  h.deliverProfile({ ...profile, role: "owner" });
  assert.deepEqual(on(h, "bookings").map(s => s.filters), [["who==owner", `ownerId==${me}`], ["who==visitor", `visitorId==${me}`]]);
  assert.deepEqual(on(h, "visitorAccounts").map(s => s.filters), [[`visitorId==${me}`]]);
  for (const name of ["bookings", "visitorAccounts", "horses", "incomes", "activities", "registrationRequests"])
    assert.ok(on(h, name).length > 0 && on(h, name).every(s => s.filters?.length), `${name}: كل استعلام مشروط بصاحبه`);
  // إسطبلي (الجولة ٣٢، N-09، حكم المدير): حجز الخيل يُعرض لمالك الخيل الحالي، فتصل خيوله مع الحالة (كان: حالة فارغة بلا خيل).
  h.deliver({ ...domain.emptyState(), horses: [{ id: "h1", name: "نجمة", ownerId: me, status: "boarding" }] }, domain.collections.filter(c => c !== "bookings"));
  const [horseBookings, visits] = on(h, "bookings");
  horseBookings.next(snap([booking("b_horse", { who: "owner", ownerId: me, horseId: "h1" })]));
  h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, false, "لا تُفتح الشاشة قبل وصول زياراته من الخادم");
  visits.next(snap([booking("b_visit", { who: "visitor", visitorId: me })]));
  h.synchronize(); await flush();
  assert.equal(h.latest().actor.dataReady, true);
  assert.deepEqual(h.latest().state.bookings.map((b: domain.Row) => b.id).sort(), ["b_horse", "b_visit"]);
  // تحديث أحد الاستعلامين لا يمسح نتيجة الآخر، والحجز الواحد لا يتكرر.
  horseBookings.next(snap([booking("b_horse", { who: "owner", ownerId: me, horseId: "h1" }), booking("b_horse2", { who: "owner", ownerId: me, horseId: "h1" })]));
  h.synchronize(); await flush();
  assert.deepEqual(h.latest().state.bookings.map((b: domain.Row) => b.id).sort(), ["b_horse", "b_horse2", "b_visit"]);
  visits.next(snap([])); h.synchronize(); await flush();
  assert.deepEqual(h.latest().state.bookings.map((b: domain.Row) => b.id).sort(), ["b_horse", "b_horse2"]);
  on(h, "visitorAccounts")[0].next(snap([{ id: me, visitorId: me, displayName: "أنا", charges: [], payments: [] }]));
  h.synchronize(); await flush();
  assert.deepEqual(h.latest().state.visitorAccounts.map((x: domain.Row) => x.id), [me]);
  h.dispose();
  // الزائر: استعلام واحد لزياراته؛ والإدارة تقرأ المجموعة كلها كما كانت.
  const v = harness(); await v.start(); v.deliverProfile({ ...profile, role: "visitor" });
  assert.deepEqual(on(v, "bookings").map(s => s.filters), [["who==visitor", `visitorId==${me}`]]);
  assert.deepEqual(on(v, "visitorAccounts").map(s => s.filters), [[`visitorId==${me}`]]);
  // إسطبلي (س5): الزائر يشترك في نسخته من الخدمات، لا في وثائقها (فيها سعر مالك الخيل وتاريخ الأسعار).
  assert.equal(on(v, "services").length, 0);
  assert.equal(on(v, "visitorServices").length, 1);
  on(v, "visitorServices")[0].next(snap([{ id: "ride", kind: "booking", name: "ركوب", visitorPrice: 150 }]));
  v.dispose();
  const a = harness(); await a.start(); a.deliverProfile();
  assert.deepEqual(on(a, "bookings").map(s => s.filters), [undefined]);
  a.dispose();
});

// ── الدخول بالبصمة (تطبيق أندرويد فقط) ──
const deviceUser = { uid: admin.uid, email: "admin@example.test", name: "" };
test("web: an expired session keeps today's behaviour and remembers no device account", async () => {
  const h = harness(); await h.ready(); await h.expire();
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.latest().stables.deviceLogin, undefined);
  assert.equal(h.storage.has(sessionRenewal.DEVICE_ACCOUNT_KEY), false);
  assert.equal(h.api.deviceLoginAccount(), null); assert.equal(h.api.biometricLoginEnabled(), false);
  await assert.rejects(h.api.biometricLogin(), /البصمة غير متاحة/);
  assert.equal(h.signOuts(), 1); h.dispose();
});

test("android: expiry keeps the device account and Google auto-select; fingerprint renews with a fresh Google sign-in", async () => {
  const h = harness(undefined, undefined, { silent: async () => googleToken("Admin@Example.test") });
  await h.ready();
  assert.deepEqual(JSON.parse(h.storage.get(sessionRenewal.DEVICE_ACCOUNT_KEY)!), deviceUser);
  await h.expire();
  assert.equal(h.latest().phase, "signed-out"); assert.match(h.latest().error, /انتهت مدة الدخول/);
  assert.deepEqual(h.latest().stables.deviceLogin, { account: deviceUser, expired: true });
  assert.equal(h.signOuts(), 1); assert.equal(h.nativeSignOuts(), 0, "credential state stays so auto-select still works");
  await h.api.biometricLogin(); await flush(); h.deliverMemberships(); await flush();
  assert.deepEqual(h.nativeCalls, ["confirm", "silent"]); assert.equal(h.credentialSignIns.length, 1);
  assert.equal(h.latest().phase, "restoring"); assert.equal(h.latest().stables.deviceLogin, undefined);
  h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await flush();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.latest().actor.uid, admin.uid);
  h.dispose();
});

test("android: a session already expired at launch offers fingerprint renewal instead of forgetting the account", async () => {
  const h = harness(Math.floor(Date.now() / 1000) - session.SESSION_SECONDS, undefined, {});
  h.storage.set(sessionRenewal.DEVICE_ACCOUNT_KEY, JSON.stringify(deviceUser));
  await h.start(); await flush();
  assert.equal(h.calls.length, 0); assert.equal(h.signOuts(), 1); assert.equal(h.nativeSignOuts(), 0);
  assert.deepEqual(h.latest().stables.deviceLogin, { account: deviceUser, expired: true });
  h.dispose();
});

test("android: a cancelled fingerprint never reaches Google, and a different Google account never signs in", async () => {
  let h = harness(undefined, undefined, { confirm: async () => { throw Object.assign(new Error("x"), { code: "cancelled" }); } });
  await h.ready(); await h.expire();
  await assert.rejects(h.api.biometricLogin(), (e: any) => e.code === "biometric-login/cancelled" && /لم يكتمل/.test(e.message));
  assert.deepEqual(h.nativeCalls, ["confirm"]); assert.equal(h.credentialSignIns.length, 0); h.dispose();

  h = harness(undefined, undefined, { silent: async () => googleToken("someone-else@example.test") });
  await h.ready(); await h.expire();
  await assert.rejects(h.api.biometricLogin(), (e: any) => e.code === "biometric-login/different-account");
  assert.equal(h.credentialSignIns.length, 0); assert.equal(h.latest().phase, "signed-out");
  assert.deepEqual(h.api.deviceLoginAccount(), deviceUser); h.dispose();
});

test("android: without an auto-selectable account the normal Google window opens, still for the same account only", async () => {
  const h = harness(undefined, undefined, {
    silent: async () => { throw Object.assign(new Error("none"), { code: "no-credential" }); },
    interactive: async () => ({ credential: { idToken: googleToken("admin@example.test") } }),
  });
  await h.ready(); await h.expire();
  await h.api.biometricLogin(); await flush();
  assert.deepEqual(h.nativeCalls, ["confirm", "silent", "interactive"]); assert.equal(h.credentialSignIns.length, 1);
  h.dispose();
});

test("android: explicit sign-out keeps the device account; another account or turning the setting off forgets it with a full Google sign-out", async () => {
  const h = harness(undefined, undefined, {});
  await h.ready();
  await h.api.logout(); await h.authChanged(null);
  assert.equal(h.nativeSignOuts(), 0);
  assert.deepEqual(h.latest().stables.deviceLogin, { account: deviceUser, expired: false });
  await h.api.forgetDeviceLogin();
  assert.equal(h.nativeSignOuts(), 1); assert.equal(h.latest().stables.deviceLogin, undefined);
  assert.equal(h.storage.has(sessionRenewal.DEVICE_ACCOUNT_KEY), false);
  h.dispose();

  const off = harness(undefined, undefined, {});
  await off.ready();
  await off.api.setBiometricLogin(false);
  assert.equal(off.api.biometricLoginEnabled(), false); assert.equal(off.api.deviceLoginAccount(), null); assert.equal(off.nativeSignOuts(), 1);
  assert.equal(off.latest().phase, "ready", "turning the setting off does not sign the member out");
  await off.api.logout(); assert.equal(off.nativeSignOuts(), 2, "without the setting, sign-out forgets the Google account as before");
  await off.api.setBiometricLogin(true);
  assert.equal(off.api.deviceLoginAccount(), null, "nobody is signed in, so nothing to remember yet");
  off.dispose();
});

test("android: a server refusal for an expired session takes the same expiry path, and the debug build can simulate it", async () => {
  const h = harness(undefined, undefined, {});
  await h.ready();
  h.setOperate(async () => { throw Object.assign(new Error("انتهت مدة الدخول البالغة 7 أيام؛ سجل الدخول عبر Google مجددًا"), { code: "functions/unauthenticated" }); });
  await assert.rejects(h.api.execute({ action: "income.pay" }), /انتهت مدة الدخول/); await flush();
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.latest().stables.deviceLogin.expired, true); h.dispose();

  const d = harness(undefined, undefined, {});
  await d.ready(); await d.api.simulateSessionExpiry(); await flush();
  assert.equal(d.latest().phase, "signed-out"); assert.equal(d.latest().stables.deviceLogin.expired, true); d.dispose();
});

// ── إسطبلي: الدخول بالبريد وكلمة المرور، وشاشة «أكّد بريدك الإلكتروني» ──
const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
test("password: an unverified account stops at the verify screen with no server call, no listener and no data", async () => {
  const h = harness(); h.auth.currentUser = null;
  await h.api.loginWithPassword("  new@example.test ", "right-password"); await settle();
  assert.deepEqual(h.mail.sdkCalls, ["signIn:new@example.test"]);
  assert.equal(h.latest().phase, "unverified"); assert.equal(h.latest().actor, null);
  assert.equal(h.latest().stables.email, "new@example.test"); assert.deepEqual(h.latest().stables.list, []);
  assert.deepEqual(h.latest().state, domain.emptyState());
  assert.deepEqual(h.calls, [], "لا طلب للخادم قبل تأكيد البريد");
  assert.deepEqual(h.subscriptions.filter(s => s.active), [], "لا اشتراك في قاعدة البيانات قبل تأكيد البريد");
  assert.equal(h.mail.reloads, 1, "تُقرأ حالة الحساب من الخادم مرة قبل الحكم (قد يكون أكّده من جهاز آخر)");
  // شاشات ما قبل الدخول لا تحصل على اتصال بوظائف الخادم ولا على معرّف الحساب قبل التأكيد.
  assert.deepEqual([h.api.layerHandles().functions, h.api.layerHandles().uid], [null, ""]);
  // لا إسطبل يُنشأ ولا يُفتح قبل التأكيد.
  await assert.rejects(h.api.createStable("إسطبل"), /أكّد بريدك الإلكتروني أولًا/);
  assert.throws(() => h.api.selectStable(STABLE), /غير متاح لحسابك/);
  await assert.rejects(h.api.execute({ action: "owner.save", data: {} }), /سجل الدخول أولًا/);
  h.api.retryLoginSession(); await settle();
  assert.equal(h.latest().phase, "unverified"); assert.deepEqual(h.calls, []);
  // «تحققت من بريدي» قبل التأكيد: رسالة واضحة ويبقى في الشاشة.
  await assert.rejects(h.api.confirmEmailVerified(), /لم يتأكد بريدك بعد/);
  assert.equal(h.latest().phase, "unverified"); assert.equal(h.mail.refreshes, 0); assert.deepEqual(h.calls, []);
  // بعد التأكيد: يُجدَّد الرمز ليحمل علامة التأكيد، ثم يكمل الدخول كالعادة (فهرس العضويات ثم فتح الإسطبل).
  h.mail.serverVerified = true;
  await h.api.confirmEmailVerified(); await settle();
  assert.ok(h.mail.refreshes >= 1, "يُجدَّد رمز الدخول بعد التأكيد");
  h.deliverMemberships(); await settle();
  assert.deepEqual((h.calls as { name: string; data: any }[]).map(c => [c.name, c.data.stableId]), [["ensureProfile", STABLE]]);
  assert.notEqual(h.latest().phase, "unverified");
  h.dispose();
});
test("password: creating an account saves the name, sends one verification link and waits at the verify screen", async () => {
  const h = harness(); h.auth.currentUser = null;
  await assert.rejects(h.api.registerWithPassword("", "a@example.test", "long-enough-1"), /اكتب اسمك/);
  await assert.rejects(h.api.registerWithPassword("سارة", "not-an-email", "long-enough-1"), /بريدًا إلكترونيًا صحيحًا/);
  await assert.rejects(h.api.registerWithPassword("سارة", "a@example.test", "short"), /8 أحرف على الأقل/);
  assert.deepEqual(h.mail.sdkCalls, [], "نموذج ناقص لا يصل إلى خدمة الدخول");
  await assert.rejects(h.api.registerWithPassword("سارة", "taken@example.test", "long-enough-1"), (e: any) => e.code === "auth/email-already-in-use");
  h.mail.sdkCalls.length = 0;
  await h.api.registerWithPassword("  سارة العتيبي ", " sara@example.test ", "long-enough-1"); await settle();
  assert.deepEqual(h.mail.sdkCalls, ["create:sara@example.test", "name:سارة العتيبي", "verify:sara@example.test"]);
  assert.equal(h.latest().phase, "unverified");
  assert.deepEqual([h.latest().stables.email, h.latest().stables.name], ["sara@example.test", "سارة العتيبي"]);
  assert.deepEqual(h.calls, []); assert.deepEqual(h.subscriptions.filter(s => s.active), []);
  // إعادة الإرسال بمهلة: لا رابط ثانٍ قبل انقضائها.
  assert.ok(h.api.verificationWaitSeconds() > 0 && h.api.verificationWaitSeconds() <= accountAuth.RESEND_SECONDS);
  await assert.rejects(h.api.resendVerification(), /انتظر \d+ ثانية/);
  assert.equal(h.mail.verificationsSent, 1);
  // الخروج يعيد المهلة لحساب آخر، ولا يبقى شيء من الحساب.
  await h.api.logout(); await h.authChanged(null);
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.api.verificationWaitSeconds(), 0);
  h.dispose();
});
test("password: a failed first verification email still reaches the verify screen, where resending works", async () => {
  const h = harness(); h.auth.currentUser = null; h.mail.sendFails = true;
  await h.api.registerWithPassword("سارة", "sara@example.test", "long-enough-1"); await settle();
  assert.equal(h.latest().phase, "unverified"); assert.equal(h.mail.verificationsSent, 0);
  assert.equal(h.api.verificationWaitSeconds(), 0);
  h.mail.sendFails = false;
  await h.api.resendVerification();
  assert.equal(h.mail.verificationsSent, 1);
  await assert.rejects(h.api.resendVerification(), /انتظر/);
  h.dispose();
});
test("password: a verified account enters like a Google account and obeys the same seven-day session", async () => {
  const h = harness(); h.auth.currentUser = null; h.mail.serverVerified = true;
  await assert.rejects(h.api.loginWithPassword("a@example.test", "wrong"), (e: any) => e.code === "auth/invalid-credential");
  await assert.rejects(h.api.loginWithPassword("", "x"), /اكتب بريدك الإلكتروني/);
  await assert.rejects(h.api.loginWithPassword("a@example.test", ""), /اكتب كلمة المرور/);
  await h.api.loginWithPassword("a@example.test", "right-password"); await settle();
  assert.equal(h.mail.reloads, 0); assert.equal(h.mail.refreshes, 0);
  h.deliverMemberships(); await settle();
  assert.deepEqual(h.calls.map(c => c.name), ["ensureProfile"]);
  h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await settle();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.latest().actor.dataReady, true);
  await h.expire();
  assert.equal(h.latest().phase, "signed-out"); assert.match(h.latest().error, /انتهت مدة الدخول البالغة 7 أيام/);
  assert.equal(h.latest().stables.deviceLogin, undefined); assert.equal(h.signOuts(), 1);
  h.dispose();
});
test("password: an account verified on another device gets a refreshed token at launch and enters without the verify screen", async () => {
  const h = harness(); h.auth.currentUser = null;
  await h.api.loginWithPassword("a@example.test", "right-password"); await settle();
  assert.equal(h.latest().phase, "unverified");
  h.mail.serverVerified = true;
  h.api.retryLoginSession(); await settle();
  assert.ok(h.mail.refreshes >= 1);
  h.deliverMemberships(); await settle();
  assert.deepEqual(h.calls.map(c => c.name), ["ensureProfile"]);
  h.dispose();
});
test("password: an offline check keeps the verify screen, and a revoked session signs out", async () => {
  const h = harness(); h.auth.currentUser = null;
  h.mail.reloadError = Object.assign(new Error("offline"), { code: "auth/network-request-failed" });
  await h.api.loginWithPassword("a@example.test", "right-password"); await settle();
  assert.equal(h.latest().phase, "unverified"); assert.deepEqual(h.calls, []);
  await assert.rejects(h.api.confirmEmailVerified(), (e: any) => e.code === "auth/network-request-failed");
  assert.equal(h.latest().phase, "unverified");
  h.mail.reloadError = Object.assign(new Error("revoked"), { code: "auth/user-token-expired" });
  h.api.retryLoginSession(); await settle();
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.signOuts(), 1); assert.deepEqual(h.calls, []);
  h.dispose();
});
test("password: the reset request answers the same for a registered and an unknown address, and reports real failures", async () => {
  const h = harness(); h.auth.currentUser = null;
  await h.api.requestPasswordReset(" member@example.test ");
  await h.api.requestPasswordReset("nobody@example.test");
  assert.deepEqual(h.mail.resets, ["member@example.test"]);
  await assert.rejects(h.api.requestPasswordReset("offline@example.test"), (e: any) => e.code === "auth/network-request-failed");
  await assert.rejects(h.api.requestPasswordReset("bad"), /بريدًا إلكترونيًا صحيحًا/);
  h.dispose();
});
test("android: a password account is never remembered for fingerprint sign-in and replaces the remembered Google account", async () => {
  const h = harness(undefined, undefined, { silent: async () => googleToken("admin@example.test") });
  await h.ready();
  assert.deepEqual(JSON.parse(h.storage.get(sessionRenewal.DEVICE_ACCOUNT_KEY)!), deviceUser, "حساب Google يُحفظ كما كان");
  h.mail.serverVerified = true;
  await h.api.loginWithPassword("other@example.test", "right-password"); await settle();
  assert.equal(h.storage.has(sessionRenewal.DEVICE_ACCOUNT_KEY), false, "حساب البريد وكلمة المرور لا يُحفظ، والمحفوظ قبله يُنسى");
  assert.equal(h.api.deviceLoginAccount(), null);
  h.deliverMemberships(); await settle(); h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await settle();
  assert.equal(h.latest().phase, "ready");
  // بعد انتهاء المدة: شاشة الدخول العادية، بلا «جدّد دخولك ببصمتك».
  h.api.simulateSessionExpiry && await h.api.simulateSessionExpiry(); await settle();
  assert.equal(h.latest().phase, "signed-out"); assert.equal(h.latest().stables.deviceLogin, undefined);
  await assert.rejects(h.api.biometricLogin(), /البصمة غير متاحة/);
  h.dispose();
});

test("تعذر دخول Google في التطبيق يرشد المستخدم إلى الدخول بالبريد", async () => {
  const h = harness(undefined, oneStable, { interactive: async () => { throw new Error("Credential manager unavailable"); } });
  try {
    await assert.rejects(h.api.login(), { message: "تعذر الدخول بحساب Google. أعد المحاولة أو ادخل بالبريد وكلمة المرور." });
    assert.deepEqual(h.nativeCalls, ["interactive", "interactive"]);
    assert.deepEqual(h.credentialSignIns, []);
  } finally { h.dispose(); }
});

test("5: رد ضاع آخر الشهر: إعادة المحاولة بعد منتصف الليل ترسل الطلب نفسه بشهره، ومبلغ واحد؛ وما لم يُحفظ يُرفض ثم يُرسل بالشهر الجديد", async () => {
  const lost = () => Object.assign(new Error("network"), { code: "functions/unavailable" }), closed = () => Object.assign(new Error("هذا الشهر محفوظ ومقفل"), { code: "functions/failed-precondition" });
  for (const [action, data] of [["service.record", { horseId: "h", serviceId: "hoof", quantity: 1, date: "2026-11-10", expectedUnitPrice: 100 }], ["expense.save", { name: "بيطري", cost: 100, incurredAt: "2026-11-10" }]] as const) for (const first of [{ countedMonth: "2026-12" }, {}]) for (const kept of [true, false]) {
    const h = harness(); await h.start(); h.deliverProfile(); h.deliver(fixture()); h.synchronize(); await flush();
    /** خادم يحفظ بالمعرّف ويرفض شهرًا غير شهر اليوم، كما في operate. */
    const saved = new Map<string, string>(); let month = "2026-12", drops = true;
    h.setOperate(async (c: any) => { if (c.action !== action) return { data: {} }; if (saved.has(c.requestId)) return { data: {} };
      if (!drops || kept) { if ((c.data.countedMonth || "2026-12") !== month) throw closed(); saved.set(c.requestId, month); }
      if (drops) throw lost(); return { data: {} }; });
    await assert.rejects(h.api.execute({ action, data: { ...data, ...first } }));
    [month, drops] = ["2027-01", false];
    const again = () => h.api.execute({ action, data: { ...data, countedMonth: "2027-01" } });
    if (!kept) await assert.rejects(again(), /مقفل/);
    await again();
    const name = `${action} ${JSON.stringify(first)} ${kept}`;
    assert.deepEqual([...saved.values()], [kept ? "2026-12" : "2027-01"], name); const sent = h.calls.filter((c: any) => c.data.action === action).map((c: any) => c.data);
    assert.equal(sent[0].requestId === sent[1].requestId && JSON.stringify(sent[0].data) === JSON.stringify(sent[1].data), true, name + ": الطلب نفسه");
    // وبعد النجاح: طلب مثله عملية جديدة.
    await again(); assert.equal(saved.size, 2, name); h.dispose();
  }
});

/* ---------- إسطبلي (D-130، D-143): المفاتيح والاشتراكات ---------- */
const GENERAL = "platformPublic/switches", OWN = `stables/${STABLE}/switches/main`;
const as = (role: string, more: object = {}) => ({ ...profile, role, ...more });
/** يدخل بصفة، ويعيد اشتراكات الإسطبل: «المجموعة شرط+شرط» مرتبة. */
async function enter(member: any, saved: Record<string, any> = {}, denied: string[] = []) {
  const h = harness();
  for (const [path, values] of Object.entries(saved)) await h.setSwitches(path, values, false);
  for (const path of denied) h.denied.add(path);
  await h.start(); h.deliverProfile(member); await flush();
  const feeds = () => h.subscriptions.filter((s) => s.active && s.path.startsWith(`stables/${STABLE}/`) && !/switches\/main$|\/users\/test-admin$/.test(s.path))
    .map((s) => [s.path.slice(`stables/${STABLE}/`.length), ...(s.filters || [])].join(" ")).sort();
  /** البيانات تصل كلها، ومنها كشف التشغيل من الخادم. */
  const fill = async () => {
    for (const s of h.subscriptions.filter((x) => x.active && x.path.endsWith("operationUpdates/ledger"))) s.next({ data: () => ({ revision: "1" }), metadata: { fromCache: false, hasPendingWrites: false } });
    await flush(); h.deliver(fixture()); h.synchronize(); await flush();
  };
  return { ...h, feeds, fill, actor: () => h.latest().actor };
}
const LEDGER = ["expensePayments", "expenses", "financialPeriods", "financialReports", "incomes"];
const STAFF_FEEDS = ["activities", "bookingSlots", "bookings", "horses", "inventoryTransactions", "mealTypes", "ownerPeriods", "owners", "registrationRequests", "services", "settings", "visitorAccounts"];
const day = dates.businessDay(new Date().toISOString());
/** ما يشترك فيه كل نوع في main قبل المفاتيح (dd9daaf). */
const BEFORE: Record<string, string[]> = {
  admin: [...STAFF_FEEDS, ...LEDGER, "users"],
  employee: [...STAFF_FEEDS, "operationUpdates/ledger", "users rolein" + memberScope.EMPLOYEE_MEMBER_ROLES],
  owner: ["activities ownerId==test-admin", `bookingSlots date>=${day}`, "bookings who==owner ownerId==test-admin", "bookings who==visitor visitorId==test-admin", "horses ownerId==test-admin",
    "incomes ownerId==test-admin", "registrationRequests ownerId==test-admin", "services", "settings", "visitorAccounts visitorId==test-admin"],
  visitor: [`bookingSlots date>=${day}`, "bookings who==visitor visitorId==test-admin", "registrationRequests ownerId==test-admin", "visitorAccounts visitorId==test-admin", "visitorServices"],
};
BEFORE.viewer = BEFORE.owner;
test("بلا مفتاح محفوظ: كل نوع عضوية يشترك في ما كان يشترك فيه بالضبط، ومفاتيحه هي الافتراضي", async () => {
  for (const [role, expected] of Object.entries(BEFORE)) for (const primary of role === "admin" ? [true, false] : [undefined]) {
    const h = await enter(as(role, { primary }), {}, role === "visitor" ? [OWN] : []);
    assert.deepEqual(h.feeds(), [...expected].sort(), role); assert.equal(h.latest().phase, "ready");
    const who = { role, primary };
    assert.deepEqual({ ...h.actor().switches }, Object.fromEntries(switchTable.SWITCH_KEYS.map((key) => [key, switchTable.switchDefault(key, switchTable.switchGroup(who))])), role);
    h.dispose();
  }
});
test("نائب توقفت عنه «الرواتب وصافي الشهر والتقارير»: مصروفاته وسنداته من الخادم، ولا يشترك في ما ترفضه القواعد، ولا يُطلب إقفال", async () => {
  const h = await enter(as("admin"), { [OWN]: { deputy: { financeReports: false } } });
  assert.deepEqual(h.feeds(), [...STAFF_FEEDS, "operationUpdates/ledger", "users"].sort());
  await h.fill();
  assert.equal(h.actor().dataReady, true);
  assert.deepEqual(h.calls.filter((c) => c.data.view).map((c) => [c.data.view, c.data.part]), [["employeeLedger", "all"]]);
  assert.equal(h.calls.some((c) => c.name === "operate"), false);
  await h.api.loadStaffMonth("2026-11");
  assert.equal(h.calls.at(-1)!.data.view, "employeeMonth"); h.dispose();
  // مالك الإسطبل لا يتأثر بمفتاح نائبه.
  const owner = await enter(as("admin", { primary: true }), { [OWN]: { deputy: { financeReports: false } } });
  assert.ok(owner.feeds().includes("incomes")); owner.dispose();
});
test("«سجل العمليات» متوقف: يبقى كشف الخيل المنقول وحده لكل من يقرأ السجل (P-033)", async () => {
  const only = "action==horse.transfer.account", off = (group: string) => ({ [OWN]: { [group]: { activityLog: false } } });
  for (const [role, group, feed] of [["owner", "owner", "activities ownerId==test-admin " + only], ["viewer", "owner", "activities ownerId==test-admin " + only], ["employee", "employee", "activities " + only], ["admin", "deputy", "activities " + only]]) {
    const h = await enter(as(role), off(group)); assert.ok(h.feeds().includes(feed), role + ": " + h.feeds().join("، ")); h.dispose();
  }
});
test("موظف شُغّلت له «إدارة الأعضاء والموظفين» يقرأ العضويات كلها", async () => {
  const h = await enter(as("employee"), { [OWN]: { employee: { membersManage: true } } }); assert.ok(h.feeds().includes("users")); h.dispose();
});
test("مفتاح زر يتغيّر والجهاز مفتوح: يصل للأزرار بلا إعادة دخول، ثم يرجع", async () => {
  const h = await enter(as("employee")); await h.fill();
  const calls = h.calls.length, before = h.outputs.length;
  await h.setSwitches(OWN, { employee: { paymentsRecord: false } });
  assert.equal(h.actor().switches.paymentsRecord, false); assert.equal(h.actor().dataReady, true); assert.ok(h.outputs.length > before);
  await h.setSwitches(GENERAL, { primary: { expensesRecord: false } });
  assert.equal(h.actor().switches.expensesRecord, false, "العام يصل كذلك");
  await h.setSwitches(OWN, {}); assert.equal(h.actor().switches.paymentsRecord, true);
  assert.equal(h.calls.length, calls, "بلا تحقق جديد من العضوية"); h.dispose();
});
test("مفتاح قراءة يتغيّر والجهاز مفتوح: يعيد الدخول باشتراكاته الجديدة، ولا أحد يخرج", async () => {
  const h = await enter(as("admin")); await h.fill();
  await h.setSwitches(OWN, { deputy: { financeReports: false } }); h.deliverMemberships(); await flush(); h.deliverProfile(as("admin")); await flush();
  assert.equal(h.feeds().includes("incomes"), false); await h.fill();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.actor().dataReady, true); assert.equal(h.signOuts(), 0); h.dispose();
});
test("القواعد تقطع القراءة قبل وصول المفتاح: يعيد الدخول مرة، ولا يُقفل الحساب. ورفض ثانٍ قبل اكتمال البيانات رفض حقيقي", async () => {
  const h = await enter(as("admin")); await h.fill();
  await h.setSwitches(OWN, { deputy: { financeReports: false } }, false);
  const cut = (name: string) => { h.subscriptions.find((s) => s.active && s.path === `stables/${STABLE}/${name}`)!.error!({ code: "permission-denied", message: "x" }); return flush(); };
  const again = async () => { h.deliverMemberships(); await flush(); h.deliverProfile(as("admin")); await flush(); };
  await cut("incomes"); assert.notEqual(h.latest().phase, "blocked"); await again(); await h.fill();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.actor().dataReady, true); assert.equal(h.actor().switches.financeReports, false);
  await cut("activities"); await again(); assert.equal(h.latest().phase, "ready");
  await cut("activities"); assert.equal(h.latest().phase, "blocked"); h.dispose();
});
test("إيقافان متتابعان يقطعان القراءة قبل وصول المفتاح: الحساب يبقى مفتوحًا بالمفاتيح الأخيرة", async () => {
  const h = await enter(as("admin")); await h.fill();
  const cut = (name: string) => { h.subscriptions.find((s) => s.active && s.path === `stables/${STABLE}/${name}`)!.error!({ code: "permission-denied", message: "x" }); return flush(); };
  const again = async () => { h.deliverMemberships(); await flush(); h.deliverProfile(as("admin")); await flush(); };
  await h.setSwitches(OWN, { deputy: { financeReports: false } }, false); await cut("incomes"); await again();
  await h.setSwitches(OWN, { deputy: { financeReports: false, activityLog: false } }, false); await cut("activities");
  assert.notEqual(h.latest().phase, "blocked"); await again(); await h.fill();
  assert.equal(h.latest().phase, "ready"); assert.equal(h.actor().dataReady, true); assert.equal(h.actor().switches.activityLog, false); h.dispose();
});
