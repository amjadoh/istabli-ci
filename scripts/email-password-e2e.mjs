// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// إسطبلي: الدخول بالبريد وكلمة المرور على التطبيق الحقيقي ومحاكي Firebase الحقيقي (الدخول، القواعد، وظائف الخادم).
// يُشغَّل داخل emulators:exec بعد ui-e2e (scripts/test-all.mjs)، أو وحده:
//   EMULATOR_CONFIG=../firebase.ui.json firebase emulators:exec --config firebase.ui.json --project demo-stables \
//     --only auth,firestore,functions "node scripts/email-password-e2e.mjs"
// ما يفحصه:
//   • إنشاء حساب من شاشة الدخول ← شاشة «أكّد بريدك الإلكتروني» ← التأكيد برمز المحاكي ← «تحققت من بريدي» ← إنشاء إسطبل.
//   • حساب لم يؤكَّد بريده: يرفضه الخادم الحقيقي (وظائف مستدعاة) وترفضه قواعد قاعدة البيانات، والتطبيق لا يرسل له طلباً.
//   • الخروج والدخول من جديد بكلمة المرور، كلمة مرور خطأ، و«نسيت كلمة المرور؟» برسالة واحدة ورمز لا يصدر إلا لبريد مسجَّل.
//   • زوايا الاستيلاء على الحساب: التسجيل ببريد الغير، دخول صاحب البريد بـGoogle بعده، عضو أضافه المدير ببريده،
//     وإعادة تعيين كلمة المرور التي تؤكد البريد.
// إسطبلي: متصفح واحد على منافذ الاختبار المحلية، والوسيط على المنفذ 24711.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { root } from "./env.mjs";
import { startProxy } from "./serve.mjs";

// إسطبلي: يقبل الفحص إعدادي المحاكي المحليين فقط.
const CONFIG = process.env.EMULATOR_CONFIG === "../firebase.json" ? "firebase.json" : "firebase.ui.json";
const PROJECT = "demo-stables", PORT = 24711;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = resolve(root, process.env.UI_E2E_OUTPUT || ".qa-results/e2e");
const BRAND = JSON.parse(readFileSync(join(root, "brand.json"), "utf8")).name;
const emulators = JSON.parse(readFileSync(join(root, CONFIG), "utf8")).emulators;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || "", authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || "";
const localHost = (host, port) => ["127.0.0.1", "localhost", "[::1]"].some(name => host === `${name}:${port}`);
if (!localHost(firestoreHost, emulators.firestore.port) || !localHost(authHost, emulators.auth.port)) {
  console.error(`✗ يعمل هذا الفحص داخل emulators:exec --config ${CONFIG} فقط`);
  process.exit(1);
}
if (!existsSync(join(root, ".test-dist/index.html"))) { console.error("✗ ابنِ التطبيق أولاً: vite build --mode emulator --outDir .test-dist"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const AUTH = `http://127.0.0.1:${emulators.auth.port}`;

const backend = createRequire(join(root, "functions/package.json"));
process.env.GCLOUD_PROJECT ||= PROJECT;
const adminApp = backend("firebase-admin/app").initializeApp({ projectId: PROJECT }, "email-password-e2e");
const db = backend("firebase-admin/firestore").getFirestore(adminApp);
const adminAuth = backend("firebase-admin/auth").getAuth(adminApp);
const { launchBrowser } = createRequire(import.meta.url)("./ui-harness.cjs");
const { png: makePng, plain } = createRequire(import.meta.url)("./layers-ui-check.cjs");

const { initializeApp } = await import("firebase/app");
const clientAuth = await import("firebase/auth");
const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
const clientStore = await import("firebase/firestore");
let appCount = 0;
/** عميل مستقل (كجهاز آخر) يتصل بالمحاكي مباشرة بمكتبات Firebase نفسها التي يستعملها التطبيق. */
function client() {
  const app = initializeApp({ apiKey: "demo-key", projectId: PROJECT }, "email-password-e2e-client-" + ++appCount);
  const auth = clientAuth.getAuth(app);
  clientAuth.connectAuthEmulator(auth, AUTH, { disableWarnings: true });
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, "127.0.0.1", emulators.functions.port);
  const store = clientStore.initializeFirestore(app, { experimentalForceLongPolling: true });
  clientStore.connectFirestoreEmulator(store, "127.0.0.1", emulators.firestore.port);
  return {
    auth, store,
    call: (name, data) => httpsCallable(functions, name)(data).then((r) => r.data),
    register: (email, password) => clientAuth.createUserWithEmailAndPassword(auth, email, password),
    signIn: (email, password) => clientAuth.signInWithEmailAndPassword(auth, email, password),
    google: (email, name) => clientAuth.signInWithCredential(auth, clientAuth.GoogleAuthProvider.credential(JSON.stringify({ sub: "g-" + email, email, email_verified: true, name }))),
    memberships: () => clientStore.getDocs(clientStore.collection(store, "users", auth.currentUser.uid, "memberships")),
    stableDoc: (id) => clientStore.getDoc(clientStore.doc(store, "stables", id)),
  };
}
const oobCodes = async (email, requestType) => ((await (await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()).oobCodes || [])
  .filter((code) => code.email === email && (!requestType || code.requestType === requestType));
/** كأن صاحب البريد فتح رابط التأكيد من بريده. */
async function openVerificationLink(email) {
  const codes = await oobCodes(email, "VERIFY_EMAIL");
  assert.ok(codes.length >= 1, `لا رابط تأكيد لـ${email}`);
  const response = await fetch(codes.at(-1).oobLink);
  assert.equal(response.ok, true, "رابط التأكيد");
}
/** كأن صاحب البريد فتح رابط إعادة التعيين من بريده وكتب كلمة مرور جديدة. */
async function resetWithLink(email, newPassword) {
  const codes = await oobCodes(email, "PASSWORD_RESET");
  assert.ok(codes.length >= 1, `لا رابط إعادة تعيين لـ${email}`);
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-key`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ oobCode: codes.at(-1).oobCode, newPassword }),
  });
  assert.equal(response.ok, true, "إعادة تعيين كلمة المرور");
}
async function refused(run, pattern, codes, label) {
  let error;
  try { await run(); } catch (e) { error = e; }
  assert.ok(error, `${label}: كان يجب أن يُرفض`);
  if (pattern) assert.match(String(error.message), pattern, `${label}: «${error.message}»`);
  assert.ok([codes].flat().includes(error.code), `${label}: رمز الرفض ${error.code}`);
  return error;
}
const results = [], notes = [];
async function step(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`PASS ${name}`); return true; }
  catch (e) {
    const detail = String(e?.message || e).split("\n").filter(Boolean).slice(0, 4).join(" / ").slice(0, 700);
    results.push({ name, ok: false, detail }); console.log(`FAIL ${name}: ${detail}`);
    await page?.screenshot({ path: join(OUT, `email-password-FAIL-${results.length}.png`) }).catch(() => {});
    return false;
  }
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function eventually(check, timeout = 20000) {
  for (const started = Date.now(); ;) {
    try { return await check(); } catch (e) { if (Date.now() - started > timeout) throw e; await sleep(400); }
  }
}
const watchdog = setTimeout(() => { console.error("FAIL email-password-e2e: تجاوز الفحص ١٥ دقيقة"); process.exit(1); }, 15 * 60 * 1000);
watchdog.unref();

const run = Date.now().toString(36);
const NAME = "سارة العتيبي", EMAIL = `sara-${run}@pw.example.test`, PASSWORD = "Horse-stable-2026", NEW_PASSWORD = "Fresh-stable-2027", STABLE_NAME = `مربط كلمة المرور ${run}`;
const proxy = await startProxy({ port: PORT, config: CONFIG, password: "", app: ".test-dist" });
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ar-SA", timezoneId: "Asia/Riyadh" });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const pageErrors = [], serverRequests = [];
page.on("pageerror", (e) => pageErrors.push(e.message));
// كل طلب من التطبيق إلى وظائف الخادم أو قاعدة البيانات (لا يدخل فيها محاكي الدخول).
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith(`/${PROJECT}/us-central1/`) || path.startsWith("/google.firestore.v1.Firestore/") || path.startsWith(`/v1/projects/${PROJECT}/databases/`)) serverRequests.push(path);
});
const shot = (name) => page.screenshot({ path: join(OUT, `email-password-${name}.png`) }).catch(() => {});
const dismissIntro = async () => {
  for (let i = 0, quiet = 0; i < 30 && quiet < 3; i++) {
    const release = page.getByRole("dialog", { name: /^ما الجديد في/ }), skip = page.locator(".tour-skip");
    if (await skip.isVisible()) { await skip.click(); quiet = 0; }
    else if (await release.isVisible()) { await release.getByRole("button", {name:/^(إغلاق|رجوع)$/}).click(); quiet = 0; }
    else quiet++;
    await sleep(350);
  }
};
const openSignIn = async () => {
  await page.goto(BASE + "/");
  // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
  const enter = page.locator(".header-login");
  await enter.waitFor({ timeout: 60000 });
  await dismissIntro();
  await enter.click();
  const dialog = page.getByRole("dialog", { name: `أهلًا بك في ${BRAND}`, exact: true });
  await dialog.getByLabel("البريد الإلكتروني", { exact: true }).waitFor();
  return dialog;
};
const verifyScreen = () => page.getByRole("main", { name: "تأكيد البريد الإلكتروني", exact: true });
const mainNav = () => page.getByRole("navigation", { name: "التنقل الرئيسي" });
let uid = "", stableId = "";

try {
  // ---------------- ١) إنشاء حساب من شاشة الدخول ← شاشة التأكيد ----------------
  const created = await step("sign-in screen offers email + password, create account, forgot password and Google; creating an account lands on the verify screen", async () => {
    const dialog = await openSignIn();
    for (const name of ["تسجيل الدخول", "إنشاء حساب جديد", "نسيت كلمة المرور؟", "تسجيل الدخول باستخدام Google"]) await dialog.getByRole("button", { name, exact: true }).waitFor();
    await dialog.getByRole("region", { name: "دخول تجريبي" }).waitFor(); // أزرار العرض التجريبي كما هي
    await shot("sign-in");
    await dialog.getByRole("button", { name: "إنشاء حساب جديد", exact: true }).click();
    const form = dialog.getByRole("form", { name: "إنشاء حساب جديد", exact: true });
    await form.getByLabel("الاسم", { exact: true }).fill(NAME);
    await form.getByLabel("البريد الإلكتروني", { exact: true }).fill(EMAIL);
    await form.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    serverRequests.length = 0;
    await form.getByRole("button", { name: "إنشاء الحساب", exact: true }).click();
    await verifyScreen().getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor({ timeout: 60000 });
    assert.match(plain(await verifyScreen().innerText()), new RegExp(EMAIL.replace(/[.+]/g, "\\$&")));
    await shot("verify-email");
    const account = await eventually(async () => { const user = await adminAuth.getUserByEmail(EMAIL); assert.equal(user.displayName, NAME); return user; });
    uid = account.uid;
    assert.equal(account.emailVerified, false);
    assert.deepEqual(account.providerData.map((p) => p.providerId), ["password"]);
    await eventually(async () => assert.equal((await oobCodes(EMAIL, "VERIFY_EMAIL")).length, 1, "رابط تأكيد واحد أُرسل"));
  });
  if (!created) throw new Error("تعذر إنشاء الحساب؛ بقية الفحص يعتمد عليه");

  await step("unverified: the app shows nothing else and sends no request to the server or the database", async () => {
    await sleep(2500);
    assert.deepEqual(serverRequests, [], "طلبات للخادم قبل تأكيد البريد");
    assert.equal(await mainNav().count(), 0);
    assert.equal(await page.getByRole("main", { name: "إنشاء إسطبل" }).count(), 0);
    // إعادة فتح التطبيق: الجلسة محفوظة والبريد لم يؤكَّد، فتعود شاشة التأكيد نفسها بلا أي طلب.
    await page.goto(BASE + "/");
    await verifyScreen().getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor({ timeout: 60000 });
    await sleep(1500);
    assert.deepEqual(serverRequests, [], "طلبات للخادم بعد إعادة فتح التطبيق بحساب غير مؤكَّد");
    // وفي مسارات ما قبل الدخول كذلك. دليل الإسطبلات العام يُقرأ لأي أحد أثناء استعادة الجلسة (نسخة عامة بلا دخول)،
    // فالمطلوب هنا: لا طلب لوظائف الخادم باسم الحساب، وشاشة التأكيد هي ما يبقى.
    await page.goto(BASE + "/stables");
    await verifyScreen().getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor({ timeout: 60000 });
    await sleep(1500);
    assert.deepEqual(serverRequests.filter((path) => path.includes("/us-central1/")), [], "طلب لوظائف الخادم بحساب غير مؤكَّد");
    await page.goto(BASE + "/");
    await verifyScreen().getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor({ timeout: 60000 });
    serverRequests.length = 0;
    await verifyScreen().getByRole("button", { name: "تحققت من بريدي", exact: true }).click();
    await verifyScreen().getByRole("alert").filter({ hasText: "لم يتأكد بريدك بعد" }).waitFor();
    assert.deepEqual(serverRequests, []);
  });

  // ---------------- ٢) الخادم والقواعد يرفضان الحساب غير المؤكَّد (لا التطبيق وحده) ----------------
  const device = client();
  await step("unverified: real callables and Firestore rules refuse the account", async () => {
    await device.signIn(EMAIL, PASSWORD);
    assert.equal(device.auth.currentUser.uid, uid);
    const token = await device.auth.currentUser.getIdTokenResult();
    assert.deepEqual([token.signInProvider, token.claims.email_verified], ["password", false]);
    const before = (await db.collection("stables").get()).size;
    for (const [name, data] of [
      ["createStable", { requestId: "pw-unverified-0001", name: "إسطبل غير مؤكَّد", city: "الرياض" }],
      ["ensureProfile", { stableId: "stable_missing_1" }],
      ["operate", { stableId: "stable_missing_1", action: "owner.save", requestId: "pw-unverified-0002", data: { displayName: "مالك" } }],
      ["manageMember", { stableId: "stable_missing_1", action: "create", data: {} }],
      ["joinAsVisitor", { stableId: "stable_missing_1" }],
      ["inviteAccept", { token: "x".repeat(43) }],
      ["reportProblem", { text: "بلاغ من حساب غير مؤكَّد" }],
      ["platformAdmin", { action: "overview" }],
    ]) await refused(() => device.call(name, data), /أكّد بريدك الإلكتروني أولًا/, "functions/permission-denied", `${name} بحساب غير مؤكَّد`);
    assert.equal((await db.collection("stables").get()).size, before, "لم يُنشأ إسطبل");
    assert.equal((await db.collection("users").doc(uid).collection("memberships").get()).size, 0);
    await refused(() => device.memberships(), null, "permission-denied", "قراءة فهرس إسطبلاته بحساب غير مؤكَّد");
    await refused(() => device.stableDoc("stable_missing_1"), null, "permission-denied", "قراءة وثيقة إسطبل بحساب غير مؤكَّد");
  });

  // ---------------- ٣) التأكيد ثم المتابعة وإنشاء الإسطبل ----------------
  const entered = await step("after opening the emailed link, «تحققت من بريدي» continues to the stable gate and a stable is created", async () => {
    await openVerificationLink(EMAIL);
    assert.equal((await adminAuth.getUser(uid)).emailVerified, true);
    await verifyScreen().getByRole("button", { name: "تحققت من بريدي", exact: true }).click();
    const create = page.getByRole("main", { name: "إنشاء إسطبل", exact: true });
    await create.getByRole("heading", { name: "أنشئ إسطبلك", exact: true }).waitFor({ timeout: 60000 });
    await create.getByLabel("اسم الإسطبل").fill(STABLE_NAME);
    await create.getByLabel("المدينة", { exact: true }).fill("الرياض");
    await create.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: makePng(800, 600, [120, 60, 20]) });
    await create.locator(".stable-preview img").waitFor();
    await create.getByLabel("وصف الإسطبل وخدماته").fill("إيواء وتدريب ودروس ركوب للمبتدئين");
    // إسطبلي (الجولة ٣٣، D-08): اسم حقل الرابط «رابط الموقع على الخريطة» (كان «رابط موقع الإسطبل على الخريطة»).
    await create.getByLabel("رابط الموقع على الخريطة").fill("https://www.google.com/maps?q=24.713600,46.675300");
    await create.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
    // إسطبلي: لصاحب الإسطبل شريط خاص، وننتظر زر الخيل حتى يكتمل دخوله.
    await mainNav().getByRole("button", { name: "الخيل", exact: true }).waitFor({ timeout: 60000 });
    await dismissIntro();
    await shot("stable-created");
    const made = await eventually(async () => { const docs = (await db.collection("stables").where("name", "==", STABLE_NAME).get()).docs; assert.equal(docs.length, 1); return docs[0]; });
    stableId = made.id;
    const member = (await db.doc(`stables/${stableId}/users/${uid}`).get()).data();
    assert.deepEqual([member.role, member.primary, member.membershipApproved, member.email, member.displayName], ["admin", true, true, EMAIL, NAME]);
    assert.ok(serverRequests.some((path) => path.endsWith("/createStable")), "الإسطبل أُنشئ من وظيفة الخادم الحقيقية");
  });

  await step("the other device needs a refreshed token after verification, then the same server and rules accept it", async () => {
    // الرمز القديم بلا علامة التأكيد ما زال مرفوضاً؛ بعد تجديده يُقبل (ولهذا يجدّد التطبيق رمزه عند «تحققت من بريدي»).
    await refused(() => device.call("ensureProfile", { stableId }), /أكّد بريدك الإلكتروني أولًا/, "functions/permission-denied", "رمز قديم بعد التأكيد");
    await device.auth.currentUser.getIdToken(true);
    await device.call("ensureProfile", { stableId });
    assert.deepEqual((await device.memberships()).docs.map((d) => d.id), [stableId]);
    assert.equal((await device.stableDoc(stableId)).data().name, STABLE_NAME);
  });

  // ---------------- ٤) الخروج والدخول من جديد، كلمة مرور خطأ، نسيت كلمة المرور ----------------
  if (entered) await step("signs out, a wrong password is refused in Arabic, and the right one opens the stable without the verify screen", async () => {
    await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
    await page.getByRole("button", { name: "تسجيل الخروج", exact: true }).click();
    await page.locator(".header-login").waitFor({ timeout: 60000 });
    const dialog = await openSignIn();
    await dialog.getByLabel("البريد الإلكتروني", { exact: true }).fill(EMAIL);
    await dialog.getByLabel("كلمة المرور", { exact: true }).fill("not-the-password");
    await dialog.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await dialog.getByRole("alert").filter({ hasText: "البريد الإلكتروني أو كلمة المرور غير صحيحة" }).waitFor();
    await dialog.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await dialog.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    // إسطبلي: لصاحب الإسطبل شريط خاص، وننتظر زر الخيل حتى يكتمل دخوله.
    await mainNav().getByRole("button", { name: "الخيل", exact: true }).waitFor({ timeout: 60000 });
    assert.equal(await verifyScreen().count(), 0);
    await dismissIntro();
    await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
    await page.getByRole("button", { name: "تسجيل الخروج", exact: true }).click();
    await page.locator(".header-login").waitFor({ timeout: 60000 });
  });

  await step("forgot password: one neutral answer; a link is issued only for a registered address; the new password replaces the old one", async () => {
    const dialog = await openSignIn();
    await dialog.getByRole("button", { name: "نسيت كلمة المرور؟", exact: true }).click();
    const form = dialog.getByRole("form", { name: "إعادة تعيين كلمة المرور", exact: true });
    const unknown = `nobody-${run}@pw.example.test`, answers = [];
    for (const address of [unknown, EMAIL]) {
      await form.getByLabel("البريد الإلكتروني", { exact: true }).fill(address);
      await form.getByRole("button", { name: /^إرسال/ }).click();
      await form.getByRole("status").waitFor();
      await eventually(async () => assert.equal(await form.getByRole("button", { name: /^إرسال/ }).isDisabled(), false));
      answers.push(plain(await form.getByRole("status").innerText()).trim());
      assert.equal(await form.getByRole("alert").count(), 0, `لا رسالة خطأ لـ${address}`);
    }
    assert.equal(answers[0], answers[1], "الرد نفسه لبريد مسجَّل وغير مسجَّل");
    assert.match(answers[0], /^إن كان لهذا البريد حساب/);
    await shot("reset-sent");
    assert.equal((await oobCodes(unknown)).length, 0, "لا رابط لبريد غير مسجَّل");
    await eventually(async () => assert.equal((await oobCodes(EMAIL, "PASSWORD_RESET")).length, 1));
    await resetWithLink(EMAIL, NEW_PASSWORD);
    const fresh = client();
    await refused(() => fresh.signIn(EMAIL, PASSWORD), null, ["auth/wrong-password", "auth/invalid-credential", "auth/invalid-login-credentials"], "كلمة المرور القديمة بعد إعادة التعيين");
    await fresh.signIn(EMAIL, NEW_PASSWORD);
    await fresh.call("ensureProfile", { stableId });
    // الجلسة التي سبقت إعادة التعيين (الجهاز الآخر) يرفضها الخادم ولو لم تنتهِ ساعة رمزها.
    await sleep(1100);
    await refused(() => device.call("ensureProfile", { stableId }), /انتهت جلسة الدخول/, "functions/unauthenticated", "جلسة سبقت إعادة تعيين كلمة المرور");
  });

  // ---------------- ٥) زوايا الاستيلاء على الحساب ----------------
  const manager = client();
  await manager.signIn(EMAIL, NEW_PASSWORD);
  const VICTIM = `victim-${run}@pw.example.test`, INVITED = `invited-${run}@pw.example.test`;
  await step("takeover (a)+(d): registering someone else's address gives nothing, even after the manager adds that address as a member", async () => {
    const attacker = client();
    const attackerUid = (await attacker.register(VICTIM, "attacker-pass-1")).user.uid;
    // المدير يضيف صاحب البريد عضواً: العضوية تُربط بالحساب الموجود لهذا البريد (الذي سجّله المهاجم ولم يؤكده).
    await manager.call("manageMember", { stableId, action: "create", data: { email: VICTIM, role: "employee", displayName: "عضو الفريق", phoneNumber: "0500000001" } });
    assert.equal((await db.doc(`stables/${stableId}/users/${attackerUid}`).get()).data().membershipApproved, true);
    await attacker.auth.currentUser.getIdToken(true);
    for (const [name, data] of [["ensureProfile", { stableId }], ["operate", { stableId, action: "owner.save", requestId: "pw-attacker-0001", data: { displayName: "مالك" } }], ["createStable", { requestId: "pw-attacker-0002", name: "إسطبل المهاجم", city: "الرياض" }]])
      await refused(() => attacker.call(name, data), /أكّد بريدك الإلكتروني أولًا/, "functions/permission-denied", `المهاجم ${name}`);
    await refused(() => attacker.memberships(), null, "permission-denied", "المهاجم يقرأ فهرس العضويات");
    await refused(() => attacker.stableDoc(stableId), null, "permission-denied", "المهاجم يقرأ الإسطبل");
    await refused(() => clientStore.getDocs(clientStore.collection(attacker.store, "stables", stableId, "horses")), null, "permission-denied", "المهاجم يستعرض الخيل");

    // (ب) صاحب البريد يدخل بحساب Google: الحساب نفسه، البريد مؤكَّد، وكلمة مرور المهاجم حُذفت.
    await sleep(1100);
    const owner = client();
    const ownerUser = (await owner.google(VICTIM, "صاحب البريد")).user;
    assert.equal(ownerUser.uid, attackerUid, "Firebase يربط Google بالحساب القائم لهذا البريد");
    const record = await adminAuth.getUser(attackerUid);
    assert.equal(record.emailVerified, true);
    assert.deepEqual(record.providerData.map((p) => p.providerId), ["google.com"], "كلمة المرور غير المؤكَّدة حُذفت");
    await owner.call("ensureProfile", { stableId });
    assert.deepEqual((await owner.memberships()).docs.map((d) => d.id), [stableId]);
    // كلمة مرور المهاجم لم تعد تدخل.
    await refused(() => client().signIn(VICTIM, "attacker-pass-1"), null, ["auth/wrong-password", "auth/invalid-credential", "auth/invalid-login-credentials"], "كلمة مرور المهاجم بعد دخول صاحب البريد");
    // وجلسة المهاجم القديمة: إن جدّد رمزها (المحاكي لا يُبطل التجديد كما يفعل Firebase الحقيقي) يرفضها الخادم.
    let refreshed = true;
    try { await attacker.auth.currentUser.getIdToken(true); } catch { refreshed = false; }
    notes.push(`جلسة كلمة المرور القديمة بعد دخول صاحب البريد بـGoogle: ${refreshed ? "المحاكي جدّد رمزها" : "تعذر تجديد رمزها"}`);
    if (refreshed) {
      const stale = await attacker.auth.currentUser.getIdTokenResult();
      notes.push(`الرمز المجدَّد: الطريقة ${stale.signInProvider}، البريد مؤكَّد: ${stale.claims.email_verified}`);
    }
    for (const [name, data] of [["ensureProfile", { stableId }], ["operate", { stableId, action: "owner.save", requestId: "pw-attacker-0003", data: { displayName: "مالك" } }]])
      await refused(() => attacker.call(name, data), /انتهت جلسة الدخول|بحساب بريده مؤكَّد|أكّد بريدك الإلكتروني أولًا/, ["functions/unauthenticated", "functions/permission-denied"], `جلسة المهاجم القديمة ${name}`);
    assert.equal((await db.collection(`stables/${stableId}/owners`).get()).size, 0, "لم ينفَّذ للمهاجم أي أمر");
  });

  await step("takeover (d)+(e): a member added by email sets a password through the emailed reset link, which also verifies the address", async () => {
    // المدير يضيف بريداً لا حساب له: الخادم ينشئ حساباً بلا طريقة دخول وبريد غير مؤكَّد.
    await manager.call("manageMember", { stableId, action: "create", data: { email: INVITED, role: "viewer", displayName: "عضو مدعو", phoneNumber: "0500000002" } });
    const bare = await adminAuth.getUserByEmail(INVITED);
    assert.deepEqual([bare.emailVerified, bare.providerData.length], [false, 0]);
    // لا يستطيع أحد «إنشاء حساب» بهذا البريد ليأخذ العضوية: البريد مسجَّل.
    await refused(() => client().register(INVITED, "someone-else-1"), null, "auth/email-already-in-use", "إنشاء حساب ببريد عضو مدعو");
    // صاحب البريد يطلب «نسيت كلمة المرور؟»: الرابط يصل إلى بريده هو، وفتحه يثبت ملكية البريد فيتأكد.
    const member = client();
    await clientAuth.sendPasswordResetEmail(member.auth, INVITED);
    await resetWithLink(INVITED, "member-pass-2026");
    await member.signIn(INVITED, "member-pass-2026");
    assert.equal(member.auth.currentUser.uid, bare.uid);
    assert.equal((await adminAuth.getUser(bare.uid)).emailVerified, true, "إعادة التعيين برابط البريد تؤكد البريد");
    await member.call("ensureProfile", { stableId });
    assert.deepEqual((await member.memberships()).docs.map((d) => [d.id, d.data().role]), [[stableId, "viewer"]]);
    // وله ما للمشاهد فقط: إدارة الأعضاء مرفوضة له.
    await refused(() => member.call("manageMember", { stableId, action: "create", data: { email: `x-${run}@pw.example.test`, role: "admin", displayName: "دخيل", phoneNumber: "0500000003" } }), null, ["functions/failed-precondition", "functions/permission-denied"], "المشاهد يضيف عضواً");
  });

  // إسطبلي: يكتمل الطلب عبر مشغّل قاعدة البيانات ثم يختفي حساب الدخول نفسه من المحاكي.
  await step("حذف الحساب من خدمة الدخول بعد إزالة عضويته",async () => {
    const member = client();
    const { user } = await member.signIn(INVITED,"member-pass-2026");
    assert.deepEqual(await member.call("deleteAccount",{confirmation:"حذف"}),{accepted:true});
    await eventually(async () => {
      await assert.rejects(adminAuth.getUser(user.uid), e => e.code === "auth/user-not-found");
      assert.equal((await db.doc("stables/"+stableId+"/users/"+user.uid).get()).exists,false);
      assert.equal((await db.doc("users/"+user.uid).get()).exists,false);
    },60000);
  });

  await step("no page errors during the whole email + password journey", async () => assert.deepEqual(pageErrors, []));
} catch (error) {
  results.push({ name: "email-password-e2e", ok: false, detail: String(error?.message || error) });
  console.log(`FAIL ${String(error?.message || error)}`);
}

await browser.close().catch(() => {});
await new Promise((done) => proxy.close(done));
const failed = results.filter((r) => !r.ok);
for (const note of notes) console.log(`ملاحظة: ${note}`);
console.log(`\nemail-password-e2e: ${results.length - failed.length} PASS, ${failed.length} FAIL`);
for (const r of failed) console.log(`  ✗ ${r.name}: ${r.detail}`);
process.exit(failed.length ? 1 : 0);
