// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي: حُذفت النقطة من آخر العناوين بقرار أمجد (ui-fixes-queue البند ٢)، فالفحوص تنتظر العنوان بلا نقطة. وعنوان صفحة «حسابي» صار «حسابي» بدل «المزيد» ليطابق اسم الزر.
// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// فحص شامل للتطبيق الحقيقي على محاكي Firebase الحقيقي، بالحسابات الأربعة من أزرار الدخول التجريبي.
// بخلاف فحوص scripts/*-check.cjs (بيانات ثابتة داخل المتصفح)، هنا كل عملية تمر من وظائف الخادم وقواعد
// قاعدة البيانات الحقيقية، وكل نتيجة يُتحقق منها في قاعدة البيانات مباشرة (firebase-admin على المحاكي فقط).
// يُشغَّل داخل emulators:exec بعد تجهيز بيانات العرض (كما في scripts/test-all.mjs):
//   EMULATOR_CONFIG=../firebase.ui.json firebase emulators:exec --config firebase.ui.json --project demo-stables \
//     --only auth,firestore,functions "tsx scripts/seed.ts && node scripts/ui-e2e.mjs"
// يحتاج نسخة التطبيق المبنية للمحاكي في .test-dist، ويحفظ لقطة لكل خطوة في UI_E2E_OUTPUT (الافتراضي .qa-results/e2e).
// متصفح واحد وسياق واحد في كل مرة. يستعمل الوسيط المنفذ 24710، ومنافذ الخدمات من إعداد الاختبار المختار.
// إسطبلي (عزل الإسطبلات): بيانات العرض داخل إسطبل «إسطبل الريان» (stables/{معرّفه}/)، وآخر قسم ينشئ إسطبلاً ثانياً
// بحساب تجريبي آخر ويتأكد أن التبديل بين الإسطبلين لا يُظهر في أحدهما شيئاً من الآخر.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { root } from "./env.mjs";
import { startProxy } from "./serve.mjs";
import { consoleGuard, RECONNECT_LIMIT } from "./console-errors.mjs";

// إسطبلي: يقبل الفحص إعدادي المحاكي المحليين فقط.
const CONFIG = process.env.EMULATOR_CONFIG === "../firebase.json" ? "firebase.json" : "firebase.ui.json";
const PORT = 24710;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = resolve(root, process.env.UI_E2E_OUTPUT || ".qa-results/e2e");
const BRAND = JSON.parse(readFileSync(join(root, "brand.json"), "utf8")).name;
const consoleErrors = consoleGuard();

// لا تحقق إلا على محاكي هذا الإعداد: firebase-admin بلا محاكي قد يصل لمشروع حقيقي.
const emulators = JSON.parse(readFileSync(join(root, CONFIG), "utf8")).emulators;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || "";
if (!["127.0.0.1", "localhost", "[::1]"].some(host => firestoreHost === `${host}:${emulators.firestore.port}`)) {
  console.error(`✗ يعمل هذا الفحص داخل emulators:exec --config ${CONFIG} فقط (FIRESTORE_EMULATOR_HOST=${firestoreHost || "غير مضبوط"})`);
  process.exit(1);
}
if (!existsSync(join(root, ".test-dist/index.html"))) {
  console.error("✗ ابنِ التطبيق أولاً: vite build --mode emulator --outDir .test-dist");
  process.exit(1);
}
const backend = createRequire(join(root, "functions/package.json"));
process.env.GCLOUD_PROJECT ||= "demo-stables";
const adminApp = backend("firebase-admin/app").initializeApp({ projectId: "demo-stables" }, "ui-e2e");
const db = backend("firebase-admin/firestore").getFirestore(adminApp);
const { launchBrowser } = createRequire(import.meta.url)("./ui-harness.cjs");
// إسطبلي (المرحلة ٣): صورة PNG حقيقية تُبنى في الذاكرة لفحص رفع الشعار، ونص بلا رموز عزل الاتجاه.
const { png: makePng, plain } = createRequire(import.meta.url)("./layers-ui-check.cjs");
const flat = (text) => plain(text).replace(/\s+/g, " ").trim();
const { createHash } = await import("node:crypto");

// ---------- الوقت بتوقيت السعودية (نفس قواعد التطبيق: UTC+3 بلا توقيت صيفي) ----------
const H = 3600_000;
const riyadhDay = (ms = Date.now()) => new Date(ms + 3 * H).toISOString().slice(0, 10);
/** التاريخ كما تعرضه الشاشة: «27/12/2026» (العطل 74)، معزول الاتجاه (U+2066…U+2069). */
const shownDate = (day) => "\u2066" + day.split("-").reverse().join("/") + "\u2069";
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const slotStart = (date, time) => Date.parse(`${date}T${time}:00+03:00`);
const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const dayLabel = (key) => {
  const d = new Date(`${key}T12:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const day = (n) => addDays(riyadhDay(), n);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exact = (s) => new RegExp(`^\\s*${escapeRe(s)}\\s*$`);
const startsWith = (s) => new RegExp(`^\\s*${escapeRe(s)}`);
// إسطبلي (الجولة ٣٢، E-16، `services-ui.tsx` صار money = displayAmount): مبالغ الخدمات والحجوزات بمنزلتين ومعزولة الاتجاه
// («⁦60.00⁩ ر.س»، كان «60 ر.س»؛ والمسافة قبل «ر.س» قد تكون غير منكسرة). نمط المبلغ بمنزلتيه وعلامتي العزل الاختياريتين؛ before وafter نص حرفي حوله.
const sarRe = (n, before = "", after = "") => new RegExp(`${escapeRe(before)}⁦?${escapeRe(
  Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}⁩?[ \u00a0]ر\\.س${escapeRe(after)}`);

// ---------- النتائج واللقطات ----------
const results = [], notes = [];
const note = (text) => { notes.push(text); console.log(`NOTE ${text}`); };
let shotNo = 0;
async function shot(s, name) {
  if (!s?.page || s.page.isClosed()) return;
  const file = join(OUT, `${String(++shotNo).padStart(3, "0")}-${s.role}-${name}.png`);
  await s.page.screenshot({ path: file }).catch((e) => note(`لقطة ${name} لم تُحفظ: ${e.message}`));
}
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "step";
/** خطوة واحدة: PASS أو FAIL، وتفشل أيضاً إن ظهر في المتصفح خطأ صفحة أو رفض صلاحية أثناءها. */
async function step(name, s, fn) {
  const mark = s ? s.log.errors.length : 0;
  let timer;
  try {
    // خطوة تعلق لا توقف الفحص كله: تفشل بعد خمس دقائق ويكمل ما بعدها.
    await Promise.race([fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error("علقت الخطوة أكثر من 5 دقائق")), 300_000); })]);
    const fresh = s ? s.log.errors.slice(mark) : [];
    if (fresh.length) throw new Error(`أخطاء في المتصفح: ${fresh.join(" | ")}`);
    results.push({ name, ok: true });
    console.log(`PASS ${name}`);
    return true;
  } catch (e) {
    const detail = String(e?.message || e).split("\n").filter(Boolean).slice(0, 3).join(" / ").slice(0, 600);
    results.push({ name, ok: false, detail });
    console.log(`FAIL ${name}: ${detail}`);
    await shot(s, `FAIL-${slug(name)}`);
    // نافذة بقيت مفتوحة من خطوة فشلت كانت تُفشل كل ما بعدها: نبدأ التالية من شاشة نظيفة.
    if (s?.page) await s.page.reload({ timeout: 30_000 }).catch(() => {});
    return false;
  } finally { clearTimeout(timer); }
}

// ---------- قراءة سجلات المحاكي للمطابقة ----------
// كل مسارات التحقق داخل إسطبل العرض؛ STABLE يُعرف بعد قراءة بيانات العرض.
let STABLE = "";
const inStable = (path) => `stables/${STABLE}/${path}`;
const docData = async (path) => { const snap = await db.doc(inStable(path)).get(); return snap.exists ? snap.data() : undefined; };
async function find(collection, filters) {
  let q = db.collection(inStable(collection));
  for (const [field, value] of Object.entries(filters)) q = q.where(field, "==", value);
  return (await q.get()).docs.map((d) => ({ id: d.id, ...d.data() }));
}
async function one(collection, filters) {
  const rows = await find(collection, filters);
  assert.equal(rows.length, 1, `${collection} ${JSON.stringify(filters)}: ${rows.length} سجل`);
  return rows[0];
}
const slotCount = async (serviceId, date, time) =>
  Number((await docData(`bookingSlots/${serviceId}_${date}`))?.counts?.[time] || 0);
/** الخادم يكتب داخل معاملة قبل أن يرد، لكن نعيد المحاولة قليلاً تحسباً لتأخر الشاشة عن الرد. */
async function eventually(fn, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    try { return await fn(); } catch (e) { if (Date.now() > end) throw e; await sleep(300); }
  }
}

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });
const namedCard = (page, name) => page.locator("section.card").filter({ has: page.getByRole("heading", { name, exact: true }) });
async function submitForm(form, label = "حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */) {
  await button(form, label).click();
  await form.waitFor({ state: "hidden" });
}
/** إسطبلي (العطل 52، D-131): تغيير نوع العضوية يسأل قبل الحفظ: «حفظ» ثم «نعم، احفظ». */
async function submitTypeChange(form) {
  await button(form, "حفظ").click();
  await form.getByRole("alertdialog").filter({ hasText: "تغيير نوع عضوية" }).waitFor();
  await submitForm(form, "نعم، احفظ");
}
async function openHorse(page) {
  await tab(page, "الخيل");
  await page.locator(".horse-card").filter({ has: page.getByRole("heading", { name: "نجمة الصحراء", exact: true }) }).click();
  return dialog(page, "نجمة الصحراء");
}
async function displayedAmount(locator) {
  const value = plain(await locator.innerText()).trim().match(/^(-?[\d,]+(?:\.\d+)?)(?:\s|$)/);
  assert.ok(value, "لم يظهر مبلغ رقمي");
  return Number(value[1].replaceAll(",", ""));
}
// عميل مستقل بنفس الجلسة قبل التعطيل وبعده، أو بهوية الموظف لفحص الرفض الزمني.
async function withOperator(sub, email, fn) {
  const { initializeApp, deleteApp } = await import("firebase/app");
  const { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } = await import("firebase/auth");
  const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
  const app = initializeApp({ projectId: "demo-stables", apiKey: "demo-key" }, `round-three-${sub}`);
  try {
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
    const server = getFunctions(app);
    connectFunctionsEmulator(server, "127.0.0.1", emulators.functions.port);
    const token = GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true }));
    const { user } = await signInWithCredential(auth, token);
    await fn(user.uid, command => httpsCallable(server, "operate")({ ...command, stableId: STABLE }), (name, data) => httpsCallable(server, name)({ ...data, stableId: STABLE }));
  } finally {
    await deleteApp(app);
  }
}

// ---------- الصفحات المتوقعة ----------
// إسطبلي: الخدمات والمالية والدليل في الشريط، وتظهر طلبات المالك من «خيلي».
const TABS = {
  // إسطبلي (الجولة ٢٥): توحيد المسميات: عنوان الصفحة باسم زرها في الشريط (الرئيسية، المالية)، وزر القائمة «حسابي»، وزر الشريط للضيف «تسجيل الدخول».
  "الرئيسية": ["dashboard", "الرئيسية"],
  "الخيل": ["horses", "الخيل"],
  "خيلي": ["my-horses", "خيلي"],
  "المخزون": ["inventory", "المخزون"],
  "المالية": ["finance", "المالية"],
  "دليل الإسطبلات": ["directory", "دليل الإسطبلات"],
  "حسابي": ["my-account", "حسابي"],
  "الخدمات والحجوزات": ["services", "الخدمات والحجوزات"],
  "حجوزاتي": ["my-bookings", "حجوزاتي"],
};
// إسطبلي: نفتح كل عنصر من قائمة الحساب ونتحقق من عنوان الوجهة أو نافذتها.
const MENU = {
  "تبديل المستخدم (مؤقت)": ["user-preview", { dialog: "تبديل المستخدم" }],
  "التعليمات": ["help", { dialog: "التعليمات" }],
  "جولة في التطبيق": ["tour", { tour: true }],
  "سجل الملاك": ["owners", { h1: "سجل الملاك" }],
  "الطلبات": ["registration-requests", { h1: "الطلبات" }],
  "إرسال إشعار للأعضاء": ["compose", { h2: "الإشعارات" }],
  // إسطبلي (الجولة ٣٢، C-07، الصف 183): اسم واحد «إرسال بلاغ أو ملاحظة».
  "إرسال بلاغ أو ملاحظة": ["report", { dialog: "إرسال بلاغ أو ملاحظة" }],
  "دليل الإسطبلات": ["directory", { h1: "دليل الإسطبلات" }],
  // إسطبلي: اسم واحد للقسم في القائمة والتعليمات والرسائل.
  "الأعضاء": ["members", { h1: "الأعضاء" }],
  "صندوق البلاغات": ["app-reports", { dialog: "صندوق البلاغات" }],
  // صفحة الإشعارات بلا عنوان h1؛ نتحقق من قسم «الإشعارات».
  "الإشعارات": ["notifications", { h2: "الإشعارات" }],
  "سجل العمليات": ["activity", { h1: "سجل العمليات" }],
  "حسابي": ["settings", { h1: "حسابي" }],
  // يظهر لمن له أكثر من إسطبل فقط، ويفتح شاشة «اختر الإسطبل».
  "تبديل الإسطبل": ["switch-stable", {}],
};

// ---------- أدوات الشاشة ----------
const mainNav = (page) => page.getByRole("navigation", { name: "التنقل الرئيسي" });
async function guestNav(page) {
  assert.deepEqual(await mainNav(page).getByRole("button").allInnerTexts(), ["الرئيسية", "دليل الإسطبلات", "تسجيل الدخول"]); // إسطبلي (الجولة ٣٣، D-11): زر الضيف الأول «الرئيسية» (كان «الترحيب»)
}
const heading = (page, text) => page.locator("main h1", { hasText: exact(text) }).first().waitFor();
// إسطبلي (مراجعة Claude، ٢٨ نوفمبر): نص لا يُقرأ لأن لونه مثل خلفيته (اليوم المختار في الحجز، وتبويب «الوارد» في لوحة المنصة).
// يُفحص كل تبويب وكل صفحة من القائمة: أي نص ظاهر تباينه مع خلفيته أقل من ٢ يُفشل الفحص.
async function assertReadable(page, where) {
  const bad = await page.evaluate(() => {
    const rgb = (s) => (s.match(/[0-9.]+/g) || []).map(Number);
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c; const g = (getComputedStyle(e).backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(rgb).filter((x) => x[3] === undefined || x[3] === 1).pop(); if (g) return g; } return [0, 0, 0]; }; // إسطبلي (T-155): رأس الصفحة لونه تدرّج مصمت، فيُقرأ منه
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el); if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
      const a = lum(rgb(cs.color)), b = lum(bgOf(el));
      if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 2) out.push(el.textContent.trim().slice(0, 40));
    }
    return out;
  });
  assert.deepEqual(bad, [], `نص لا يُقرأ في «${where}»: ${bad.join(" | ")}`);
}
async function tab(page, label) {
  await mainNav(page).getByRole("button", { name: label, exact: true }).click();
  // إسطبلي: خريطة التنقل الفعلية تميز رئيسية المالك من رئيسية الإدارة.
  const ownerHome = label === "الرئيسية" && await mainNav(page).getByRole("button", {name:"خيلي",exact:true}).count();
  // إسطبلي: تعرض الخدمات عنوانًا خاصًا بالزائر.
  const memberServices = label === "الخدمات والحجوزات" && !(await button(mainNav(page), "حجوزاتي").count());
  await heading(page, ownerHome ? "الرئيسية" : memberServices ? "الخدمات والحجوزات" : TABS[label][1]);
  await assertReadable(page, label);
}
async function openMenu(page) {
  // سرج (D-144): للدليل نفس رأس الصفحات، فقائمة الحساب تُفتح منه مباشرة.
  const menu = page.getByRole("navigation", { name: "المزيد وخيارات الحساب" });
  if (!(await menu.isVisible())) await page.getByRole("button", { name: /افتح المزيد$/ }).click();
  await menu.waitFor();
  return menu;
}
async function menuItem(page, label) {
  const menu = await openMenu(page);
  await menu.getByRole("button", { name: label, exact: true }).click();
  const expected = MENU[label]?.[1];
  if (expected?.h1) await heading(page, expected.h1);
  if (expected?.h1) await assertReadable(page, label);
}
const servicesTab = (page, name) =>
  page.getByRole("group", { name: "أقسام الخدمات" }).getByRole("button", { name: startsWith(name) }).click();
/**
 * يغلق «ما الجديد» ويتخطى الجولة (يظهران واحداً بعد الآخر). إن ظهرا معاً فالجولة فوق، فتُتخطى أولاً.
 * يعيد هل ظهرت الجولة، وهل فُتحت فوق «ما الجديد» (عيب: المقصود أن تأتي بعده).
 */
async function dismissIntro(page) {
  let quiet = 0, overlapped = false, tourSeen = false;
  for (let i = 0; i < 40 && quiet < 4; i++) {
    const release = page.getByRole("dialog", { name: /^ما الجديد في/ });
    const skip = page.locator(".tour-skip");
    const [releaseShown, tourShown] = [await release.isVisible(), await skip.isVisible()];
    if (releaseShown && tourShown) overlapped = true;
    if (tourShown) { tourSeen = true; await skip.click(); quiet = 0; }
    else if (releaseShown) { await release.getByRole("button", {name:/^(إغلاق|رجوع)$/}).click(); quiet = 0; }
    else quiet++;
    await sleep(400);
  }
  return { overlapped, tourSeen };
}
/** بعد فتح أي صفحة: لا تمرير أفقي، ولا رسالة خطأ ظاهرة، ثم لقطة. */
async function settled(s, name) {
  await sleep(700);
  const overflow = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `تمرير أفقي ${overflow}px`);
  const alerts = s.page.locator('[role="alert"]');
  const shown = [];
  for (let i = 0; i < (await alerts.count()); i++)
    if (await alerts.nth(i).isVisible()) shown.push((await alerts.nth(i).innerText()).trim());
  assert.deepEqual(shown, [], `رسالة خطأ ظاهرة: ${shown.join(" | ")}`);
  await shot(s, name);
}
/** حجز موعد من شاشة الحجز (للزائر والمالك والموظف). */
async function bookSlot(page, { service, dayIndex, time, agree, before }) {
  // إسطبلي (الجولة ٣٢، الدفعة ١): صارت في بذرة العرض خدمة «ركوب الخيل في الميدان» (كانت «تدريب في الميدان»)، فالبطاقة تُختار باسم خدمتها كاملًا
  // (كان: أي بطاقة يحوي نصها الاسم، فتطابق «ركوب الخيل» بطاقتين).
  const name = new RegExp(`^[\\s\\u2066-\\u2069]*${escapeRe(service)}[\\s\\u2066-\\u2069]*$`);
  await page.locator("section.card").filter({ has: page.locator(".svc-row > b", { hasText: name }) })
    .getByRole("button", { name: "احجز موعدًا", exact: true }).click();
  await page.locator(".svc-days button").nth(dayIndex).click();
  await page.locator(".svc-slots button").filter({ hasText: startsWith(time) }).click();
  await assertReadable(page, "اختيار اليوم والموعد");
  if (before) await before();
  await page.getByLabel(agree).check();
  // إسطبلي (الجولة ٢٥): زر الزائر ومالك الخيل «إرسال طلب الحجز» لأن الحجز ينتظر تأكيد الإسطبل؛ «تأكيد الحجز» للفريق.
  const confirm = page.getByRole("button", { name: /^(?:تأكيد الحجز|إرسال طلب الحجز)/ });
  const text = await confirm.innerText();
  const date = addDays(riyadhDay(), dayIndex);
  assert.ok(text.includes(dayLabel(date)) && text.includes(time), `زر التأكيد: «${text}» (المتوقع ${dayLabel(date)} ${time})`);
  await confirm.click();
  return date;
}
const attendanceButtons = (page) => page.getByRole("button", { name: /^(حضر|لم يحضر)$/ }).count();

// ---------- جلسة حساب ----------
let browser;
/** stable: اسم الإسطبل الذي يُختار من شاشة «اختر الإسطبل» لحساب له أكثر من إسطبل. */
async function session(role, label, body, { stable, watch = [] } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ar-SA", timezoneId: "Asia/Riyadh",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  const s = { role, page, log: { errors: [], other: [] } };
  page.on("pageerror", (e) => s.log.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    (consoleErrors.bad(text) ? s.log.errors : s.log.other).push(`console: ${text}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) s.log.other.push(`HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  try {
    const signedIn = await step(`${role}: signs in with «${label}»`, s, async () => {
      // سكون لحظي في اللابتوب (غطاء أو بطارية) يقطع شبكة المتصفح ثوانيَ (ERR_NETWORK_IO_SUSPENDED): يُعاد فتح الصفحة فقط.
      for (let tries = 1; ; tries++) {
        try { await page.goto(BASE + "/"); break; }
        catch (e) { if (tries === 4 || !/network error|ERR_NETWORK/i.test(String(e?.message))) throw e; await page.waitForTimeout(5000 * tries); }
      }
      // إسطبلي: زر الترحيب صار «دخول الأعضاء» (كان «دخول الأعضاء باستخدام Google») بعد إضافة الدخول بالبريد وكلمة المرور.
      // إسطبلي (الجولة ٢٥): توحيد المسميات: «تسجيل الدخول»، و«نوع العضوية»، و«صندوق البلاغات»، و«موظف»، و«إزالة العضو»، و«إيقاف الإسطبل مؤقتًا».
      const enter = page.locator(".header-login");
      await enter.waitFor({ timeout: 60000 });
      await dismissIntro(page); // جولة الضيف أول مرة
      await enter.click();
      const login = page.getByRole("dialog", { name: `أهلًا بك في ${BRAND}`, exact: true });
      await login.getByRole("button", { name: new RegExp(`^${escapeRe(label)} ·`) }).click();
      if (stable) await pickStable(s, stable, watch);
      // إسطبلي: شريط الضيف ظاهر أيضًا. ننتظر حساب العضو قبل فحص رسالة الدخول.
      await page.getByRole("button", { name: /افتح المزيد$/ }).waitFor({ timeout: 60000 });
      await mainNav(page).waitFor();
      s.savedToastAfterSignIn = await page.locator(".toast", { hasText: "تم الحفظ بنجاح" }).count();
      s.intro = await dismissIntro(page);
      await shot(s, "signed-in");
    });
    // الدخول ليس حفظاً: لا تظهر بعده «تم الحفظ بنجاح».
    if (signedIn)
      await step(`${role}: signing in shows no «تم الحفظ بنجاح» message`, s, async () =>
        assert.equal(s.savedToastAfterSignIn, 0, "ظهرت «تم الحفظ بنجاح» بعد الدخول"));
    // أول دخول للحساب: «ما الجديد» أولاً ثم الجولة، لا فوق بعض.
    if (signedIn && s.intro.tourSeen)
      await step(`${role}: first sign-in shows «ما الجديد» before the tour, not under it`, s, async () =>
        assert.ok(!s.intro.overlapped, "الجولة فُتحت فوق نافذة «ما الجديد» في الوقت نفسه"));
    if (signedIn) {
      try { await body(s); }
      catch (e) { await step(`${role}: unexpected error`, s, () => { throw e; }); }
    }
  } finally {
    for (const line of new Set(s.log.other)) note(`${role} ${line}`);
    await context.close().catch(() => {});
  }
}

// ---------- بوابة الإسطبل ----------
const gate = (page) => page.getByRole("main", { name: "اختيار الإسطبل", exact: true });
const stableButton = (page, name) => gate(page).getByRole("button", { name: startsWith(name) });
/** شاشة «اختر الإسطبل»: لا تنقل ولا بيانات، ثم اختيار الإسطبل بالاسم. watch: كلمات تُراقب من قبل الاختيار (s.seen). */
async function pickStable(s, name, watch = []) {
  const { page } = s;
  await gate(page).getByRole("heading", { name: "اختر الإسطبل", exact: true }).waitFor({ timeout: 60000 });
  assert.equal(await mainNav(page).count(), 0, "ظهر التنقل قبل اختيار الإسطبل");
  await shot(s, "stable-picker");
  s.seen = await watchFor(page, watch);
  await stableButton(page, name).click();
}
const headerName = (page) => page.locator("header .stable-name").innerText();
/** يراقب الصفحة من الآن: هل ظهر أي نص من القائمة في أي لحظة (ولو ومضة)؟ يعيد دالة تقرأ ما ظهر. */
async function watchFor(page, words) {
  await page.evaluate((list) => {
    window.__seenWords?.observer.disconnect();
    const seen = new Set();
    const scan = () => { const text = document.body.innerText; for (const word of list) if (text.includes(word)) seen.add(word); };
    const observer = new MutationObserver(scan);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    scan();
    window.__seenWords = { seen, observer };
  }, words);
  return () => page.evaluate(() => [...window.__seenWords.seen]);
}

/** كل أزرار التنقل السفلي وكل عناصر قائمة الحساب: تُفتح بلا أخطاء. */
async function sweep(s) {
  const { page } = s;
  const labels = (await mainNav(page).getByRole("button").allInnerTexts()).map((t) => t.trim());
  for (const label of labels)
    await step(`${s.role}: tab «${label}» renders`, s, async () => {
      assert.ok(TABS[label], `زر تنقل غير معروف «${label}»`);
      await tab(page, label);
      await settled(s, `tab-${TABS[label][0]}`);
    });
  // إسطبلي: يبقى الوصول إلى طلبات الزائر من داخل حجوزاته.
  if (s.role === "visitor") await step("الزائر يفتح طلباته من حجوزاته", s, async () => {
    await tab(page, "حجوزاتي");
    await button(page.locator("main"), "طلباتي").click();
    // إسطبلي: عنوان صفحة الطلبات للمالك والزائر «طلباتي» مثل زرها (الجولة ١٠ب).
    await heading(page, "طلباتي");
    await settled(s, "visitor-requests");
  });
  const menu = await openMenu(page);
  const items = (await menu.locator(":scope > button").allInnerTexts()).map((t) => t.trim()).filter((t) => t && t !== "تسجيل الخروج");
  await menu.getByRole("button", { name: "إغلاق القائمة", exact: true }).click();
  for (const label of items)
    await step(`${s.role}: menu «${label}» renders`, s, async () => {
      const [name, expected] = MENU[label] || [`menu-${slug(label)}`, {}];
      if (!MENU[label]) note(`${s.role}: عنصر قائمة جديد «${label}» بلا توقع محدد؛ فُحص أنه يفتح بلا أخطاء فقط`);
      await menuItem(page, label);
      if (expected.h2) await page.getByRole("heading", { name: expected.h2, exact: true, level: 2 }).waitFor();
      const dialog = expected.dialog && page.getByRole("dialog", { name: expected.dialog, exact: true });
      if (dialog) await dialog.waitFor();
      if (expected.tour) await page.locator(".tour-skip").waitFor();
      await settled(s, `menu-${name}`);
      if (dialog) {
        await dialog.getByRole("button", {name:/^(إغلاق|رجوع)$/}).first().click();
        await dialog.waitFor({ state: "hidden" });
      }
      // إسطبلي: نعود من الدليل كي يبدأ الفحص التالي داخل الإسطبل.
      if (label === "دليل الإسطبلات") await page.locator(".bottom-nav button").first().click();
      if (expected.tour) {
        await page.locator(".tour-skip").click();
        await page.locator(".tour-skip").waitFor({ state: "hidden" });
      }
    });
}

// ================================================================
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// إسطبلي (المرحلة ٣): زادت الخطوات (طبقات ما قبل الدخول)، فصارت المهلة ٤٠ دقيقة بدل ٢٥.
const watchdog = setTimeout(() => { console.error("FAIL ui-e2e: تجاوز الفحص ٤٠ دقيقة"); process.exit(1); }, 40 * 60 * 1000);
watchdog.unref();
const proxy = await startProxy({ port: PORT, config: CONFIG, password: "", app: ".test-dist" });
browser = await launchBrowser();
// إسطبلي: يرفض فحص المقروئية نصًا يطابق خلفيته بالفعل، ويقبل النص بعد تغيير لونه.
await step("التحقق من حساسية فحص تباين النص",null,async () => {
  const page = await browser.newPage({locale:"ar-SA"});
  try {
    await page.setContent('<body style="background:white"><span style="color:white">نص الاختبار</span></body>');
    await assert.rejects(assertReadable(page,"اختبار التباين"),/نص لا يُقرأ/);
    await page.locator("span").evaluate(el => { el.style.color = "black"; });
    await assertReadable(page,"اختبار التباين");
    // إسطبلي (T-155): على خلفية بتدرّج: يُرفض الداكن على القهوة ويُقبل الفاتح.
    await page.setContent('<body style="background:white"><div style="background:linear-gradient(to top,transparent 8px,#2b1a10 8px)"><span style="color:#24150c">نص الاختبار</span></div></body>');
    await assert.rejects(assertReadable(page,"اختبار التباين"),/نص لا يُقرأ/);
    await page.locator("span").evaluate(el => { el.style.color = "#F4ECE3"; });
    await assertReadable(page,"اختبار التباين");
  } finally { await page.close(); }
});

// معرّفات بيانات العرض (scripts/seed.ts).
const ids = {};
const ready = await step("seed data is present (scripts/seed.ts)", null, async () => {
  const stables = (await db.collection("stables").where("name", "==", "إسطبل الريان").get()).docs;
  assert.equal(stables.length, 1, `إسطبل العرض: ${stables.length}`);
  STABLE = stables[0].id;
  for (const [key, email] of [["founder", "founder@demo.example"], ["staff", "staff@demo.example"],
    ["owner", "owner@demo.example"], ["visitor", "visitor@demo.example"]])
    ids[key] = (await one("users", { email })).id;
  ids.riding = (await one("services", { name: "ركوب الخيل" })).id;
  ids.pool = (await one("services", { name: "المسبح" })).id;
  const najmah = await one("horses", { name: "نجمة الصحراء" });
  ids.najmah = najmah.id;
  ids.najmahOwner = najmah.ownerId;
  ids.request = (await one("registrationRequests", { horseName: "مهرة الريان" })).id;
});
const MESSAGE = "نذكّركم بموعد تطعيم الخيل يوم الخميس القادم.";
const MESSAGE_ALL = "رسالة لكل الأعضاء: تحديث مواعيد الإسطبل في الإجازة.";
const REPORT = { title: "بطء الحفظ في شاشة المخزون", text: "عند حفظ شراء جديد تتأخر الشاشة قليلاً قبل التأكيد.", resolution: "تم تسريع حفظ الشراء." };
// صورة PNG بحجم بكسل واحد مرفقاً بالبلاغ.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH2kAAAAASUVORK5CYII=", "base64");


// إسطبلي: الجولة الثامنة جعلت رأس الخيل للإدارة ثلاثة أرقام، ورصيد الخيل داخل «عرض التفاصيل»؛ نفتحها عند الحاجة ونقرأ الرقم نفسه بعلامته data-figure=balance.
async function horseBalance(horse) {
  const more = horse.locator(".hc-more");
  if (await more.count() && (await more.getAttribute("aria-expanded")) !== "true") await more.click();
  return displayedAmount(horse.locator("[data-figure=balance]").first());
}

if (ready) {
  // ---------------- ١) الزائر: حجزان، الترتيب، تغيير الموعد، الإلغاء ----------------
  await session("visitor", "زائر", async (s) => {
    const { page } = s;
    await sweep(s);
    await step("visitor: books two «ركوب الخيل» sessions on two future days", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      // إسطبلي: تفصل بين جلسات الركوب خمس عشرة دقيقة في بذرة العرض.
      for (const [dayIndex, time] of [[3, "17:15"], [5, "19:45"]]) {
        await bookSlot(page, { service: "ركوب الخيل", dayIndex, time, agree: "اطّلعت على السياسة وأوافق عليها" });
        await page.locator(".svc-ok", { hasText: "تم إرسال طلب الحجز" }).waitFor();
      }
      await shot(s, "two-bookings-sent");
      await eventually(async () => {
        const mine = await find("bookings", { visitorId: ids.visitor });
        const early = mine.find((b) => b.date === day(3) && b.time === "17:15");
        const late = mine.find((b) => b.date === day(5) && b.time === "19:45");
        assert.ok(early && late, `الحجوزات في القاعدة: ${JSON.stringify(mine.map((b) => [b.date, b.time, b.status]))}`);
        for (const b of [early, late]) {
          assert.equal(b.status, "pending");
          assert.equal(b.who, "visitor");
          assert.equal(b.serviceId, ids.riding);
          assert.equal(b.price, 150);
        }
        assert.equal(await slotCount(ids.riding, day(3), "17:15"), 1);
        assert.equal(await slotCount(ids.riding, day(5), "19:45"), 1);
        Object.assign(ids, { visitorEarly: early.id, visitorLate: late.id });
      });
    });
    // إسطبلي (C-27): القادم من الأقرب (كان أبعد موعد أولًا).
    await step("visitor: «حجوزاتي» lists the nearest booking first", s, async () => {
      await tab(page, "حجوزاتي");
      const rows = page.locator(".svc-bk");
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 2);
      const [first, second] = [await rows.nth(0).innerText(), await rows.nth(1).innerText()];
      assert.ok(first.includes("17:15") && first.includes(dayLabel(day(3))), `الصف الأول: ${first}`);
      assert.ok(second.includes("19:45") && second.includes(dayLabel(day(5))), `الصف الثاني: ${second}`);
      await shot(s, "my-bookings-nearest-first");
    });
    await step("visitor: «تغيير الموعد» moves a booking to another day and time", s, async () => {
      const row = page.locator(".svc-bk", { hasText: dayLabel(day(3)) });
      await row.getByRole("button", { name: "تغيير الموعد", exact: true }).click();
      const box = row.locator('.svc-confirm[aria-label="تغيير الموعد"]');
      await box.getByRole("combobox", { name: /^اليوم/ }).selectOption(day(4));
      await box.locator(".svc-slots button").filter({ hasText: startsWith("18:30") }).click();
      await shot(s, "move-box");
      await box.getByRole("button", { name: "تأكيد الموعد الجديد", exact: true }).click();
      await page.locator(".svc-bk", { hasText: dayLabel(day(4)) }).waitFor();
      await eventually(async () => {
        const b = await docData(`bookings/${ids.visitorEarly}`);
        assert.deepEqual([b.date, b.time, b.status, b.moves], [day(4), "18:30", "pending", 1]);
        assert.equal(await slotCount(ids.riding, day(3), "17:15"), 0);
        assert.equal(await slotCount(ids.riding, day(4), "18:30"), 1);
      });
      await shot(s, "moved");
    });
    await step("visitor: cancels a pending booking for free", s, async () => {
      const row = page.locator(".svc-bk", { hasText: dayLabel(day(5)) });
      await row.getByRole("button", { name: "إلغاء", exact: true }).click();
      await row.getByText("الإلغاء مجاني لأن الحجز لم يُؤكَّد بعد.").waitFor();
      await row.getByRole("button", { name: "إلغاء الحجز", exact: true }).click();
      await row.locator(".svc-pill", { hasText: "ملغى" }).waitFor();
      await eventually(async () => {
        const b = await docData(`bookings/${ids.visitorLate}`);
        assert.equal(b.status, "cancelled");
        assert.ok(!(b.fee > 0), "لا رسوم على إلغاء طلب لم يُؤكَّد");
        assert.equal(await slotCount(ids.riding, day(5), "19:45"), 0);
      });
      await shot(s, "cancelled");
    });
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): كان الطلب المعلّق الثاني للموظف (يؤكده) حجز المالك بخيله؛ المالك لا يحجز الآن، فيرسل الزائر
    // طلبًا ثالثًا أقدم موعدًا يؤكده الموظف، ويُرفض طلبه الآخر كما كان.
    await step("visitor: sends another «ركوب الخيل» request for the staff to confirm (replaces the owner's request, C-39)", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await bookSlot(page, { service: "ركوب الخيل", dayIndex: 2, time: "17:15", agree: "اطّلعت على السياسة وأوافق عليها" });
      await page.locator(".svc-ok", { hasText: "تم إرسال طلب الحجز" }).waitFor();
      await eventually(async () => {
        const b = (await find("bookings", { visitorId: ids.visitor })).find((x) => x.date === day(2) && x.time === "17:15");
        assert.ok(b, "طلب الزائر الثالث لم يُحفظ");
        assert.deepEqual([b.status, b.who, b.serviceId, b.price, b.createdByStaff], ["pending", "visitor", ids.riding, 150, false]);
        assert.equal(await slotCount(ids.riding, day(2), "17:15"), 1);
        ids.visitorThird = b.id;
      });
      await shot(s, "third-request-sent");
    });
  });

  // ---------------- ٢) المالك: لا نموذج حجز (C-39)، حجوزاتي، طلب «مهرة الريان» قيد المراجعة ----------------
  await session("owner", "مالك خيل", async (s) => {
    const { page } = s;
    // إسطبلي: مجموع الأسطر الظاهرة في رئيسية المالك يطابق بطاقته بالهللة.
    await step("المالك يراجع خيله ومستحقاته في الرئيسية", s, async () => {
      await heading(page,"الرئيسية");
      // إسطبلي: بطاقة مالك الخيل «المستحق حتى اليوم» (غير المسدَّد مما حلّ)، لا «استحق» لوحة مالك الإسطبل.
      const due = page.getByRole("region",{name:"المتبقي حتى نهاية الشهر"});
      await due.locator("summary").click();
      // إسطبلي (الجولة ٣٢): يذكر النص الذي لم يُقرأ مبلغه بدل خطأ «null» (الشرط نفسه). والمسافة قبل «ر.س» صارت غير منكسرة (sar2 في ar.ts)، كانت مسافة عادية.
      const halalas = value => { const m = value.replace(/[\u2066-\u2069,]/g,"").match(/([\d.]+)[ \u00a0]ر.س/); assert.ok(m, `مبلغ غير مقروء: ${JSON.stringify(value)}`); return Math.round(Number(m[1])*100); };
      // إسطبلي: سطر الخيل المسدد يساهم بصفر، ويظهر القادم في الرئيسية وبطاقة التحصيل بالنص نفسه.
      // إسطبلي: يظهر عدد الخيل والطلبات في «خيلي».
      assert.equal(await page.getByLabel("شهر التقرير").count(), 0);
      const horses = await due.locator(".owner-breakdown > b").allInnerTexts();
      const expected = [];
      for (const line of await due.locator(".owner-breakdown").all()) {
        const [name, balance] = (await line.locator(":scope > b").innerText()).split(" · ");
        const dates = await line.locator(".owner-dates > span").allInnerTexts();
        assert.doesNotMatch(plain(await line.innerText()), /متأخر 0\.00/);
        expected.push({name, balance, dates, parts: await line.locator(".amount-components li").allTextContents()});
      }
      assert.ok(horses.length > 0);
      // إسطبلي (الجولة ٢٥): الخيل الذي لا متبقي عليه يقول «لا متبقي»؛ «تم السداد» صار لما دفعه المالك فعلًا.
      assert.equal(horses.reduce((n,text) => n+(text.endsWith("لا متبقي") ? 0 : halalas(text)),0),halalas(await due.locator("summary strong").innerText()));
      await due.locator("summary").click();
      await tab(page, "خيلي");
      const horseCount = (await find("horses", { ownerId: ids.najmahOwner })).filter(h => h.status !== "archived").length;
      // إسطبلي (A-28): «طلباتك» تعدّ المفتوح وحده (ينتظر الإسطبل أو ينتظر موافقته)؛ كانت تعدّ المنتهي والمرفوض والمسحوب.
      const requestCount = (await find("registrationRequests", { ownerId: ids.najmahOwner })).filter(r => ["pending","reviewing","awaiting_owner_approval"].includes(r.status)).length;
      // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب، فصار العنوان «الخيل المسجلة».
      assert.equal(plain(await page.locator(".section-heading .eyebrow").innerText()), `الخيل المسجلة ${horseCount} · طلباتك ${requestCount}`);
      // إسطبلي (الجولة ٣٢، A-08 الصف 157، وA-09، وA-17): زر «كشف الحساب والدفعات» في «خيلي» يفتح كشف أول خيل عليه متبقٍّ (أو أول خيل)
      // مباشرة، والمنتقي «الخيل» داخل الكشف يتنقل بين خيل المالك؛ صفحة «الدفعات المستلمة» ببطاقة لكل خيل صارت للإدارة وحدها.
      // كان: الزر يفتح تلك الصفحة، وتُطابق كل بطاقة سطر الرئيسية. صار: يُطابق كشف كل خيل سطر الرئيسية (المتبقي، والمتأخر والقادم، ولا «متأخر 0.00»).
      // تفصيل المبلغ (amount-components) في الرئيسية وحدها الآن، فيُفحص هناك أعلاه؛ واسم المالك يظهر في رأس الكشف عمدًا.
      await button(page.locator("main"), "كشف الحساب والدفعات").click();
      const statement = page.getByRole("dialog",{name:"كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في النافذة والأزرار، كان «كشف حساب الخيل» */});
      const picker = statement.getByRole("combobox", { name: /^الخيل/ });
      await picker.waitFor();
      assert.deepEqual((await picker.locator("option").allInnerTexts()).map(flat).sort(), expected.map(row => row.name).sort());
      // إسطبلي (D-025 وD-109): الكشف «حتى اليوم»، فيُفتح على أول خيل عليه متبقٍّ حتى اليوم (لا حتى نهاية الشهر)، ويُتحقق منه بعد قراءة كل كشف.
      const openedOn = flat(await picker.locator("option:checked").innerText()), dueToDate = [];
      for (const row of expected) {
        await picker.selectOption({ label: row.name });
        await statement.locator(".horse-account .eyebrow").filter({ hasText: startsWith(row.name) }).waitFor();
        const balance = statement.locator(".account-balance");
        const ledger = [];
        const dts = await balance.locator(".ledger dt").allInnerTexts(), dds = await balance.locator(".ledger dd").allInnerTexts();
        dts.forEach((dt, i) => ledger.push(flat(`${dt} ${dds[i]}`)));
        // إسطبلي (D-025 وD-109): سطر الخيل في البطاقة «حتى نهاية الشهر» = «متأخر» + «مستحق {الشهر}»، والكشف «حتى اليوم» = «متأخر» + «مستحق اليوم».
        // كان: رقم الكشف يساوي سطر البطاقة، وسطرا «متأخر» و«القادم» متطابقان. صار: «متأخر» متطابق بالهللة، و«مستحق اليوم» جزء من «مستحق الشهر»،
        // و«القادم» في البطاقة بعد نهاية الشهر وحده.
        const cardLines = row.dates.map(flat), amountOf = (lines, re) => { const line = lines.find(text => re.test(text)); return line ? halalas(line) : 0; };
        const cardTotal = row.balance === "لا متبقي" ? 0 : halalas(row.balance);
        const cardLate = amountOf(cardLines, /^متأخر /), cardMonth = amountOf(cardLines, /^مستحق (?!اليوم)/);
        const statementLate = amountOf(ledger, /^متأخر /), statementToday = amountOf(ledger, /^مستحق اليوم /);
        assert.equal(cardTotal, cardLate + cardMonth, `سطر البطاقة = متأخر + مستحق الشهر: ${row.name}`);
        assert.equal(statementLate, cardLate, `المتأخر: ${row.name}`);
        assert.equal(Math.round(await displayedAmount(balance.locator(".big-number")) * 100), statementLate + statementToday, `المتبقي حتى اليوم: ${row.name}`);
        assert.ok(statementToday <= cardMonth, `مستحق اليوم ضمن مستحق الشهر: ${row.name}`);
        if (statementLate + statementToday > 0) dueToDate.push(row.name);
        const through = flat(await balance.locator(":scope > small").last().innerText()).match(/حتى (\d{2})\/(\d{2})\/(\d{4})/);
        assert.ok(through, `تاريخ الكشف: ${row.name}`);
        const monthKey = ([, , m, y]) => y + "-" + m;
        for (const next of cardLines.filter(text => /^القادم /.test(text)))
          assert.ok(monthKey(next.match(/(\d{2})\/(\d{2})\/(\d{4})/)) > monthKey(through), `القادم في البطاقة بعد نهاية الشهر: ${row.name}: ${next}`);
        assert.doesNotMatch(flat(await balance.innerText()), /متأخر 0\.00/);
      }
      assert.equal(openedOn, dueToDate[0] || expected[0].name, "الكشف يُفتح على أول خيل عليه متبقٍّ حتى اليوم");
      assert.ok(expected.some(row => row.dates.map(flat).some(text => /^القادم /.test(text))));
      await statement.getByRole("button",{name:"تصدير هذا الخيل"}).waitFor();
      await statement.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      await statement.waitFor({ state: "hidden" });
    });
    await sweep(s);
    // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): «حجز المالك: استغنينا بقرارك. ينسّق زيارته بواتساب، وحجوزاته القديمة
    // تبقى ظاهرة». كان المالك يحجز «ركوب الخيل» بخيله هنا (طلب بانتظار التأكيد)؛ صار: لا نموذج حجز ولا «احجز موعدًا»، وسطر واتساب و«حجوزاتي»،
    // والخادم يرفض booking.create منه بأي صيغة ولا يكتب شيئًا. حجز خيله ينشئه مالك الإسطبل من «حجز جديد» (القسم ٣)، ويراه المالك في القسم ٥.
    await step("owner: «الخدمات والحجوزات» has no booking form, only the WhatsApp line and «حجوزاتي» (C-39)", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await page.locator(".svc-owner-whatsapp").filter({ hasText: exact("ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب، وحجوزاته السابقة تبقى في «حجوزاتي».") }).waitFor();
      await page.locator(".svc-sec").filter({ hasText: exact("حجوزاتي") }).waitFor();
      assert.equal(await page.getByRole("button", { name: "احجز موعدًا", exact: true }).count(), 0, "زر «احجز موعدًا» ظاهر لمالك الخيل");
      assert.equal(await page.getByRole("button", { name: /^(?:تأكيد الحجز|إرسال طلب الحجز)/ }).count(), 0, "زر إرسال الحجز ظاهر لمالك الخيل");
      assert.equal(await page.getByRole("group", { name: "أقسام الخدمات" }).count(), 0, "أقسام الخدمات (حجز موعد) ظاهرة لمالك الخيل");
      assert.equal(await page.locator(".svc-days, .svc-slots").count(), 0, "أيام الحجز ومواعيده ظاهرة لمالك الخيل");
      await shot(s, "no-booking-form");
    });
    await step("owner: the server refuses «booking.create» from the horse owner and writes nothing (C-39)", s, async () => {
      await withOperator("demo-owner", "owner@demo.example", async (uid, operate) => {
        assert.equal(uid, ids.owner);
        const base = { serviceId: ids.riding, date: day(2), time: "19:45", acceptPolicy: true, expectedPrice: 100, horseId: ids.najmah };
        // بصفته مالكًا، ولو ادّعى أنه زائر: الفرع واحد والرفض واحد.
        for (const [who, requestId] of [["owner", "r32-owner-book"], ["visitor", "r32-owner-as-visitor"]])
          await assert.rejects(operate({ action: "booking.create", requestId, data: { ...base, who } }),
            e => e.code === "functions/failed-precondition" && /ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب/.test(e.message), `who=${who}`);
        for (const id of ["r32-owner-book", "r32-owner-as-visitor"]) assert.equal(await docData(`bookings/${id}`), undefined);
      });
      assert.deepEqual((await find("bookings", { horseId: ids.najmah })).filter((x) => x.date === day(2) && x.time === "19:45"), []);
      assert.equal(await slotCount(ids.riding, day(2), "19:45"), 0);
    });
    await step("owner: sees the pending request «مهرة الريان» in «طلباتي»", s, async () => {
      // إسطبلي: طلبات المالك في «خيلي».
      await tab(page, "خيلي");
      await button(page.locator("main"), "طلباتي").click();
      // إسطبلي: عنوان صفحة الطلبات للمالك «طلباتي» مثل زرها (الجولة ١٠ب).
      await heading(page, "طلباتي");
      // إسطبلي (الجولة ٢٥): الطلب المرسل «بانتظار المراجعة»، و«قيد المراجعة» بعد فتحه، و«قُبل الطلب» بعد القبول.
      await page.locator("section.card", { hasText: "مهرة الريان" }).locator(".pill", { hasText: "بانتظار المراجعة" }).waitFor();
      await shot(s, "request-pending");
    });
  });

  // إسطبلي (الجولة ٣٣، أمر أمجد: الوكيل والنائب): وكيل المالك التجريبي «ريم الوكيلة» (viewer مربوط بسجل «فهد العتيبي») يدخل بزر العرض نفسه،
  // ويرى ما يراه المالك من المستحق والخدمات، دون تسجيل دفعة ودون أي طريق لإضافة وكيل آخر أو فتح «الأعضاء».
  await session("agent", "وكيل المالك", async (s) => {
    const { page } = s;
    // إسطبلي (الجولة ٣٣، أمر أمجد: الوكيل والنائب): يقرأ «المستحق حتى اليوم» كما هو على الشاشة: المجموع وسطر كل خيل بنصه.
    const readDue = async (p) => {
      await tab(p, "الرئيسية");
      const due = p.getByRole("region", { name: "المتبقي حتى نهاية الشهر" });
      await due.waitFor();
      await due.locator("summary").click();
      const total = flat(await due.locator("summary strong").innerText());
      const lines = (await due.locator(".owner-breakdown").allInnerTexts()).map(flat);
      await due.locator("summary").click();
      return { total, lines };
    };
    await step("agent: signs in as the owner's agent, home says «وكيل عن فهد العتيبي» (V-17)", s, async () => {
      ids.agent = (await one("users", { email: "agent@demo.example" })).id;
      const stored = await docData(`users/${ids.agent}`);
      assert.deepEqual([stored.role, stored.ownerRecordId], ["viewer", ids.najmahOwner], "الوكيل مربوط بسجل مالك فهد العتيبي");
      await tab(page, "الرئيسية");
      await page.locator(".agent-for").first().waitFor();
      assert.equal(flat(await page.locator(".agent-for").first().innerText()), "وكيل عن فهد العتيبي");
      await shot(s, "agent-home");
    });
    await step("agent: «المستحق حتى اليوم» is exactly what the owner sees at the same moment", s, async () => {
      const mine = await readDue(page);
      assert.ok(mine.lines.length > 0, "لا أسطر خيل في مستحق الوكيل");
      let theirs;
      await session("owner-compare", "مالك خيل", async (o) => { theirs = await readDue(o.page); });
      assert.ok(theirs, "تعذّرت قراءة مستحق المالك");
      assert.deepEqual(mine, theirs, "مستحق الوكيل يخالف مستحق المالك");
    });
    await step("agent: «الخدمات والحجوزات» has no booking button and shows the WhatsApp line, like the owner (C-39)", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await page.locator(".svc-owner-whatsapp").filter({ hasText: exact("ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب، وحجوزاته السابقة تبقى في «حجوزاتي».") }).waitFor();
      await page.locator(".svc-sec").filter({ hasText: exact("حجوزاتي") }).waitFor();
      assert.equal(await page.getByRole("button", { name: "احجز موعدًا", exact: true }).count(), 0, "زر «احجز موعدًا» ظاهر للوكيل");
      assert.equal(await page.getByRole("button", { name: /^(?:تأكيد الحجز|إرسال طلب الحجز)/ }).count(), 0, "زر إرسال الحجز ظاهر للوكيل");
      assert.equal(await page.getByRole("group", { name: "أقسام الخدمات" }).count(), 0, "أقسام الخدمات ظاهرة للوكيل");
      await shot(s, "agent-no-booking");
    });
    await step("agent: no «تسجيل دفعة» on the horse cards or the account statement", s, async () => {
      await tab(page, "خيلي");
      await page.locator(".horse-card").first().waitFor();
      assert.equal(await button(page.locator("main"), "تسجيل دفعة").count(), 0, "«تسجيل دفعة» ظاهر على بطاقات الوكيل");
      await button(page.locator("main"), "كشف الحساب والدفعات").click();
      const statement = page.getByRole("dialog", { name: "كشف الحساب والدفعات" });
      await statement.getByRole("combobox", { name: /^الخيل/ }).waitFor();
      assert.equal(await button(statement, "تسجيل دفعة").count(), 0, "«تسجيل دفعة» ظاهر في كشف الوكيل");
      assert.equal(await page.getByRole("button", { name: "تسجيل دفعة", exact: true }).count(), 0);
      await statement.getByRole("button", { name: /^(إغلاق|رجوع)$/ }).click();
      await statement.waitFor({ state: "hidden" });
    });
    await step("agent: the menu has no «الأعضاء» and «حسابي» has no invite links or member registration", s, async () => {
      const menu = await openMenu(page);
      assert.equal(await menu.getByRole("button", { name: "الأعضاء", exact: true }).count(), 0, "«الأعضاء» ظاهر في قائمة الوكيل");
      await menuItem(page, "حسابي");
      await page.locator(".account-card .pill").filter({ hasText: exact("وكيل المالك") }).waitFor();
      assert.equal(flat(await page.locator(".account-card .agent-for").innerText()), "وكيل عن فهد العتيبي");
      assert.equal(await page.getByRole("region", { name: "روابط الدعوة" }).count(), 0, "روابط الدعوة ظاهرة للوكيل");
      assert.equal(await page.getByRole("button", { name: "تسجيل عضو", exact: true }).count(), 0, "«تسجيل عضو» ظاهر للوكيل");
      await shot(s, "agent-account");
    });
    await step("agent: English home says «Owner's agent for», then back to Arabic", s, async () => {
      try {
        await page.evaluate(() => localStorage.setItem("stables.language", "en"));
        await page.goto(BASE + "/");
        const line = page.locator(".agent-for").first();
        await line.waitFor({ timeout: 60000 });
        const text = flat(await line.innerText());
        assert.ok(/^Owner.s agent for /.test(text) && text.includes("فهد العتيبي"), `السطر بالإنجليزية: ${text}`);
      } finally {
        await page.evaluate(() => localStorage.setItem("stables.language", "ar"));
        await page.goto(BASE + "/");
        await mainNav(page).waitFor({ timeout: 60000 });
        await dismissIntro(page);
      }
      await tab(page, "الرئيسية");
      assert.equal(flat(await page.locator(".agent-for").first().innerText()), "وكيل عن فهد العتيبي");
    });
  });

  // ---------------- ٣) المدير: مراجعة الطلب، رسالة الإدارة، بلاغات التطبيق، خدمة حجز جديدة ----------------
  await session("admin", "مالك الإسطبل", async (s) => {
    const { page } = s;
    await sweep(s);
    await step("admin: reviews «مهرة الريان» and sends it to the owner with a boarding fee", s, async () => {
      await menuItem(page, "الطلبات");
      const card = page.locator("section.card", { hasText: "مهرة الريان" });
      // إسطبلي: بريد صاحب الطلب على بطاقته ليتواصل معه المدير.
      await card.getByText("owner@demo.example", { exact: false }).waitFor();
      await card.getByRole("button", { name: "مراجعة وتحديد الرسوم", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "مراجعة طلب مهرة الريان", exact: true });
      // إسطبلي: العرض بلا رسوم مكتوبة يُرفض في النموذج (كان يُرسل عرضاً بصفر).
      await dialog.getByLabel("رسوم الإيواء الشهرية").fill("");
      await dialog.getByRole("button", { name: "إرسال العرض للمالك", exact: true }).click();
      await dialog.getByRole("alert").filter({ hasText: "اكتب رسوم الإيواء الشهرية" }).waitFor();
      assert.equal((await docData(`registrationRequests/${ids.request}`)).status, "pending", "لم يُرسل عرض بصفر");
      await dialog.getByLabel("رسوم الإيواء الشهرية").fill("1700");
      await dialog.locator(".svc-req", { hasText: "المسبح" }).locator('input[type="checkbox"]').check();
      await dialog.getByLabel("سعر المسبح").fill("70");
      // إسطبلي (D-142): خدمة بالمرة لم يطلبها صاحب الطلب: الإسطبل يكتب عددها، وصاحب الطلب يوافق عليه مع العرض.
      const poolTimes = dialog.locator(".svc-req", { hasText: "المسبح" }).getByLabel(/كم مرة في الشهر/);
      if (await poolTimes.count()) await poolTimes.selectOption("8");
      await dialog.getByLabel("ملاحظات الإسطبل للمالك").fill("المسبح مرتين بالأسبوع بسعر خاص.");
      assert.equal(await dialog.getByLabel("القرار").inputValue(), "awaiting_owner_approval");
      await shot(s, "request-review");
      await dialog.getByRole("button", { name: "إرسال العرض للمالك", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      // إسطبلي: الإدارة ترى «بانتظار موافقة المالك»، والمالك وحده يرى «بانتظار موافقتك».
      await card.locator(".pill", { hasText: "بانتظار موافقة المالك" }).waitFor();
      await eventually(async () => {
        const r = await docData(`registrationRequests/${ids.request}`);
        assert.deepEqual([r.status, r.boardingFee, r.supervisorNotes], ["awaiting_owner_approval", 1700, "المسبح مرتين بالأسبوع بسعر خاص."]);
        assert.deepEqual((r.services || []).map((x) => [x.serviceId, x.price]), [[ids.pool, 70]]);
      });
      await shot(s, "request-sent-to-owner");
    });
    await step("admin: sends a management message to the owner (preview, then send)", s, async () => {
      await menuItem(page, "الإشعارات");
      const composer = page.locator(".management-message-composer");
      await composer.getByRole("button", { name: "اختر شخصًا أو أكثر" }).click();
      await composer.getByPlaceholder("ابحث بالاسم أو البريد أو نوع العضوية").fill("فهد");
      await composer.locator(".recipient-option", { hasText: "فهد العتيبي" }).locator("input").check();
      await composer.getByLabel("نص الرسالة").fill(MESSAGE);
      await composer.getByRole("button", { name: "معاينة", exact: true }).click();
      const preview = page.getByRole("dialog", { name: "معاينة الإشعار", exact: true });
      await preview.getByText(MESSAGE).waitFor();
      await preview.getByText(/سيُرسل إلى .*فهد العتيبي/).waitFor();
      await shot(s, "message-preview");
      await preview.getByRole("button", { name: /تأكيد الإرسال/ }).click();
      await composer.locator(".notice.success", { hasText: "تمت إضافة الرسالة إلى إشعارات" }).waitFor();
      await eventually(async () => {
        const inbox = await find(`users/${ids.owner}/staffAlerts`, { kind: "management_message" });
        assert.deepEqual(inbox.map((x) => x.body), [MESSAGE]);
      });
      await shot(s, "message-sent");
    });
    await step("admin: every member the composer offers can receive a message («تحديد جميع الأعضاء النشطين»)", s, async () => {
      const composer = page.locator(".management-message-composer");
      if (!(await composer.locator(".recipient-picker").isVisible()))
        await composer.locator(".recipient-picker-button").click();
      await composer.getByPlaceholder("ابحث بالاسم أو البريد أو نوع العضوية").fill("");
      const options = composer.locator(".recipient-option:not(.all)");
      const offered = (await options.allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      // صفة كل عضو بالعربي (لا تظهر قيمة داخلية مثل visitor).
      const problems = offered.filter((t) => /\b(admin|employee|owner|viewer|visitor) ·/.test(t)).map((t) => `صفة غير معرّبة: ${t}`);
      await composer.locator(".recipient-option.all input").check();
      await composer.getByLabel("نص الرسالة").fill(MESSAGE_ALL);
      await composer.getByRole("button", { name: "معاينة", exact: true }).click();
      const preview = page.getByRole("dialog", { name: "معاينة الإشعار", exact: true });
      await preview.getByRole("button", { name: /تأكيد الإرسال/ }).click();
      const outcome = composer.locator(".notice.success, .notice.error").first();
      await outcome.waitFor();
      const text = (await outcome.innerText()).trim();
      await shot(s, "message-to-all");
      if (await preview.isVisible()) await preview.getByRole("button", { name: "تعديل", exact: true }).click();
      if (!/تمت إضافة الرسالة إلى إشعارات/.test(text)) problems.unshift(`الإرسال للجميع رُفض: «${text}» (المعروضون: ${offered.join("، ")})`);
      assert.deepEqual(problems, []);
      await eventually(async () => {
        const sent = (await db.collection(inStable("staffAlertEvents")).where("body", "==", MESSAGE_ALL).get()).docs;
        assert.equal(sent.length, 1);
        assert.equal(sent[0].data().recipientCount, offered.length);
      });
    });
    await step("admin: files an app report with an image in «صندوق البلاغات»", s, async () => {
      await menuItem(page, "صندوق البلاغات");
      const dialog = page.getByRole("dialog", { name: "صندوق البلاغات", exact: true });
      await dialog.getByRole("button", { name: "فتح بلاغ", exact: true }).click();
      // إسطبلي: تُحفظ جهة البلاغ ونوعه قبل رفع المرفق.
      await dialog.getByLabel("نوع البلاغ").selectOption("suggestion");
      await dialog.getByLabel("عنوان البلاغ", { exact: true }).fill(REPORT.title);
      await dialog.getByLabel("تفاصيل البلاغ", { exact: true }).fill(REPORT.text);
      await dialog.getByLabel("اختيار صور البلاغ", { exact: true }).setInputFiles({ name: "screen.png", mimeType: "image/png", buffer: PNG });
      await dialog.locator(".feedback-file", { hasText: "screen.png" }).waitFor();
      await shot(s, "report-compose");
      await dialog.getByRole("button", { name: "إرسال البلاغ", exact: true }).click();
      await dialog.getByRole("status").filter({ hasText: "أُرسل البلاغ إلى إدارة التطبيق" }).waitFor({ timeout: 60000 });
      const noteCard = dialog.locator(".feedback-note", { hasText: REPORT.title });
      await noteCard.waitFor();
      await eventually(async () => {
        const saved = await one("appFeedback", { createdBy: ids.founder });
        assert.equal(saved.kind, "suggestion");
        assert.deepEqual([saved.title, saved.text, saved.syncState, saved.status], [REPORT.title, REPORT.text, "queued", "new"]);
        assert.deepEqual(saved.files.map((f) => [f.name, f.size]), [["screen.png", PNG.length]]);
        const chunk = await docData(`appFeedback/${saved.id}/files/0/chunks/0`);
        assert.equal(chunk?.base64, PNG.toString("base64"));
        const alerts = await find(`users/${ids.founder}/staffAlerts`, { feedbackId: saved.id, kind: "app_feedback" });
        assert.equal(alerts.length, 1, "تنبيه البلاغ للمدير الأساسي");
        ids.report = saved.id;
      });
      // المرفق يُقرأ من الخادم ويظهر داخل البلاغ.
      await noteCard.getByRole("button", { name: /screen\.png/ }).click();
      await noteCard.locator("img.feedback-full-image").waitFor();
      await shot(s, "report-saved");
    });
    await step("admin: primary manager marks the report «تم الحل»", s, async () => {
      const dialog = page.getByRole("dialog", { name: "صندوق البلاغات", exact: true });
      const noteCard = dialog.locator(".feedback-note", { hasText: REPORT.title });
      await noteCard.getByLabel("حالة البلاغ").selectOption("resolved");
      await noteCard.getByLabel("ملاحظة الحل (اختياري)").fill(REPORT.resolution);
      await noteCard.getByRole("button", { name: "حفظ", exact: true }).click();
      await dialog.getByRole("status").filter({ hasText: "تم حفظ البلاغ كـ«تم الحل»" }).waitFor();
      await noteCard.locator(".pill", { hasText: "تم الحل" }).waitFor();
      await noteCard.getByText(`ملاحظة الحل: ${REPORT.resolution}`).waitFor();
      await eventually(async () => {
        const saved = await docData(`appFeedback/${ids.report}`);
        assert.deepEqual([saved.status, saved.resolution], ["resolved", REPORT.resolution]);
        assert.deepEqual((saved.statusHistory || []).map((x) => [x.from, x.to]), [["new", "resolved"]]);
        assert.ok(saved.resolvedNotifiedAt, "تنبيه الحل لصاحب البلاغ");
        const alerts = await find(`users/${ids.founder}/staffAlerts`, { feedbackId: ids.report, kind: "feedback_resolved" });
        assert.equal(alerts.length, 1);
      });
      await shot(s, "report-resolved");
      await dialog.getByRole("button", {name:/^(إغلاق|رجوع)$/}).first().click();
      await dialog.waitFor({ state: "hidden" });
    });
    await step("admin: adds the booking service «زيارة الإسطبل» (every day, half-hour sessions)", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      // إسطبلي: تبويب كتالوج الخدمات داخل قسم الخدمات والحجوزات.
      await servicesTab(page, "الخدمات");
      await page.getByRole("button", { name: "+ إضافة خدمة", exact: true }).click();
      const form = page.locator(".svc-form");
      // إسطبلي (الجولة ٣٣، V-16): خيار النوع «حجوزات ومواعيد» (كان «حجز للملاك والزوار»)؛ والخيار الآخر «خدمة للخيل» كما هو.
      await form.getByRole("group", { name: "نوع الخدمة" }).getByRole("button", { name: "حجوزات ومواعيد", exact: true }).click();
      await form.getByLabel("اسم الخدمة").fill("زيارة الإسطبل");
      await form.getByLabel("وصف قصير").fill("جولة قصيرة في الإسطبل مع أحد العاملين");
      await form.getByLabel("سعر الزائر").fill("60");
      await form.getByRole("group", { name: "مدة الجلسة" }).getByRole("button", { name: "نصف ساعة", exact: true }).click();
      const chips = form.locator(".svc-week button");
      for (let i = 0; i < (await chips.count()); i++)
        if ((await chips.nth(i).getAttribute("aria-pressed")) !== "true") await chips.nth(i).click();
      await form.getByLabel("من الساعة").fill("00:00");
      await form.getByLabel("إلى الساعة").fill("23:30");
      await shot(s, "service-form");
      await form.getByRole("button", { name: "حفظ الخدمة", exact: true }).click();
      await page.locator(".svc-row", { hasText: "زيارة الإسطبل" }).waitFor();
      await eventually(async () => {
        const svc = await one("services", { name: "زيارة الإسطبل" });
        assert.deepEqual([svc.kind, svc.duration, svc.from, svc.to, svc.days.length, svc.visitorPrice, svc.ownerFree, svc.capacity],
          ["booking", 30, "00:00", "23:30", 7, 60, true, 2]);
        assert.deepEqual(svc.policy, { freeHours: 12, noShow: "full", percent: 0 });
        ids.visit = svc.id;
      });
      await shot(s, "service-added");
    });
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): المالك ينسّق بواتساب، والإدارة تحجز لخيله من «حجز جديد» (كان المالك يحجز بنفسه في القسم ٢).
    // الحجز بالموعد والسعر نفسيهما (١٠٠ على حساب الخيل)، ويُؤكَّد فورًا لأن الإدارة أنشأته؛ الموظف يغيّر موعده بعدها، ويراه المالك في «حجوزاتي».
    await step("admin: books «ركوب الخيل» for the owner's horse from «حجز جديد» (confirmed at once, C-39)", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await servicesTab(page, "حجز جديد");
      await bookSlot(page, {
        service: "ركوب الخيل", dayIndex: 2, time: "19:45", agree: "أُبلغ صاحب الحجز بالسياسة ووافق عليها",
        before: async () => {
          await button(page.getByRole("group", { name: "الحجز باسم" }), "مالك خيل").click();
          await page.getByRole("combobox", { name: /^الخيل/ }).selectOption(ids.najmah);
          await page.getByText(sarRe(100, "تُضاف الرسوم (", ") إلى حساب الخيل بعد الجلسة.")).waitFor();
        },
      });
      await page.locator(".svc-ok", { hasText: "تم حفظ الحجز" }).waitFor();
      await eventually(async () => {
        const b = (await find("bookings", { horseId: ids.najmah })).find((x) => x.date === day(2) && x.time === "19:45");
        assert.ok(b, "حجز خيل المالك لم يُحفظ");
        assert.deepEqual([b.status, b.who, b.price, b.ownerId, b.createdBy, b.createdByStaff], ["confirmed", "owner", 100, ids.najmahOwner, ids.founder, true]);
        assert.equal(await slotCount(ids.riding, day(2), "19:45"), 1);
        ids.ownerBooking = b.id;
      });
      await shot(s, "owner-horse-booked");
    });
  });

  // ---------------- ٤) الموظف: ترتيب الطلبات، تأكيد ورفض، تغيير موعد، الحضور، حجز للزائر، حسابات الزوار ----------------
  await session("staff", "موظف", async (s) => {
    const { page } = s;
    await sweep(s);
    await step("employee: home omits payroll and monthly reports", s, async () => {
      // إسطبلي: يفحص الموظف الرئيسية نفسها بعد الخروج من الدليل.
      await tab(page, "الرئيسية");
      assert.equal(await page.getByRole("heading", { name: /الحركة المالية لشهر/ }).count(), 0);
      assert.equal(await page.getByRole("button", { name: "التقارير", exact: true }).count(), 0);
      await page.getByRole("region", { name: /* إسطبلي: اسم اللوحة بقرار أمجد ٢٩ نوفمبر */ "مستحقات ملاك الخيل" }).waitFor();
      assert.equal(await page.getByRole("region", { name: "الحركة المالية", exact: true }).count(), 0);
      assert.equal(await page.getByLabel("شهر التقرير").count(), 0);
      assert.equal(await page.getByText(/صافي الشهر|نتيجة الشهر|رواتب العمال/).count(), 0);
    });
    const pendingCard = () => page.locator(".svc-sec", { hasText: "بانتظار تأكيدك" }).locator("xpath=following-sibling::section[1]");
    await step("staff: «بانتظار تأكيدك» lists pending bookings oldest first", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await servicesTab(page, "الحجوزات");
      const rows = pendingCard().locator(".svc-bk");
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 2);
      const [first, second] = [await rows.nth(0).innerText(), await rows.nth(1).innerText()];
      // إسطبلي (الجولة ٣٢، C-39): الأقدم صار طلب الزائر الثالث (كان طلب المالك «فهد العتيبي» في اليوم والوقت ١٩:٤٥ نفسيهما؛ المالك لا يحجز الآن).
      assert.ok(first.includes("نورة الزائرة") && first.includes(dayLabel(day(2))) && first.includes("17:15"), `الأول: ${first}`);
      assert.ok(second.includes("نورة الزائرة") && second.includes(dayLabel(day(4))) && second.includes("18:30"), `الثاني: ${second}`);
      // حجز خيل المالك الذي أنشأته الإدارة مؤكد، فلا يدخل «بانتظار تأكيدك».
      assert.equal(await pendingCard().locator(".svc-bk", { hasText: "فهد العتيبي" }).count(), 0);
      await shot(s, "pending-oldest-first");
    });
    await step("staff: confirms one pending booking and rejects the other", s, async () => {
      // إسطبلي (الجولة ٣٢، C-39): يُؤكَّد طلب الزائر الأقدم (كان طلب المالك).
      // إسطبلي (الجولة ٣٣، 3-13): زر الفريق على الحجز المعلّق «تأكيد الحجز» (كان «تأكيد»).
      await pendingCard().locator(".svc-bk", { hasText: dayLabel(day(2)) }).getByRole("button", { name: "تأكيد الحجز", exact: true }).click();
      await page.locator(".svc-sec", { hasText: "بانتظار تأكيدك (1)" }).waitFor();
      // إسطبلي (الجولة ٣٢، C-13): «رفض» يفتح خطوة تأكيد بسبب اختياري و«تراجع»، ولا يُرسل شيء قبل زر «رفض» داخلها (كان ضغطة واحدة).
      const rejectRow = pendingCard().locator(".svc-bk", { hasText: dayLabel(day(4)) });
      await rejectRow.getByRole("button", { name: "رفض", exact: true }).click();
      const rejectBox = rejectRow.getByRole("group", { name: "رفض", exact: true });
      await rejectBox.getByLabel("سبب الرفض (اختياري)").waitFor();
      await rejectBox.getByRole("button", { name: "تراجع", exact: true }).waitFor();
      assert.equal((await docData(`bookings/${ids.visitorEarly}`)).status, "pending", "لا رفض قبل التأكيد");
      await rejectBox.getByRole("button", { name: "رفض", exact: true }).click();
      await page.locator(".svc-sec", { hasText: "بانتظار تأكيدك" }).waitFor({ state: "detached" });
      await eventually(async () => {
        // إسطبلي (الجولة ٣٢، C-39): المؤكَّد بالمراجعة طلب الزائر الثالث، وحجز خيل المالك (مؤكد من إنشائه) باقٍ كما هو.
        assert.equal((await docData(`bookings/${ids.visitorThird}`)).status, "confirmed");
        assert.equal((await docData(`bookings/${ids.ownerBooking}`)).status, "confirmed");
        assert.equal((await docData(`bookings/${ids.visitorEarly}`)).status, "rejected");
        assert.equal(await slotCount(ids.riding, day(4), "18:30"), 0, "الرفض يحرر المكان");
        assert.equal(await slotCount(ids.riding, day(2), "17:15"), 1);
        assert.equal(await slotCount(ids.riding, day(2), "19:45"), 1);
      });
      await shot(s, "confirmed-and-rejected");
    });
    await step("staff: changes the time of the confirmed booking (stays confirmed)", s, async () => {
      await page.locator(".svc-days button").nth(7 + 2).click();
      const riding = page.locator(".svc-gap", { has: page.locator("h3", { hasText: "ركوب الخيل" }) });
      const row = riding.locator(".svc-bk", { hasText: "فهد العتيبي" });
      const confirmation = new URL(await row.getByRole("link", {name:"إرسال عبر واتساب",exact:true}).getAttribute("href"));
      assert.equal(confirmation.hostname,"wa.me");
      assert.ok(confirmation.searchParams.get("text").includes("تأكّد حجزك"));
      // إسطبلي (قرار أمجد 2026-11-27): رسائل واتساب تكتب الوقت بنظام ١٢ ساعة «7:45 م» لا «19:45».
      assert.ok(confirmation.searchParams.get("text").includes("7:45 م"));
      assert.ok((await row.getByRole("link",{name:"إرسال تذكير عبر واتساب"}).getAttribute("href")).startsWith("https://wa.me/"));
      await row.getByRole("button", { name: "تغيير الموعد", exact: true }).click();
      const box = row.locator('.svc-confirm[aria-label="تغيير الموعد"]');
      await box.getByRole("combobox", { name: /^اليوم/ }).selectOption(day(2));
      await box.locator(".svc-slots button").filter({ hasText: startsWith("18:30") }).click();
      await box.getByRole("button", { name: "تأكيد الموعد الجديد", exact: true }).click();
      await eventually(async () => {
        const b = await docData(`bookings/${ids.ownerBooking}`);
        assert.deepEqual([b.date, b.time, b.status], [day(2), "18:30", "confirmed"]);
        assert.equal(await slotCount(ids.riding, day(2), "19:45"), 0);
        assert.equal(await slotCount(ids.riding, day(2), "18:30"), 1);
      });
      await riding.locator(".svc-slotline", { hasText: "18:30" }).locator(".svc-bk", { hasText: "فهد العتيبي" }).waitFor();
      await shot(s, "moved-confirmed");
    });
    await step("staff: no «حضر»/«لم يحضر» for confirmed bookings that have not started", s, async () => {
      await page.locator(".svc-pill", { hasText: "مؤكد" }).first().waitFor();
      assert.equal(await attendanceButtons(page), 0, `يوم ${day(2)}`);
      await page.locator(".svc-days button").nth(7).click();
      assert.equal(await attendanceButtons(page), 0, "اليوم");
    });
    await step("staff: books a walk-in «زيارة الإسطبل» for the visitor (confirmed, not started: no attendance buttons)", s, async () => {
      assert.ok(ids.visit, "خدمة «زيارة الإسطبل» لم تُضف");
      // أقرب موعد يبعد ٢٠ دقيقة على الأقل (اليوم أو غداً)، فيبقى وقت لإلغائه قبل بدايته.
      let slot;
      for (let dayIndex = 0; dayIndex < 2 && !slot; dayIndex++)
        for (let m = 0; m + 30 <= 23 * 60 + 30 && !slot; m += 30) {
          const date = day(dayIndex), time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
          if (slotStart(date, time) - Date.now() >= 20 * 60000) slot = { dayIndex, date, time };
        }
      await servicesTab(page, "حجز جديد");
      await bookSlot(page, {
        service: "زيارة الإسطبل", dayIndex: slot.dayIndex, time: slot.time, agree: "أُبلغ صاحب الحجز بالسياسة ووافق عليها",
        // قائمة «الزائر» (لا حقل «اسم الزائر» النصي).
        before: () => page.getByRole("combobox", { name: /^الزائر/ }).selectOption(ids.visitor),
      });
      await page.locator(".svc-ok", { hasText: "تم حفظ الحجز" }).waitFor();
      await eventually(async () => {
        const b = (await find("bookings", { visitorId: ids.visitor })).find((x) => x.serviceId === ids.visit);
        assert.ok(b, "حجز الزيارة لم يُحفظ");
        assert.deepEqual([b.date, b.time, b.status, b.createdByStaff, b.price], [slot.date, slot.time, "confirmed", true, 60]);
        assert.equal(await slotCount(ids.visit, slot.date, slot.time), 1);
        ids.walkIn = b.id;
        ids.walkInSlot = slot;
      });
      await servicesTab(page, "الحجوزات");
      await page.locator(".svc-days button").nth(7 + slot.dayIndex).click();
      const visit = page.locator(".svc-gap", { has: page.locator("h3", { hasText: "زيارة الإسطبل" }) });
      const row = visit.locator(".svc-bk", { hasText: "نورة الزائرة" });
      await row.locator(".svc-pill", { hasText: "مؤكد" }).waitFor();
      assert.equal(await row.locator("time").innerText(), slot.time);
      assert.equal(await attendanceButtons(page), 0);
      if (slot.dayIndex) note("staff: لا موعد باقٍ اليوم لزيارة الإسطبل؛ حُجز أول موعد غداً (فحص الحضور على يوم الغد)");
      await row.scrollIntoViewIfNeeded();
      await shot(s, "walk-in-no-attendance");
    });
    await step("staff: «حسابات الزوار» lists visitor accounts (payment only when a balance exists)", s, async () => {
      await servicesTab(page, "حسابات الزوار");
      const card = page.locator("section.card", { hasText: "نورة الزائرة" });
      await card.locator(".svc-price").waitFor();
      // إسطبلي (الجولة ٣٢، E-16): المبلغ «⁦0.00⁩ ر.س» بمنزلتين، فحذف غير الأرقام يُبقي نقطة «ر.س» ويعطي NaN؛ يُقرأ الرقم بـdisplayedAmount (كان حذفًا لغير الأرقام).
      const balance = await displayedAmount(card.locator(".svc-price"));
      assert.equal(balance, 0, "لا رسوم على الزائرة بعد");
      note("staff: لا رصيد على أي زائر الآن؛ تسجيل الدفعة يُفحص بعد الإلغاء المتأخر أدناه");
      await shot(s, "visitor-accounts");
    });
  });

  // ---------------- ٥) المالك مرة أخرى: الموافقة على الطلب، الرسالة، الحجز المؤكد ----------------
  await session("owner-2", "مالك خيل", async (s) => {
    const { page } = s;
    await step("owner: approves «مهرة الريان» and the horse joins «خيلي»", s, async () => {
      // إسطبلي: طلبات المالك في «خيلي».
      await tab(page, "خيلي");
      await button(page.locator("main"), "طلباتي").click();
      // إسطبلي: عنوان صفحة الطلبات للمالك «طلباتي» مثل زرها (الجولة ١٠ب).
      await heading(page, "طلباتي");
      const card = page.locator("section.card", { hasText: "مهرة الريان" });
      await card.locator(".pill", { hasText: "بانتظار موافقتك" }).waitFor();
      await card.getByRole("button", { name: "موافقة وتسجيل الخيل", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "الموافقة وتسجيل الخيل", exact: true });
      await dialog.getByText(sarRe(70, "المسبح ") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «المسبح 70 ر.س» */).waitFor();
      await dialog.getByText(/أول رسوم الإيواء والخدمات الشهرية: /).waitFor();
      await shot(s, "approve-dialog");
      await dialog.getByRole("button", { name: "تأكيد العملية", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      // إسطبلي (الجولة ٢٥): الطلب المرسل «بانتظار المراجعة»، و«قيد المراجعة» بعد فتحه، و«قُبل الطلب» بعد القبول.
      await card.locator(".pill", { hasText: "قُبل الطلب" }).waitFor();
      await eventually(async () => {
        const r = await docData(`registrationRequests/${ids.request}`);
        assert.equal(r.status, "approved");
        const h = await docData(`horses/${r.horseId}`);
        assert.ok(h, "الخيل لم يُسجَّل");
        assert.deepEqual([h.name, h.status, h.boardingFee, h.ownerId], ["مهرة الريان", "boarding", 1700, ids.najmahOwner]);
        assert.deepEqual((h.services || []).map((x) => [x.serviceId, x.history?.[0]?.price]), [[ids.pool, 70]]);
      });
      await tab(page, "خيلي");
      await page.locator("main").getByText("مهرة الريان").first().waitFor();
      await shot(s, "horse-registered");
    });
    await step("owner: sees the management message in «الإشعارات»", s, async () => {
      await menuItem(page, "الإشعارات");
      const row = page.locator(".notification-row", { hasText: MESSAGE });
      await row.getByText("رسالة من إدارة الإسطبل").waitFor();
      await shot(s, "message-received");
    });
    // إسطبلي (الجولة ٣٢، C-39): الحجز أنشأته الإدارة لخيله، و«حجوزاتي» قسم في الصفحة نفسها بلا تبويبات (كان تبويب «حجوزاتي» بجانب «حجز موعد»).
    await step("owner: his booking shows confirmed at the new time", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      assert.equal(await page.getByRole("group", { name: "أقسام الخدمات" }).count(), 0);
      await page.locator(".svc-sec").filter({ hasText: exact("حجوزاتي") }).waitFor();
      const row = page.locator(".svc-bk", { hasText: dayLabel(day(2)) });
      await row.getByText("نجمة الصحراء").waitFor();
      await row.locator(".svc-pill", { hasText: "مؤكد" }).waitFor();
      assert.equal(await row.locator("time").innerText(), "18:30");
      await shot(s, "booking-confirmed");
    });
  });

  // ---------------- ٦) الزائر مرة أخرى: إلغاء متأخر برسوم، ثم إيقاف الحجز حتى السداد ----------------
  await session("visitor-2", "زائر", async (s) => {
    const { page } = s;
    await step("visitor: late cancellation of a confirmed visit charges the policy fee", s, async () => {
      assert.ok(ids.walkIn, "لا يوجد حجز زيارة مؤكد");
      await tab(page, "حجوزاتي");
      const row = page.locator(".svc-bk", { hasText: "زيارة الإسطبل" });
      await row.locator(".svc-pill", { hasText: "مؤكد" }).waitFor();
      // بعد انتهاء مهلة الإلغاء المجاني لا يُعرض تغيير الموعد لصاحب الحجز.
      assert.equal(await row.getByRole("button", { name: "تغيير الموعد", exact: true }).count(), 0);
      await row.getByRole("button", { name: "إلغاء", exact: true }).click();
      await row.getByText(sarRe(60, "ستُحتسب رسوم بقيمة ") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «ستُحتسب رسوم بقيمة 60 ر.س» */).waitFor();
      // الوقت الباقي بالدقائق إن قلّ عن ساعة (كان يظهر «0 ساعة»).
      const warning = (await row.locator(".svc-confirm b.svc-coral").innerText()).trim();
      assert.match(warning, /على الموعد ((?:[1-9]\d* )?(?:دقيقة واحدة|دقيقتان|دقائق|دقيقة|ساعة واحدة|ساعتان|ساعات|ساعة))،/, `التنبيه: ${warning}`);
      await shot(s, "late-cancel-warning");
      await row.getByRole("button", { name: "إلغاء الحجز", exact: true }).click();
      await row.locator(".svc-pill", { hasText: "إلغاء متأخر" }).waitFor();
      await eventually(async () => {
        const b = await docData(`bookings/${ids.walkIn}`);
        assert.deepEqual([b.status, b.fee], ["late_cancelled", 60]);
        const account = await docData(`visitorAccounts/${ids.visitor}`);
        assert.deepEqual((account.charges || []).map((c) => [c.kind, c.amount]), [["late_cancel", 60]]);
        assert.equal(await slotCount(ids.visit, ids.walkInSlot.date, ids.walkInSlot.time), 0);
      });
    });
    await step("visitor: the unpaid fee blocks new bookings and shows in «حسابي»", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await page.locator(".svc-bad", { hasText: "لا يمكنك حجز موعد جديد" }).waitFor();
      assert.equal(await page.getByRole("button", { name: "احجز موعدًا", exact: true }).count(), 0);
      await shot(s, "blocked");
      await tab(page, "حسابي");
      // إسطبلي (الجولة ٢٥): يعرض حساب الزائر المبلغ بأرقام لاتينية كبقية مبالغ التطبيق، مع وحدة العملة.
      // إسطبلي (الجولة ٢٩): وبمنزلتين كبقية المبالغ («60.00 ر.س»)، والرقم معزول الاتجاه (U+2066…U+2069).
      await page.locator(".svc-big").filter({ hasText: /^⁦?60\.00⁩? ر\.س$/ }).waitFor();
      await shot(s, "balance");
    });
  });

  // ---------------- ٧) الموظف مرة أخرى: تسجيل دفعة الزائر ----------------
  await session("staff-2", "موظف", async (s) => {
    const { page } = s;
    await step("staff: records the visitor's payment in «حسابات الزوار»", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await servicesTab(page, "حسابات الزوار");
      const card = page.locator("section.card", { hasText: "نورة الزائرة" });
      await card.locator(".svc-price", { hasText: "60" }).waitFor();
      await card.getByText("ولا يمكنه الحجز حتى سدادها", { exact: false }).waitFor();
      await card.locator(".svc-acc-head").click();
      assert.equal(await card.getByLabel("مبلغ الدفعة").inputValue(), "60");
      await shot(s, "payment-form");
      const pay = card.getByRole("button", { name: "تسجيل الدفعة", exact: true });
      const amount = card.getByLabel("مبلغ الدفعة");
      const paymentIds = [];
      const activePayments = async () => {
        const account = await docData(`visitorAccounts/${ids.visitor}`);
        return (account.payments || []).filter((p) => !p.void);
      };
      const paymentRoute = "**/operate";
      // أول طلب ينقطع قبل الخادم، والثاني يُسجّل في الخادم لكن رده لا يصل، والثالث إعادة للمبلغ نفسه.
      const cutPayment = async (route) => {
        const command = route.request().postDataJSON()?.data;
        if (command?.action !== "visitor.payment") return route.continue();
        paymentIds.push(command.requestId);
        if (paymentIds.length === 1) return route.abort("internetdisconnected");
        if (paymentIds.length === 2) {
          await route.fetch();
          return route.abort("connectionreset");
        }
        await route.continue();
      };
      await page.route(paymentRoute, cutPayment);
      try {
        await amount.fill("20");
        await pay.click();
        // إسطبلي (س-44، D-133): العملية التي لم يصل ردها لا يُجزم بأنها لم تصل.
        const offline = page.getByText("ولم يتأكد إرسال العملية. تحقق من الإنترنت ثم أعد المحاولة", { exact: false });
        await offline.waitFor();
        assert.deepEqual(await activePayments(), [], "الانقطاع قبل الإرسال لا يسجل دفعة");

        await pay.click();
        await eventually(async () => assert.equal(paymentIds.length, 2));
        await offline.waitFor();
        await eventually(async () => assert.deepEqual((await activePayments()).map((p) => p.amount), [20]));

        await pay.click();
        await eventually(async () => assert.equal(paymentIds.length, 3));
        await eventually(async () => assert.equal(await amount.inputValue(), "40"));
        assert.equal(new Set(paymentIds).size, 1, "معرّف السداد نفسه يبقى عبر الانقطاعين");
        assert.deepEqual((await activePayments()).map((p) => p.amount), [20], "إعادة إرسال السند لا تكرر الدفعة");
      } finally {
        await page.unroute(paymentRoute, cutPayment);
      }

      await amount.fill("40");
      await pay.click();
      await card.locator(".svc-pay").waitFor({ state: "detached" });
      // إسطبلي (الجولة ٣٢، E-16): «⁦0.00⁩ ر.س» يبدأ بعلامة العزل، كان النمط /^\s*0/.
      await card.locator(".svc-price", { hasText: new RegExp(`^\\s*${sarRe(0).source}`) }).waitFor();
      await eventually(async () => {
        const account = await docData(`visitorAccounts/${ids.visitor}`);
        const paid = (account.payments || []).filter((p) => !p.void);
        assert.deepEqual(paid.map((p) => [p.amount, p.method]), [[20, "cash"], [40, "cash"]]);
        const owed = (account.charges || []).filter((c) => !c.void).reduce((n, c) => n + c.amount, 0);
        assert.equal(owed - paid.reduce((n, p) => n + p.amount, 0), 0);
      });
      await shot(s, "payment-recorded");
    });

    await step("staff: books a new visitor and an owner's horse into the same slot, then cancels the owner booking", s, async () => {
      const service = await docData(`services/${ids.visit}`);
      const time = "12:00", dayIndex = 5, guest = "زائر فحص المواعيد", phone = "0557000041";
      const agree = "أُبلغ صاحب الحجز بالسياسة ووافق عليها";
      await servicesTab(page, "حجز جديد");
      const date = await bookSlot(page, { service: service.name, time, dayIndex, agree, before: async () => {
        await page.getByLabel("اسم الزائر").fill(guest);
        await page.getByLabel("الجوال").fill(phone);
        await page.getByText(sarRe(service.visitorPrice, "", " لكل جلسة") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «60 ر.س لكل جلسة» */).waitFor();
      } });
      await page.locator(".svc-ok").waitFor();
      const account = await one("visitorAccounts", { displayName: guest });
      const booking = await one("bookings", { visitorId: account.id, date, time });
      assert.deepEqual([account.phone, booking.serviceId, booking.status, booking.price, booking.createdBy, booking.who],
        ["966557000041", ids.visit, "confirmed", service.visitorPrice, ids.staff, "visitor"]);
      ids.guestBooking = booking.id;
      assert.equal(await slotCount(ids.visit, date, time), 1);
      await bookSlot(page, { service: service.name, time, dayIndex, agree, before: async () => {
        await button(page.getByRole("group", { name: "الحجز باسم" }), "مالك خيل").click();
        await page.getByRole("combobox", { name: /^الخيل/ }).selectOption(ids.najmah);
        await page.getByText("حجز مجاني لملاك الخيل", { exact: true }).waitFor();
      } });
      await page.locator(".svc-ok").waitFor();
      const owner = await one("bookings", { horseId: ids.najmah, date, time });
      assert.deepEqual([owner.serviceId, owner.ownerId, owner.createdBy, owner.price, owner.status, owner.who],
        [ids.visit, ids.najmahOwner, ids.staff, 0, "confirmed", "owner"]);
      await servicesTab(page, "الحجوزات");
      await page.locator(".svc-days button").nth(7 + dayIndex).click();
      const serviceGroup = page.locator(".svc-gap").filter({ has: page.locator("h3", { hasText: service.name }) });
      const slot = serviceGroup.locator(".svc-slotline").filter({ has: page.locator(".spread > b", { hasText: exact(time) }) });
      const capacity = async n => {
        assert.equal(await slotCount(ids.visit, date, time), n);
        await slot.locator(".spread > .svc-pill", { hasText: exact(`${n}/${service.capacity}`) }).waitFor();
      };
      await capacity(2);
      await slot.locator(".svc-bk", { hasText: guest }).getByText("مؤكد").waitFor();
      const row = slot.locator(".svc-bk", { hasText: owner.horseName });
      await button(row, "إلغاء").click();
      const reason = "إلغاء إداري تجريبي";
      await row.getByLabel("سبب الإلغاء").fill(reason);
      await button(row, "إلغاء الحجز").click();
      await row.locator(".svc-pill", { hasText: exact("ملغى") }).waitFor();
      const cancelled = await docData(`bookings/${owner.id}`);
      assert.deepEqual([cancelled.status, cancelled.cancelledByStaff, cancelled.cancelReason, cancelled.charged],
        ["cancelled", true, reason, 0]);
      await capacity(1);
    });

    await step("staff: future absence is refused, a started appointment records exactly one no-show fee", s, async () => {
      const b = await docData(`bookings/${ids.guestBooking}`);
      const guestRow = page.locator(".svc-bk", { hasText: b.visitorName });
      await guestRow.getByText("مؤكد").waitFor();
      assert.equal(await button(guestRow, "لم يحضر").count(), 0);
      await withOperator("demo-staff", "staff@demo.example", async (uid, operate) => {
        assert.equal(uid, ids.staff);
        await assert.rejects(operate({ action: "booking.attendance", id: ids.guestBooking, data: { attended: false }, requestId: "r3-too-early" }),
          e => e.code === "functions/failed-precondition" && /لم يحن موعد الحجز|لم يبدأ الموعد/.test(e.message));
      });
      assert.equal((await docData(`bookings/${ids.guestBooking}`)).status, "confirmed");
      assert.deepEqual((await docData(`visitorAccounts/${b.visitorId}`)).charges, []);
      // إقامة حالة الموعد الفائت دون انتظار خمسة أيام. ننقل التاريخ وعداد المكان معاً على المحاكي فقط.
      const past = day(-1);
      const slotRef = date => db.doc(inStable(`bookingSlots/${b.serviceId}_${date}`));
      assert.equal(await slotCount(b.serviceId, past, b.time), 0);
      const batch = db.batch();
      batch.update(db.doc(inStable(`bookings/${ids.guestBooking}`)), { date: past });
      batch.update(slotRef(b.date), { [`counts.${b.time}`]: 0 });
      batch.set(slotRef(past), { date: past, serviceId: b.serviceId, counts: { [b.time]: 1 } }, { merge: true });
      await batch.commit();
      await page.locator(".svc-days button").nth(6).click();
      // إسطبلي (الجولة ٣٢، C-01): «لم يحضر» يفتح خطوة «تسجيل عدم الحضور» بالاسم والمبلغ، ولا يُسجَّل شيء قبل زرها (كان ضغطة واحدة).
      await button(guestRow, "لم يحضر").click();
      const noShowBox = guestRow.getByRole("group", { name: "تسجيل عدم الحضور", exact: true });
      await noShowBox.getByText(b.visitorName, { exact: false }).waitFor();
      assert.equal((await docData(`bookings/${ids.guestBooking}`)).status, "confirmed", "لا تسجيل قبل التأكيد");
      await button(noShowBox, "تسجيل عدم الحضور").click();
      await guestRow.locator(".svc-line").filter({ hasText: sarRe(b.price, "رسوم ") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «رسوم 60 ر.س» */ }).waitFor();
      const saved = await docData(`bookings/${ids.guestBooking}`);
      assert.deepEqual([saved.status, saved.fee, saved.history.at(-1).by], ["no_show", b.price, ids.staff]);
      assert.equal(await slotCount(b.serviceId, past, b.time), 1);
      // D-128 (P-031): زر «إلغاء الرسوم» ظاهر للموظف كذلك؛ لا يلغيها هنا (يلغيها مالك الإسطبل في جلسة لاحقة)، والسبب إلزامي في الخادم.
      await button(guestRow, "إلغاء الرسوم").waitFor();
      await withOperator("demo-staff", "staff@demo.example", async (uid, operate) => {
        assert.equal(uid, ids.staff);
        await assert.rejects(operate({ action: "booking.fee.waive", id: ids.guestBooking, data: { reason: " " }, requestId: "r32-staff-waive" }),
          e => /أكمل سبب الإلغاء/.test(e.message));
      });
      assert.equal((await docData(`bookings/${ids.guestBooking}`)).feeWaiver, undefined);
      await servicesTab(page, "حسابات الزوار");
      const card = page.locator("section.card", { hasText: b.visitorName });
      await card.getByText("ولا يمكنه الحجز حتى سدادها", { exact: false }).waitFor();
      const ledger = await docData(`visitorAccounts/${b.visitorId}`);
      assert.deepEqual(ledger.charges.map(c => [c.bookingId, c.kind, c.amount]), [[ids.guestBooking, "no_show", b.price]]);
      assert.equal(await displayedAmount(card.locator(".svc-price")), b.price);
    });
    await step("staff: signs out from «حسابي» (no «تم الحفظ بنجاح»)", s, async () => {
      await menuItem(page, "حسابي");
      // رسالة نجاح الدفعة السابقة تبقى ٤ ثوانٍ؛ ننتظر اختفاءها كي نفحص الخروج وحده.
      await page.locator(".toast").waitFor({ state: "detached", timeout: 10000 });
      await page.locator("main").getByRole("button", { name: "تسجيل الخروج", exact: true }).click();
      await page.locator(".header-login").waitFor();
      await sleep(500);
      assert.equal(await page.locator(".toast", { hasText: "تم الحفظ بنجاح" }).count(), 0, "ظهرت «تم الحفظ بنجاح» بعد الخروج");
      // إسطبلي: بعد الخروج تظهر خيارات الضيف وحدها.
      await guestNav(page);
      assert.equal(await page.locator(".account-menu-toggle, .account-card").count(), 0);
      await shot(s, "signed-out");
    });
  });

  // اتصال آخر للمدير يحاكي تغيّر البيانات أثناء بقاء نموذج المستخدم مفتوحًا في المتصفح.
  const { initializeApp, deleteApp } = await import("firebase/app");
  const { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } = await import("firebase/auth");
  const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
  const peer = initializeApp({ apiKey: "demo-key", projectId: "demo-stables" }, "ui-e2e-quote");
  const auth = getAuth(peer);
  connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
  const functions = getFunctions(peer);
  connectFunctionsEmulator(functions, "127.0.0.1", emulators.functions.port);
  const operate = httpsCallable(functions, "operate");
  const manager = await step("quote: emulator manager is ready", null, async () => {
    const token = GoogleAuthProvider.credential(JSON.stringify({ sub: "demo-founder", email: "founder@demo.example", email_verified: true }));
    const { user } = await signInWithCredential(auth, token);
    assert.equal(user.uid, ids.founder);
  });

  const date = day(3), firstTime = "09:00", secondTime = "10:00";
  const visitFilter = { serviceId: ids.visit, visitorId: ids.visitor, date };
  let firstBooking;
  if (manager) await session("visitor-quote", "زائر", async (s) => {
    const { page } = s;
    await step("visitor: live price change requires fresh consent before booking", s, async () => {
      const service = await docData(`services/${ids.visit}`);
      assert.equal(service.visitorPrice, 60);
      await tab(page, "الخدمات والحجوزات");
      await page.locator("section.card", { hasText: service.name }).getByRole("button", { name: "احجز موعدًا" }).click();
      await page.locator(".svc-days button").nth(3).click();
      await page.locator(".svc-slots button").filter({ hasText: startsWith(firstTime) }).click();
      const consent = page.getByLabel("اطّلعت على السياسة وأوافق عليها");
      // إسطبلي (الجولة ٢٥): زر الزائر ومالك الخيل «إرسال طلب الحجز» لأن الحجز ينتظر تأكيد الإسطبل؛ «تأكيد الحجز» للفريق.
      const submit = page.getByRole("button", { name: /^إرسال طلب الحجز/ });
      await page.getByText(sarRe(60, "", " لكل جلسة") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «60 ر.س لكل جلسة» */).waitFor();
      const policy = await page.locator(".svc-policy").innerText();
      await consent.check();
      await eventually(async () => assert.ok(await submit.isEnabled()));
      await operate({ stableId: STABLE, action: "service.save", id: ids.visit, requestId: "ui-r2-price",
        data: { ...service, visitorPrice: 75 } });
      await page.getByRole("alert").filter({ hasText: "تغيّر السعر أو سياسة الحجز" }).waitFor();
      await page.getByText(sarRe(75, "", " لكل جلسة") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «75 ر.س لكل جلسة» */).waitFor();
      assert.equal(await page.locator(".svc-policy").innerText(), policy);
      assert.equal(await consent.isChecked(), false);
      assert.ok(await submit.isDisabled());
      assert.deepEqual(await find("bookings", visitFilter), []);
      await consent.check();
      await submit.click();
      await page.locator(".svc-ok").waitFor();
      firstBooking = await one("bookings", visitFilter);
      assert.deepEqual([firstBooking.time, firstBooking.price, firstBooking.status], [firstTime, 75, "pending"]);
    });
  });

  // إسطبلي (الجولة ٣٣، أمر أمجد: الوكيل والنائب): نائب مالك الإسطبل التجريبي «خالد النائب» (admin بلا primary) يدخل بزر العرض نفسه.
  // يرى «إلغاء الرسوم» على رسوم عدم الحضور غير المسددة قبل أن يلغيها مالك الإسطبل في الجلسة التالية (لا نلغيها هنا حتى يبقى فحص المالك كما هو)، والتقارير المالية.
  await session("deputy", "نائب مالك الإسطبل", async (s) => {
    const { page } = s;
    await step("deputy: «حسابي» shows «نائب مالك الإسطبل» and the finance «التقارير» section is visible", s, async () => {
      ids.deputy = (await one("users", { email: "deputy@demo.example" })).id;
      const stored = await docData(`users/${ids.deputy}`);
      assert.ok(stored.role === "admin" && stored.primary !== true, "النائب admin بلا primary");
      await menuItem(page, "حسابي");
      await page.locator(".account-card .pill").filter({ hasText: exact("نائب مالك الإسطبل") }).waitFor();
      await tab(page, "المالية");
      await button(page.getByRole("group", { name: "أقسام المالية" }), "التقارير").waitFor();
      await shot(s, "deputy-finance");
    });
    await step("deputy: «الأعضاء» invite types exclude «نائب مالك الإسطبل» and the stable owner's row has no controls", s, async () => {
      await menuItem(page, "الأعضاء");
      const types = page.getByRole("region", { name: "روابط الدعوة" }).getByLabel("نوع الدعوة");
      await types.waitFor();
      const options = (await types.locator("option").allInnerTexts()).map(flat);
      assert.ok(options.length > 0 && !options.includes("نائب مالك الإسطبل"), `أنواع الدعوة للنائب: ${options.join(" | ")}`);
      for (const kind of ["مالك خيل", "موظف", "وكيل المالك"]) assert.ok(options.includes(kind), `«${kind}» غائب من أنواع الدعوة: ${options.join(" | ")}`);
      const owner = page.locator("section.card").filter({ has: page.locator("p.ltr", { hasText: "founder@demo.example" }) });
      await owner.first().waitFor();
      assert.equal(await owner.count(), 1);
      for (const name of ["تغيير نوع العضوية", "اعتماد العضوية", "إيقاف", "تفعيل", "إزالة العضو"])
        assert.equal(await button(owner, name).count(), 0, `«${name}» ظاهر على صف مالك الإسطبل للنائب`);
      assert.equal(await owner.getByRole("button").count(), 0, "أزرار على صف مالك الإسطبل للنائب");
      await shot(s, "deputy-members");
    });
    if (ids.guestBooking) await step("deputy: sees «إلغاء الرسوم» on the unpaid no-show fee, and nothing is waived by looking", s, async () => {
      const b = await docData(`bookings/${ids.guestBooking}`);
      assert.deepEqual([b.status, b.fee, b.feeWaiver], ["no_show", b.price, undefined]);
      await tab(page, "الخدمات والحجوزات");
      await servicesTab(page, "الحجوزات");
      await page.locator(".svc-days button").nth(6).click();
      const row = page.locator(".svc-bk", { hasText: b.visitorName });
      await row.locator(".svc-line").filter({ hasText: sarRe(b.fee, "رسوم ") }).waitFor();
      await button(row, "إلغاء الرسوم").waitFor();
      assert.equal((await docData(`bookings/${ids.guestBooking}`)).feeWaiver, undefined);
      await shot(s, "deputy-waive-visible");
    });
  });

  await session("admin-review", "مالك الإسطبل", async (s) => {
    const { page } = s;
    await tab(page, "الخدمات والحجوزات");
    // إسطبلي: تبويب كتالوج الخدمات داخل قسم الخدمات والحجوزات.
      await servicesTab(page, "الخدمات");
    if (firstBooking) await step("admin: a new booking invalidates a stop review; both places are released after re-review", s, async () => {
      await page.locator(".svc-row", { hasText: "زيارة الإسطبل" }).getByRole("button", { name: "تعديل" }).click();
      const form = page.locator(".svc-form");
      await form.getByLabel(/الخدمة متاحة/).uncheck();
      const review = form.getByRole("button", { name: "مراجعة الحجوزات قبل الإيقاف" });
      const stop = form.getByRole("button", { name: "تأكيد إيقاف الخدمة" });
      await review.click();
      const details = form.locator("details");
      await details.locator("summary").click();
      assert.deepEqual(await details.locator("li bdi").allInnerTexts(), [`${shownDate(date)} · ${firstTime}`]);
      const otherId = "ui-r2-second-booking";
      await operate({ stableId: STABLE, action: "booking.create", requestId: otherId,
        data: { who: "visitor", visitorId: ids.visitor, serviceId: ids.visit, date, time: secondTime,
          acceptPolicy: true, expectedPrice: 75, expectedPolicy: firstBooking.policy.text } });
      await stop.click();
      await page.getByText(/تغيّرت الحجوزات أو لم تُراجع/).waitFor();
      assert.ok((await docData(`services/${ids.visit}`)).active);
      assert.deepEqual([(await docData(`bookings/${firstBooking.id}`)).status, (await docData(`bookings/${otherId}`)).status],
        ["pending", "confirmed"]);
      for (const time of [firstTime, secondTime]) assert.equal(await slotCount(ids.visit, date, time), 1);
      await review.click();
      await details.locator("summary").click();
      assert.deepEqual((await details.locator("li bdi").allInnerTexts()).sort(),
        [`${shownDate(date)} · ${firstTime}`, `${shownDate(date)} · ${secondTime}`]);
      const before = await docData(`visitorAccounts/${ids.visitor}`);
      await stop.click();
      await page.locator(".svc-row", { hasText: "زيارة الإسطبل" }).getByText("غير متاحة").waitFor();
      assert.equal((await docData(`services/${ids.visit}`)).active, false);
      for (const b of [firstBooking, { id: otherId, time: secondTime }]) {
        const saved = await docData(`bookings/${b.id}`);
        assert.deepEqual([saved.status, saved.serviceStopped, saved.cancelReason, saved.charged],
          ["cancelled", true, "أوقف الإسطبل هذه الخدمة", 0]);
        assert.equal(await slotCount(ids.visit, date, b.time), 0);
      }
      assert.deepEqual((await docData(`visitorAccounts/${ids.visitor}`)).charges, before.charges);
    });

    await step("admin: voiding only the 40-riyal visitor receipt restores that balance", s, async () => {
      await servicesTab(page, "حسابات الزوار");
      const card = page.locator("section.card", { hasText: "نورة الزائرة" });
      await card.locator(".svc-acc-head").click();
      const receipt = card.locator(".svc-line", { hasText: sarRe(40, "دفعة ") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «دفعة 40 ر.س» */ });
      const cancel = receipt.getByRole("button", { name: "إلغاء الدفعة", exact: true });
      await cancel.click();
      assert.ok(await cancel.isDisabled());
      const reason = "تصحيح سند تجريبي";
      await receipt.getByLabel("سبب إلغاء الدفعة").fill(reason);
      await cancel.click();
      await receipt.waitFor({ state: "detached" });
      assert.equal(await card.getByLabel("مبلغ الدفعة").inputValue(), "40");
      await card.getByText("ولا يمكنه الحجز حتى سدادها", { exact: false }).waitFor();
      const account = await docData(`visitorAccounts/${ids.visitor}`);
      assert.deepEqual(account.payments.map(p => [p.amount, !!p.void]), [[20, false], [40, true]]);
      assert.deepEqual([account.payments[1].voidReason, account.payments[1].voidedBy], [reason, ids.founder]);
      assert.deepEqual(account.charges.map(c => [c.amount, !!c.void]), [[60, false]]);
    });

    await step("admin: saves boarding default, a per-use service and a horse-specific price", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      // إسطبلي: تبويب كتالوج الخدمات داخل قسم الخدمات والحجوزات.
      await servicesTab(page, "الخدمات");
      const boarding = page.locator(".svc-row").filter({ has: page.getByText("الإيواء", { exact: true }) });
      const fee = (await docData(`horses/${ids.najmah}`)).boardingFee;
      await boarding.getByRole("button", { name: /تحديد السعر|تعديل/ }).click();
      const form = page.locator(".svc-form");
      await form.getByLabel("السعر الافتراضي بالشهر").fill("1725");
      await button(form, "حفظ الخدمة").click();
      await boarding.locator(".svc-price", { hasText: "1,725" }).waitFor();
      assert.equal((await docData("services/boarding")).price, 1725);
      assert.equal((await docData(`horses/${ids.najmah}`)).boardingFee, fee);
      const name = "عناية تجريبية بالحوافر";
      await button(page, "+ إضافة خدمة").click();
      await form.getByLabel("اسم الخدمة").fill(name);
      await form.getByLabel("سعر المرة").fill("45");
      await button(form, "حفظ الخدمة").click();
      const row = page.locator(".svc-row", { hasText: name });
      await row.locator(".svc-price", { hasText: "45" }).waitFor();
      const service = await one("services", { name });
      assert.deepEqual([service.kind, service.billing, service.price, service.active], ["horse", "per_use", 45, true]);
      ids.hoof = service.id;
      const horse = await openHorse(page);
      const panel = horse.getByRole("region", { name: "خدمات الخيل" });
      await button(panel, "تعديل الخدمات والأسعار").click();
      await panel.getByRole("checkbox", { name: startsWith(name) }).check();
      await panel.getByLabel(`سعر ${name}`).fill("36");
      await button(panel, "حفظ").click();
      await panel.locator("tr", { hasText: name }).getByText(sarRe(36) /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «36 ر.س» */).waitFor();
      const saved = await docData(`horses/${ids.najmah}`);
      assert.deepEqual(saved.services.find(x => x.serviceId === service.id).history.at(-1), { month: day(0).slice(0, 7), price: 36 });
      await button(horse,/^(إغلاق|رجوع)$/).click();
    });

    // إسطبلي (الجولة ٣٢، C-01، الصف 189 وأحكام المدير): مالك الإسطبل يرى «إلغاء الرسوم» على رسوم عدم حضور غير مسددة (الموظف لا يراه، القسم ٧)،
    // ويفتح خطوة «إلغاء رسوم عدم الحضور» بسبب إلزامي؛ لا يُرسل شيء قبل زرها. بعده يُلغى سطر الرسوم في حساب الزائر ويُرفع منع الحجز.
    if (ids.guestBooking) await step("admin: sees «إلغاء الرسوم» on the unpaid no-show fee and waives it with a written reason (C-01)", s, async () => {
      const b = await docData(`bookings/${ids.guestBooking}`);
      assert.deepEqual([b.status, b.fee, b.feeWaiver], ["no_show", b.price, undefined]);
      await tab(page, "الخدمات والحجوزات");
      await servicesTab(page, "الحجوزات");
      await page.locator(".svc-days button").nth(6).click();
      const row = page.locator(".svc-bk", { hasText: b.visitorName });
      await row.locator(".svc-line").filter({ hasText: sarRe(b.fee, "رسوم ") }).waitFor();
      await button(row, "إلغاء الرسوم").click();
      const box = row.getByRole("group", { name: "إلغاء رسوم عدم الحضور", exact: true });
      await box.getByText(b.visitorName, { exact: false }).waitFor();
      const send = button(box, "إلغاء الرسوم");
      assert.ok(await send.isDisabled(), "الإلغاء بلا سبب");
      await box.getByLabel("سبب الإلغاء (إلزامي)").fill("   ");
      assert.ok(await send.isDisabled(), "الإلغاء بسبب فارغ");
      assert.equal((await docData(`bookings/${ids.guestBooking}`)).feeWaiver, undefined, "لا إلغاء قبل التأكيد");
      const reason = "خطأ في تسجيل الحضور";
      await box.getByLabel("سبب الإلغاء (إلزامي)").fill(reason);
      await shot(s, "waive-fee-box");
      await send.click();
      await row.getByText(`أُلغيت رسوم عدم الحضور: ${reason}`, { exact: true }).waitFor();
      assert.equal(await button(row, "إلغاء الرسوم").count(), 0, "الزر باقٍ بعد الإلغاء");
      await eventually(async () => {
        const saved = await docData(`bookings/${ids.guestBooking}`);
        assert.deepEqual([saved.status, saved.fee, saved.feeWaiver?.reason, saved.feeWaiver?.by, saved.feeWaiver?.amount, saved.charged],
          ["no_show", b.fee, reason, undefined, b.fee, 0]);
        // إسطبلي (الجولة ٣٣، المراجعة ٧): سجل إلغاء الرسوم لا يحمل معرّف حساب الفريق (feeWaiver.by)، بل اسمه فقط (byName)؛ كان by === ids.founder.
        assert.ok(typeof saved.feeWaiver?.byName === "string" && saved.feeWaiver.byName.trim().length > 0, "اسم من ألغى الرسوم محفوظ");
        const ledger = await docData(`visitorAccounts/${b.visitorId}`);
        assert.deepEqual(ledger.charges.map(c => [c.bookingId, c.kind, c.amount, !!c.void, !!c.feeWaived, c.voidReason]),
          [[ids.guestBooking, "no_show", b.fee, true, true, reason]]);
      });
      await servicesTab(page, "حسابات الزوار");
      const card = page.locator("section.card", { hasText: b.visitorName });
      await card.locator(".svc-price").waitFor();
      assert.equal(await displayedAmount(card.locator(".svc-price")), 0);
      assert.equal(await card.getByText("ولا يمكنه الحجز حتى سدادها", { exact: false }).count(), 0, "منع الحجز باقٍ بعد إلغاء الرسوم");
      await shot(s, "fee-waived");
    });
  });
  await deleteApp(peer);
  await session("visitor-after-review", "زائر", async (s) => {
    const { page } = s;
    if (firstBooking) await step("visitor: both cancelled appointments appear in the stable notice", s, async () => {
      const notices = page.getByRole("status", { name: "تغييرات حجوزاتك" });
      for (const time of [firstTime, secondTime])
        await notices.getByRole("listitem").filter({ hasText: `${shownDate(date)} · ${time}` }).filter({ hasText: "زيارة الإسطبل" }).waitFor();
    });
    await step("visitor: voided receipt blocks booking again with 40 riyals outstanding", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      await page.locator(".svc-bad").filter({ hasText: sarRe(40, "بقيمة ") /* إسطبلي (الجولة ٣٢، E-16): بمنزلتين، كان «بقيمة 40 ر.س» */ }).waitFor();
      assert.equal(await page.getByRole("button", { name: "احجز موعدًا" }).count(), 0);
    });
  });
}

if (ready) {

  await session("staff-horse-service", "موظف", async s => {
    const { page } = s;
    await step("staff: records two uses at the horse price and the balance increases by the saved charge", s, async () => {
      const horse = await openHorse(page);
      const panel = horse.getByRole("region", { name: "خدمات الخيل" });
      assert.equal(await horse.locator(".hc-result, [data-figure=cost]").count(),0,"لا ملخص ربح أو تكلفة شاملة في ملف الخيل للموظف");
      ids.balanceBeforeUse = await horseBalance(horse);
      // إسطبلي: «بالمرة» تُقرأ «أبدًا» بالعامية، فصارت «حسب عدد المرات» (قرار أمجد).
      await button(panel, "تسجيل خدمة حسب عدد المرات").click();
      const form = panel.locator(".svc-record");
      await form.getByRole("combobox", { name: /^الخدمة/ }).selectOption(ids.hoof);
      await form.getByLabel(/^الكمية/).fill("2");
      assert.equal(await displayedAmount(form.locator("p b")), 72);
      await button(form, "تسجيل").click();
      const line = panel.locator(".svc-charge", { hasText: "عناية تجريبية بالحوافر" });
      await line.waitFor();
      const horseDoc = await docData(`horses/${ids.najmah}`);
      const charges = horseDoc.serviceCharges.filter(c => c.serviceId === ids.hoof);
      assert.equal(charges.length, 1);
      const [charge] = charges;
      assert.deepEqual([charge.unitPrice, charge.quantity, charge.amount, charge.createdBy], [36, 2, 72, ids.staff]);
      assert.equal(await displayedAmount(line.locator(".spread b")), charge.amount);
      // إسطبلي: بيانات العرض صارت فيها هللات (الجولة السابعة)، فالجمع العشري يعطي 284.46000000000004؛ المقارنة بالهللة لا تخفف الفحص.
      await eventually(async () => assert.equal(Math.round(await horseBalance(horse) * 100), Math.round((ids.balanceBeforeUse + charge.amount) * 100)));
      // إسطبلي (D-128، P-025): الموظف يلغي ما سجّله بنفسه في يومه، فالزر ظاهر له هنا (كان لمالك الإسطبل وحده).
      assert.equal(await button(line, "إلغاء التسجيل").count(), 1);
      ids.charge = charge.id;
    });
  });

  await session("admin-operations", "مالك الإسطبل", async s => {
    const { page } = s;

    await step("admin: registers, promotes, disables and removes a member with an active session", s, async () => {
      const name = "عضو فحص الإدارة", email = "member-round-three@demo.example";
      await withOperator("member-round-three", email, async (uid, operate, call) => {
        const member = () => docData(`users/${uid}`);
        const index = async () => (await db.doc(`users/${uid}/memberships/${STABLE}`).get()).data();
        const card = namedCard(page, name);
        const check = async (role, disabled, label) => {
          await card.locator(".pill", { hasText: exact(label) }).waitFor();
          const stored = await member();
          assert.deepEqual([stored.role, stored.disabled, stored.membershipApproved], [role, disabled, true]);
          // إسطبلي (الجولة ٣٢، D-06، الصف 50): فهرس العضوية يحمل primary (false لغير منشئ الإسطبل)، كان بلا هذا الحقل.
          assert.deepEqual(await index(), { stableName: "إسطبل الريان", role, disabled, primary: false });
        };
        await menuItem(page, "الأعضاء");
        await button(page, "تسجيل عضو").click();
        const form = dialog(page, "تسجيل عضو جديد");
        await form.getByLabel(/الاسم الكامل/).fill(name);
        await form.getByLabel(/رقم الجوال/).fill("0557000022");
        await form.getByLabel(/بريد حساب العضو/).fill(email);
        await form.getByRole("combobox", { name: /^نوع العضوية/ }).selectOption("viewer");
        await submitForm(form);
        // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٨: «نائب مالك الإسطبل» بدل «نائب المدير»، و«وكيل المالك» بدل «مشاهد».
        await check("viewer", false, "وكيل المالك");
        await button(card, "تغيير نوع العضوية").click();
        const edit = dialog(page, "بيانات العضوية");
        await edit.getByRole("combobox", { name: /^نوع العضوية/ }).selectOption("admin");
        await submitTypeChange(edit);
        await check("admin", false, "نائب مالك الإسطبل");
        await assert.rejects(call("stableInvites", { action:"create", role:"admin" }), /لمالك الإسطبل/);
        await assert.rejects(call("manageMember", { action:"disable", id:ids.founder }), /مالك الإسطبل|لمالك الإسطبل/);
        await button(card, "تغيير نوع العضوية").click();
        await edit.getByRole("combobox", { name: /^نوع العضوية/ }).selectOption("employee");
        await submitTypeChange(edit);
        await check("employee", false, "موظف");
        await assert.rejects(operate({ action:"finance.snapshot", requestId:"round5-no-report" }), /لمالك الإسطبل/);
        const command = { action: "owner.save", data: { displayName: "مالك فحص العضوية", phoneNumber: "0557000023" } };
        await operate({ ...command, requestId: "r3-member-enabled" });
        assert.equal((await docData("owners/r3-member-enabled")).displayName, command.data.displayName);
        await button(card, "إيقاف").click();
        await submitForm(dialog(page, "إيقاف العضو"), "تأكيد العملية");
        await check("employee", true, "موقوف");
        await assert.rejects(operate({ ...command, requestId: "r3-member-disabled" }),
          e => e.code === "functions/failed-precondition" && /الحساب معطل أو محذوف/.test(e.message));
        assert.equal(await docData("owners/r3-member-disabled"), undefined);
        assert.equal(await docData("activities/r3-member-disabled"), undefined);
        await button(card, "تفعيل").click();
        await submitForm(dialog(page, "تفعيل العضو"), "تأكيد العملية");
        await check("employee", false, "موظف");
        await button(card, "تغيير نوع العضوية").click();
        await edit.getByRole("combobox", { name: /^نوع العضوية/ }).selectOption("owner");
        await edit.getByLabel(/ربط بسجل مالك/).selectOption("r3-member-enabled");
        await submitTypeChange(edit);
        await check("owner", false, "مالك خيل");
        assert.equal((await member()).ownerRecordId, "r3-member-enabled");
        assert.equal((await docData("owners/r3-member-enabled")).linkedUserId, uid);
        await button(card, "إزالة العضو").click();
        await submitForm(dialog(page, "إزالة العضو"), "إزالة العضو" /* إسطبلي (الجولة ٣٢، DC-01، الجدول الصف 32): زر خطر باسم الفعل، كان «تأكيد العملية» */);
        await card.waitFor({ state: "detached" });
        assert.deepEqual([(await member()).deleted, (await member()).disabled, await index()], [true, true, undefined]);
        assert.equal((await docData("owners/r3-member-enabled")).linkedUserId, "");
      });
    });

    await step("admin: voids the recorded use, restores the balance and stops the service", s, async () => {
      const horse = await openHorse(page);
      const line = horse.locator(".svc-charge", { hasText: "عناية تجريبية بالحوافر" });
      await button(line, "إلغاء التسجيل").click();
      const reason = "تصحيح استخدام تجريبي";
      await line.getByLabel("سبب الإلغاء").fill(reason);
      await button(line.locator(".svc-confirm"), "إلغاء التسجيل").click();
      await line.getByText(`ملغاة: ${reason}`).waitFor();
      const stored = (await docData(`horses/${ids.najmah}`)).serviceCharges.find(c => c.id === ids.charge);
      assert.deepEqual([stored.cancelled, stored.cancelReason, stored.cancelledBy, stored.amount], [true, reason, ids.founder, 72]);
      assert.equal(await horseBalance(horse), ids.balanceBeforeUse);
      await button(horse,/^(إغلاق|رجوع)$/).click();
      await tab(page, "الخدمات والحجوزات");
      // إسطبلي: تبويب كتالوج الخدمات داخل قسم الخدمات والحجوزات.
      await servicesTab(page, "الخدمات");
      const row = page.locator(".svc-row", { hasText: "عناية تجريبية بالحوافر" });
      await button(row, "تعديل").click();
      const form = page.locator(".svc-form");
      await form.getByLabel(/^الخدمة متاحة/).uncheck();
      await button(form, "حفظ الخدمة").click();
      await row.getByText("غير متاحة").waitFor();
      assert.equal((await docData(`services/${ids.hoof}`)).active, false);
      const detail = await openHorse(page);
      // إسطبلي: «بالمرة» تُقرأ «أبدًا» بالعامية، فصارت «حسب عدد المرات» (قرار أمجد).
      await button(detail, "تسجيل خدمة حسب عدد المرات").click();
      const options = detail.locator(".svc-record select option");
      await options.first().waitFor({ state: "attached" });
      assert.ok(!(await options.evaluateAll(list => list.map(o => o.value))).includes(ids.hoof));
      await button(detail,/^(إغلاق|رجوع)$/).click();
    });


    await step("admin: saves a monthly horse service and reopens the booking service with the edited schedule and price", s, async () => {
      await tab(page, "الخدمات والحجوزات");
      // إسطبلي: تبويب كتالوج الخدمات داخل قسم الخدمات والحجوزات.
      await servicesTab(page, "الخدمات");
      const form = page.locator(".svc-form"), name = "رعاية شهرية تجريبية";
      await button(page, "+ إضافة خدمة").click();
      // إسطبلي: اسم المجموعة «احتساب الخدمة».
      await button(form.getByRole("group", { name: "احتساب الخدمة" }), "شهرية ثابتة").click();
      await form.getByLabel("اسم الخدمة").fill(name);
      await form.getByLabel("السعر بالشهر").fill("88");
      await button(form, "حفظ الخدمة").click();
      const monthly = page.locator(".svc-row", { hasText: name });
      await monthly.getByText("شهرية ثابتة", { exact: true }).waitFor();
      const saved = await one("services", { name });
      assert.equal(await displayedAmount(monthly.locator(".svc-price")), saved.price);
      assert.deepEqual([saved.billing, saved.price], ["monthly", 88]);
      await button(monthly, "تعديل").click();
      await form.getByLabel("السعر بالشهر").fill("91");
      await button(form, "حفظ الخدمة").click();
      await monthly.locator(".svc-price", { hasText: "91" }).waitFor();
      assert.equal((await docData(`services/${saved.id}`)).price, 91);
      const row = page.locator(".svc-row", { hasText: "زيارة الإسطبل" });
      await row.getByText("غير متاحة", { exact: true }).waitFor();
      await button(row, "تعديل").click();
      await form.getByLabel(/^الخدمة متاحة/).check();
      await form.getByLabel("سعر الزائر").fill("81");
      await form.getByLabel(/^عدد الأشخاص/).fill("3");
      await form.getByLabel("من الساعة").fill("08:30");
      await button(form, "حفظ الخدمة").click();
      // إسطبلي (الجولة ٢٥): عدد الأشخاص بصيغته العربية وبأرقام لاتينية.
      await row.getByText("3 أشخاص في الموعد").waitFor();
      const visit = await docData(`services/${ids.visit}`);
      assert.deepEqual([visit.active, visit.capacity, visit.from, visit.visitorPrice], [true, 3, "08:30", 81]);
      assert.equal(await displayedAmount(row.locator(".svc-price")), visit.visitorPrice);
      await row.getByText(`${visit.from}–${visit.to}`, { exact: true }).waitFor();
      assert.equal(await row.getByText("غير متاحة").count(), 0);
    });
    await step("admin: allocates a horse expense to its owner, pays part and voids only that payment", s, async () => {
      const horse = await openHorse(page);
      const before = await horseBalance(horse);
      await button(horse, "إضافة مصروف").click();
      // إسطبلي (الجولة ٣٣، الصف 108): عنوان نافذة مصروف الخيل «مصروف على الخيل · …» (كان «مصروف خاص · …»).
      const form = dialog(page, "مصروف على الخيل · نجمة الصحراء"), name = "فحص خيل تجريبي";
      await form.getByLabel(/اسم المصروف/).fill(name);
      await form.getByLabel(/التكلفة/).fill("83.50");
      await form.getByLabel(/^على من؟/ /* إسطبلي (الجولة ٣٢، A-18، الصف 108): السؤال «على من؟»، كان «من يتحمله» */).selectOption("owner");
      await submitForm(form);
      const expense = await one("expenses", { name });
      assert.deepEqual([expense.cost, expense.chargedTo, expense.horseIds, expense.allocations],
        [83.5, "owner", [ids.najmah], { [ids.najmah]: 83.5 }]);
      const detail = await openHorse(page);
      // إسطبلي: مقارنة بالهللة لأن بيانات العرض فيها كسور (انظر فحص الموظف أعلاه).
      assert.equal(Math.round(await horseBalance(detail) * 100), Math.round((before + expense.cost) * 100));
      await button(detail,/^(إغلاق|رجوع)$/).click();
      await tab(page, "المالية");
      const card = namedCard(page, name);
      await card.locator("p.muted", { hasText: "نجمة الصحراء" }).waitFor();
      await button(card, "تسجيل سداد مصروف").click();
      const pay = dialog(page, `سداد ${name}`);
      await pay.getByLabel(/المبلغ المدفوع/).fill("23.50");
      await submitForm(pay);
      const receipt = page.locator(".payment-record", { hasText: name });
      await receipt.waitFor();
      const saved = await one("expensePayments", { expenseId: expense.id });
      assert.deepEqual([saved.status, saved.amount, saved.performedBy], ["paid", 23.5, ids.founder]);
      assert.equal(await displayedAmount(receipt.locator(".spread b").last()), saved.amount);
      // إسطبلي (الجولة ٣٢، B-01): بطاقة المصروف «دُفع:» و«غير مسدد» (كانت «تم السداد:» و«المتبقي»)؛ يُفحص المدفوع أيضًا.
      assert.match(plain(await card.locator(".payment-summary").innerText()), /دُفع:\s*23\.50[\s\S]*غير مسدد\s+60\.00/);
      await button(receipt, "إلغاء السداد").click();
      const cancel = dialog(page, "إلغاء سداد مسجل"), reason = "تصحيح سداد تجريبي";
      await cancel.getByLabel(/سبب الإلغاء/).fill(reason);
      await submitForm(cancel);
      await receipt.getByText(`سداد ملغى: ${reason}`).waitFor();
      const voided = await docData(`expensePayments/${saved.id}`);
      assert.deepEqual([voided.status, voided.voidReason, voided.voidedBy, voided.amount], ["void", reason, ids.founder, 23.5]);
      assert.match(plain(await card.locator(".payment-summary").innerText()), /دُفع:\s*0\.00[\s\S]*غير مسدد\s+83\.50/ /* إسطبلي (الجولة ٣٢، B-01): كان «تم السداد:» و«المتبقي» */);
      assert.equal((await docData(`expenses/${expense.id}`)).cost, 83.5);
    });
    await step("admin: edits and deletes an unlinked operating expense and verifies the monthly total", s, async () => {
      await tab(page, "المالية");
      const total = page.locator(".expense-total strong");
      const before = await displayedAmount(total);
      const name = "مصروف مؤقت للفحص";
      await button(page, "إضافة مصروف").click();
      const create = dialog(page, "مصروف جديد");
      await create.getByLabel(/اسم المصروف/).fill(name);
      await create.getByLabel(/التكلفة/).fill("30");
      await create.getByLabel(/التكرار/).selectOption("once");
      await submitForm(create);
      const card = namedCard(page, name);
      await button(card, "تعديل").click();
      const form = dialog(page, "تعديل مصروف");
      assert.equal(await form.getByLabel(/التكلفة/).inputValue(), "30");
      await form.getByLabel(/التكلفة/).fill("46.25");
      await submitForm(form);
      const expense = await one("expenses", { name });
      assert.equal(expense.cost, 46.25);
      await eventually(async () => assert.equal(await displayedAmount(card.locator(".spread > b").first()), expense.cost));
      // إسطبلي: مقارنة بالهللة لأن بيانات العرض فيها كسور.
      assert.equal(Math.round(await displayedAmount(total) * 100), Math.round((before + expense.cost) * 100));

      await button(card, "تعديل").click();
      await form.getByLabel(/التكرار/).selectOption("monthly");
      await submitForm(form);
      await button(card, "تعديل بداية الاحتساب").click();
      const start = dialog(page, "بداية احتساب المصروف");
      const from = day(0), reason = "بدء الاستحقاق التجريبي";
      await start.getByLabel(/تاريخ بداية الاحتساب/).fill(from);
      await start.getByLabel(/سبب التعديل/).fill(reason);
      await submitForm(start);
      const changed = await docData(`expenses/${expense.id}`);
      assert.deepEqual([changed.frequency, changed.accrualStartDate, changed.accrualHistory.at(-1).reason], ["monthly", from, reason]);
      await button(card, "تعديل بداية الاحتساب").click();
      assert.equal(await start.getByLabel(/تاريخ بداية الاحتساب/).inputValue(), changed.accrualStartDate);
      await button(start,/^(إغلاق|رجوع)$/).click();
      await button(card, "حذف").click();
      await submitForm(dialog(page, "حذف المصروف"), "حذف المصروف" /* إسطبلي (الجولة ٣٢، DC-01، الجدول الصف 32): زر خطر باسم الفعل، كان «تأكيد العملية» */);
      await card.waitFor({ state: "detached" });
      assert.equal(await docData(`expenses/${expense.id}`), undefined);
      assert.equal(await displayedAmount(total), before);
    });
    await step("admin: saves the displayed monthly expense total as a report", s, async () => {
      await tab(page, "المالية");
      const month = await page.getByLabel("شهر المصروف").getAttribute("data-month");
      const total = await displayedAmount(page.locator(".expense-total strong"));
      // إسطبلي: حفظ تقرير الشهر في قسم التقارير داخل المالية.
      await button(page.getByRole("group", { name: "أقسام المالية" }), "التقارير").click();
      assert.equal(await page.getByLabel("شهر التقرير").getAttribute("data-month"), month);
      const report = page.locator("details.card").filter({ has: page.locator("summary", { hasText: /^تقرير / }) });
      await report.locator("summary").click();
      // إسطبلي (الجولة ٣٣، B-06): زر «حفظ تقرير الشهر» صار في الصفحة قبل «تقرير الشهر» المطوي (لا داخله)، ونص التأكيد ينتهي
      // بـ«يُحفظ تقرير الشهر مرة واحدة ولا يُستبدل.» (إسطبلي، الجولة ٣٣، الإصلاح: الحفظ لا يقفل الشهر).».
      assert.equal(await button(report, "حفظ تقرير الشهر").count(), 0, "الزر خارج «تقرير الشهر» المطوي");
      await button(page.locator("main"), "حفظ تقرير الشهر").click();
      const confirmSave = dialog(page, "حفظ تقرير الشهر");
      assert.match((await confirmSave.innerText()).replace(/\s+/g, " "), /يُحفظ تقرير الشهر مرة واحدة ولا يُستبدل\./);
      await submitForm(confirmSave, "تأكيد العملية");
      const label = report.getByText("مجموع الالتزامات المقدرة عند الحفظ", { exact: false });
      await label.waitFor();
      const saved = await docData(`financialReports/${month}`);
      // إسطبلي: بطاقة المصروفات صارت «الرواتب والتشغيل» وحدها، ومشتريات المخزون ومصروفات على المالك منفصلة (الجولة ١٠ب).
      // الالتزامات المقدرة = الرواتب والتشغيل + مصروفات على المالك + مشتريات المخزون.
      assert.equal(Math.round(saved.summary.other * 100), Math.round(total * 100));
      assert.equal(Math.round(saved.summary.plannedPayments * 100), Math.round((saved.summary.other + saved.summary.recoveries + saved.summary.purchases) * 100));
      assert.deepEqual([saved.month, saved.createdBy], [month, ids.founder]);
      assert.equal(await displayedAmount(label.locator("b")), saved.summary.plannedPayments);
      assert.equal(await button(page.locator("main"), "حفظ تقرير الشهر").count(), 0);
    });

    await step("admin: skips one feeding, checks out the horse and restores its stay history", s, async () => {
      let horse = await openHorse(page);
      const before = await docData(`horses/${ids.najmah}`);
      const mealId = before.feeding[0].mealTypeId;
      const meal = await docData(`mealTypes/${mealId}`);
      const title = `تخطي موعد · ${before.name} · ${meal.name}`;
      const reason = "استثناء وجبة تجريبي";
      const skip = async () => {
        await button(horse, "تخطي موعد").first().click();
        return dialog(page, title);
      };
      let form = await skip();
      const date = day(0);
      await form.getByLabel(/موعد الوجبة/).selectOption(date);
      await form.getByLabel(/سبب التخطي/).fill(reason);
      await submitForm(form);
      const saved = await docData(`horses/${ids.najmah}`);
      const skips = saved.feedingSkips.filter(x => x.mealTypeId === mealId && x.date === date);
      assert.deepEqual(skips.map(x => [x.reason, x.performedBy]), [[reason, ids.founder]]);
      horse = await openHorse(page);
      form = await skip();
      assert.equal(await form.locator(`option[value="${date}"]`).count(), 0);
      await button(form,/^(إغلاق|رجوع)$/).click();
      horse = await openHorse(page);
      await button(horse, "إخراج الخيل").click();
      form = dialog(page, "إخراج الخيل");
      await form.getByLabel(/تاريخ الخروج/).fill(date);
      // إسطبلي (D-107): لو رسوم إيواء شهر الخروج مدفوعة (بيانات العرض تسدد جزءًا من الشهر الحالي يوم ٥)، يختار مالك الإسطبل كل مرة.
      // هنا «لا يُسترد شيء»، فيبقى الشهر كاملًا ويُحفظ الاختيار على الخيل. ولو لم يُدفع شيء من شهر الخروج لا يظهر السؤال ولا يُحفظ اختيار.
      // الاسم المقروء للقائمة يشمل نص التلميح وخيارها، فيُعثر عليها بحقلها.
      const prepaidQuestion = form.locator("label.field", { hasText: "رسوم شهر الخروج مدفوعة، فما العمل بالمتبقي؟" }).locator("select");
      const prepaidAsked = await prepaidQuestion.waitFor({ state: "visible", timeout: 3000 }).then(() => true, () => false);
      if (prepaidAsked) {
        assert.match(flat(await form.innerText()), /المتبقي من \S+ \d{4}: [\d,.]+ ر\.س/);
        await prepaidQuestion.selectOption("keep");
      }
      await submitForm(form);
      const horseCard = page.locator(".horse-card", { hasText: before.name });
      await horseCard.waitFor({ state: "detached" });
      await button(page, "الأرشيف").click();
      await horseCard.locator(".pill", { hasText: exact("مؤرشف") }).waitFor();
      const archived = await docData(`horses/${ids.najmah}`);
      assert.deepEqual([archived.status, archived.previousStatus, archived.exitReason, archived.stayPeriods.at(-1).exitDate],
        ["archived", before.status, "customer_request", date]);
      assert.deepEqual([archived.prepaidExit?.choice, archived.prepaidExit?.by], prepaidAsked ? ["keep", ids.founder] : [undefined, undefined]);
      await horseCard.click();
      await button(dialog(page, before.name), "استعادة الخيل").click();
      // إسطبلي (D-125): الاستعادة تسأل عن تاريخ الرجوع، والافتراضي اليوم.
      const restoring = dialog(page, "استعادة الخيل");
      await restoring.getByLabel(/تاريخ رجوع الخيل/).fill(date);
      await submitForm(restoring);
      await horseCard.waitFor({ state: "detached" });
      await button(page, "النشطة").click();
      await horseCard.locator(".pill", { hasText: exact("إيواء وتشبيه") }).waitFor();
      const restored = await docData(`horses/${ids.najmah}`);
      assert.deepEqual([restored.status, restored.exitDate, restored.stayPeriods], [before.status, null, [...archived.stayPeriods.slice(0, -1), { ...archived.stayPeriods.at(-1), exitReason: archived.exitReason, ...(archived.exitNote ? { exitNote: archived.exitNote } : {}) }, { entryDate: date }]]);
    });
    await step("admin: edits an inventory item, values opening stock, issues it and deletes the empty item", s, async () => {
      await tab(page, "المخزون");
      await button(page, "تسجيل صنف").click();
      const form = dialog(page, "تسجيل صنف"), name = "ألياف فحص المخزون";
      await form.getByLabel(/اسم الصنف/).fill(name);
      await submitForm(form);
      // إسطبلي: يفتح اسم الصنف تفاصيله وحركاته.
      await button(page.locator("main"), name).click();
      const item = await one("mealTypes", { name }), card = dialog(page, name);
      await button(card, "تعديل الصنف").click();
      const edit = dialog(page, "تعديل صنف");
      await edit.getByLabel(/حد التنبيه/).fill("3");
      await submitForm(edit);
      await eventually(async () => assert.match(plain(await card.innerText()), /حد التنبيه 3 ·/));
      assert.equal((await docData(`mealTypes/${item.id}`)).minThreshold, 3);
      // الصنف الجديد يبدأ برصيد صفر. نحاكي دفعة قديمة غير مسعّرة ليظهر مسار اعتمادها.
      const batchId = `opening_${item.id}`;
      await db.doc(inStable(`mealTypes/${item.id}`)).update({ currentStock: 4, feedBatches: [{
        id: batchId, quantity: 4, remaining: 4, unvalued: true, valueCents: 0, remainingCents: 0, receivedAt: day(-5),
      }] });
      // إسطبلي (الجولة ٢٥): القاموس «المتوفر» و«الصرف التلقائي» و«جرد المخزون» و«صرف يدوي» بدل «الرصيد» و«الخصم» و«المطابقة» و«صرف استثنائي».
      await button(card, "اعتماد قيمة المخزون").click();
      const value = dialog(page, `اعتماد قيمة مخزون قديم · ${name}`), reason = "مرجع افتتاحي تجريبي";
      const quantity = value.getByLabel(/كمية هذه الدفعة/);
      assert.equal(await quantity.inputValue(), "4");
      assert.ok(await quantity.evaluate(input => input.checkValidity()), "الكمية الكاملة صالحة");
      await quantity.fill("1.23456789");
      assert.ok(await quantity.evaluate(input => input.checkValidity()), "يسمح بثماني منازل عشرية");
      await quantity.fill("4");
      await value.getByLabel(/تاريخ الدفعة الأصلية/).fill(day(-5));
      await value.getByLabel(/قيمة الكمية/).fill("52");
      await value.getByLabel(/مرجع القيمة/).fill(reason);
      await submitForm(value);
      // إسطبلي: «المتبقي» محجوزة لمال الملاك، فصارت قيمة المخزون «المتوفر» (الجولة ١٠ب).
      await eventually(async () => assert.match(plain(await card.innerText()), /قيمة المخزون المسعّر المتوفر: 52\.00 ر.س/));
      const priced = await docData(`mealTypes/${item.id}`);
      assert.equal(priced.currentStock, 4);
      assert.deepEqual(priced.feedBatches.map(b => [b.remaining, b.remainingCents, !!b.unvalued]), [[4, 5200, false]]);
      const tx = await one("inventoryTransactions", { mealTypeId: item.id, movementKind: "opening_valuation" });
      assert.deepEqual([tx.quantity, tx.total, tx.balance, tx.reason, tx.amount], [4, 52, 4, reason, 0]);
      await button(card, "صرف يدوي").click();
      const issue = dialog(page, `صرف من ${name}`);
      await issue.getByLabel(/^الكمية/).fill("4");
      await issue.getByLabel(/سبب الحركة/).fill("صرف الرصيد التجريبي");
      await submitForm(issue);
      // إسطبلي: حالة الصنف الفارغ «نفد» حسب القاموس، والرصيد السالب «عجز يحتاج جردًا» (الجولة ١٤).
      await card.getByText("نفد", { exact: true }).waitFor();
      assert.equal((await docData(`mealTypes/${item.id}`)).currentStock, 0);
      assert.equal((await one("inventoryTransactions", { mealTypeId: item.id, type: "remove" })).balance, 0);
      await button(card, "حذف").click();
      await submitForm(dialog(page, "حذف الصنف"), "حذف الصنف" /* إسطبلي (الجولة ٣٢، DC-01، الجدول الصف 32): زر خطر باسم الفعل، كان «تأكيد العملية» */);
      await card.waitFor({ state: "detached" });
      // إسطبلي (D-141، P-051): صنف له حركات يُؤرشف باسمه، ويختفي من القائمة.
      const kept = await docData(`mealTypes/${item.id}`);
      assert.deepEqual([kept.name, kept.archived, kept.currentStock], [name, true, 0]);
      assert.equal(await button(page.locator("main"), name).count(), 0);
    });

    await step("admin: saves and removes both kinds of terms and checks every stored version", s, async () => {
      await menuItem(page, "حسابي");
      await button(page.locator("main"), "الشروط والأحكام").click();
      const editor = dialog(page, "الشروط والأحكام");
      const readTerms = async () => (await db.doc(`stableTerms/${STABLE}`).get()).data() || {};
      for (const [kind, label] of [["visit", "شروط وأحكام الزيارة والحجز"], ["boarding", "شروط وأحكام الإيواء"]]) {
        const section = editor.getByRole("region", { name: label, exact: true });
        const field = section.getByRole("textbox");
        let version = (await readTerms())[kind]?.version || 0;
        for (const text of [`${label} في التجربة تتطلب مراجعة الموعد.`, ""]) {
          await field.fill(text);
          await button(section, "حفظ").click();
          await editor.getByRole("status").filter({ hasText: text ? `حُفظت ${label}` : `أُزيلت ${label}` }).waitFor();
          const entry = (await readTerms())[kind];
          assert.deepEqual([entry.text, entry.version], [text, ++version]);
          const archived = await docData(`termsVersions/${kind}_${version}`);
          assert.deepEqual([archived.text, archived.savedBy], [text, ids.founder]);
          if (text) assert.ok(plain(await section.locator("p.muted").innerText()).includes(`النسخة ${entry.version} ·`));
          else await section.getByText("لم تُكتب بعد.", { exact: false }).waitFor();
          assert.equal(await field.inputValue(), entry.text);
          assert.ok(await button(section, "حفظ").isDisabled());
        }
      }
      await button(editor,/^(إغلاق|رجوع)$/).click();
    });
  });

  // ---------------- ٧) عزل الإسطبلات: حساب المالك التجريبي ينشئ إسطبلاً ثانياً، ثم التبديل بينهما ----------------
  const SECOND = "مربط الفهد", THIRD = "إسطبل التجربة", HORSE = "شهاب الثاني";
  // إسطبلي: نراقب أسماء الخيل الفعلية ونطابق سجلاتها كاملة قبل إنشاء الإسطبل وبعده.
  const originalHorses = await find("horses", {});
  const RAYYAN_HORSES = originalHorses.map(horse => horse.name);
  const second = {};
  const prepared = await step("isolation: the demo owner creates a second stable with its own horse (real callables)", null, async () => {
    // نفس ما يفعله التطبيق: دخول Google المصطنع على المحاكي ثم وظائف الخادم (لا كتابة مباشرة في القاعدة).
    const { initializeApp } = await import("firebase/app");
    const { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } = await import("firebase/auth");
    const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
    const app = initializeApp({ apiKey: "demo-key", projectId: "demo-stables" }, "ui-e2e-owner");
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
    const functions = getFunctions(app);
    connectFunctionsEmulator(functions, "127.0.0.1", emulators.functions.port);
    await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: "demo-owner", email: "owner@demo.example", email_verified: true, name: "فهد العتيبي" })));
    assert.equal(auth.currentUser.uid, ids.owner, "حساب المالك التجريبي نفسه");
    const call = async (name, data) => (await httpsCallable(functions, name)(data)).data;
    second.id = (await call("createStable", { requestId: "ui-e2e-second-stable", name: SECOND, city: "الخبر", logo: `data:image/png;base64,${makePng(400, 200, [200, 40, 40]).toString("base64")}` })).stableId;
    assert.notEqual(second.id, STABLE);
    await call("operate", { stableId: second.id, action: "owner.save", requestId: "ui-e2e-second-owner", data: { displayName: "مالك المربط", phoneNumber: "0558880000" } });
    await call("operate", { stableId: second.id, action: "horse.save", requestId: "ui-e2e-second-horse", data: { name: HORSE, ownerId: "ui-e2e-second-owner", status: "private", boardingFee: 0, entryDate: day(-10), feeding: [] } });
    const index = (await db.collection(`users/${ids.owner}/memberships`).get()).docs.map((d) => [d.id, d.data().role, d.data().stableName]).sort();
    assert.deepEqual(index, [[STABLE, "owner", "إسطبل الريان"], [second.id, "admin", SECOND]].sort());
    assert.deepEqual((await db.collection(`stables/${second.id}/horses`).get()).docs.map((d) => d.data().name), [HORSE]);
    assert.equal((await find("horses", { name: HORSE })).length, 0, "خيل الإسطبل الثاني ليس في إسطبل العرض");
  });
  if (prepared)
    await session("owner-two-stables", "مالك خيل", async (s) => {
      const { page } = s;
      // المراقبة بدأت قبل اختيار الإسطبل (انظر pickStable)، فتشمل لحظة الفتح نفسها.
      let seen = s.seen;
      await step("isolation: the second stable opens as its manager and shows only its own horse", s, async () => {
        assert.equal(await headerName(page), SECOND);
        await tab(page, "الخيل");
        await page.locator("main").getByText(HORSE, { exact: false }).first().waitFor();
        for (const label of ["المخزون", "المالية"]) await mainNav(page).getByRole("button", { name: label, exact: true }).waitFor();
        await settled(s, "second-stable-horses");
        // إسطبلي: نراجع قسمي المالية داخل الإسطبل نفسه.
        for (const label of ["الرئيسية", "المخزون", "المالية"]) { await tab(page, label); await sleep(400); }
        await button(page.getByRole("group", { name: "أقسام المالية" }), "الدفعات المستلمة").click();
        // إسطبلي: صار قسم «التحصيل» «الدفعات المستلمة» حسب القاموس (قرار أمجد ٢٩ نوفمبر).
        await heading(page, "الدفعات المستلمة");
        await menuItem(page, "سجل الملاك");
        await page.locator("main").getByText("مالك المربط", { exact: false }).first().waitFor();
        await menuItem(page, "الأعضاء");
        await sleep(600);
        const main = await page.locator("main").innerText();
        assert.ok(!/سالم الموظف|نورة الزائرة|staff@demo\.example/.test(main), "ظهر أعضاء إسطبل العرض في الإسطبل الثاني");
        assert.deepEqual(await seen(), [], "ظهر خيل من إسطبل العرض داخل الإسطبل الثاني");
        await shot(s, "second-stable-members");
      });
      await step("isolation: «تبديل الإسطبل» returns to the picker with no data on screen", s, async () => {
        await menuItem(page, "تبديل الإسطبل");
        await gate(page).getByRole("heading", { name: "اختر الإسطبل", exact: true }).waitFor();
        assert.equal(await mainNav(page).count(), 0);
        const text = await page.locator("body").innerText();
        for (const word of [...RAYYAN_HORSES, HORSE, "مالك المربط"]) assert.ok(!text.includes(word), `«${word}» ظاهر في شاشة اختيار الإسطبل`);
        // إسطبلي (المرحلة ٣): كل إسطبل في القائمة صار معه شعاره أو حرفه الأول (زخرفي)؛ نقرأ الاسم والصفة كما يقرؤهما قارئ الشاشة.
        assert.deepEqual((await gate(page).locator(".stable-gate-item").evaluateAll((items) => items.map((item) =>
          `${item.querySelector("bdi").textContent} ${item.querySelector("small").textContent}`.replace(/\s+/g, " ").trim()))).sort(),
          // إسطبلي: توحيد المصطلحات (البند ٤٣): «مالك الإسطبل» بدل «مدير الإسطبل».
          ["إسطبل الريان مالك خيل", `${SECOND} مالك الإسطبل`].sort());
        assert.equal(await gate(page).locator('.stable-gate-item .stable-avatar[aria-hidden="true"]').count(), 2);
        // الشعار لا يُقص: لإسطبل «مربط الفهد» شعار مستطيل (400×200). ننتظر ظهور صورته في بطاقته واكتمال تحميلها، ثم نتحقق من contain داخل مربع 38×38.
        const card = gate(page).locator(".stable-gate-item", { hasText: SECOND });
        const logoImg = card.locator(".stable-avatar img");
        await logoImg.waitFor({ timeout: 30000 });
        await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await logoImg.elementHandle(), { timeout: 30000 });
        const shape = await card.locator(".stable-avatar").evaluate((el) => {
          const img = el.querySelector("img"); const box = el.getBoundingClientRect(); const ib = img.getBoundingClientRect();
          return { w: Math.round(box.width), h: Math.round(box.height), iw: Math.round(ib.width), ih: Math.round(ib.height), fit: getComputedStyle(img).objectFit, nw: img.naturalWidth, nh: img.naturalHeight };
        });
        assert.deepEqual([shape.w, shape.h, shape.iw, shape.ih], [38, 38, 38, 38], `أبعاد الشعار: ${JSON.stringify(shape)}`);
        assert.equal(shape.fit, "contain", "الشعار مقصوص (object-fit ليس contain)");
        assert.deepEqual([shape.nw, shape.nh], [400, 200], "صورة الشعار المحمّلة ليست الشعار المصطنع");
        // إسطبلي: للريان شعار في بذرة العرض، ويبقى مربّعه بالمقاس نفسه.
        await gate(page).locator(".stable-gate-item",{hasText:"إسطبل الريان"}).locator(".stable-avatar img").waitFor();
        const plainBox = await gate(page).locator(".stable-gate-item", { hasText: "إسطبل الريان" }).locator(".stable-avatar").evaluate((el) => [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)]);
        assert.deepEqual(plainBox, [38, 38], "تغيّر حجم مربع شعار الريان");
        await settled(s, "stable-picker-switch");
      });
      await step("isolation: the first stable opens as a horse owner and never shows the second stable's horse", s, async () => {
        seen = await watchFor(page, [HORSE, "مالك المربط"]);
        await stableButton(page, "إسطبل الريان").click();
        await mainNav(page).waitFor({ timeout: 60000 });
        await dismissIntro(page);
        assert.equal(await headerName(page), "إسطبل الريان");
        assert.equal(await mainNav(page).getByRole("button", { name: "المخزون", exact: true }).count(), 0, "المالك يرى تبويب المخزون");
        await tab(page, "خيلي");
        for (const name of ["ريح الشمال", "نجمة الصحراء"]) await page.locator("main").getByText(name, { exact: false }).first().waitFor();
        for (const label of (await mainNav(page).getByRole("button").allInnerTexts()).map((t) => t.trim())) { await tab(page, label); await sleep(400); }
        assert.deepEqual(await seen(), [], "ظهر شيء من الإسطبل الثاني داخل إسطبل العرض");
        await settled(s, "first-stable-as-owner");
      });
      await step("isolation: reopening the app returns to the last chosen stable without the picker", s, async () => {
        seen = await watchFor(page, [HORSE]);
        await page.reload();
        await mainNav(page).waitFor({ timeout: 60000 });
        assert.equal(await headerName(page), "إسطبل الريان");
        assert.equal(await gate(page).count(), 0);
        const stored = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("stables.current.")));
        assert.deepEqual(stored, [[`stables.current.${ids.owner}`, STABLE]], "المحفوظ في المتصفح معرّف الإسطبل المختار فقط");
        assert.deepEqual(await (await watchFor(page, [HORSE]))(), []);
      });
      await step("isolation: a third stable is created from the gate and opens empty", s, async () => {
        seen = await watchFor(page, [...RAYYAN_HORSES, HORSE]);
        await menuItem(page, "تبديل الإسطبل");
        await gate(page).getByRole("button", { name: "إنشاء إسطبل جديد", exact: true }).click();
        const create = page.getByRole("main", { name: "إنشاء إسطبل", exact: true });
        await create.getByRole("heading", { name: "أنشئ إسطبلك", exact: true }).waitFor();
        await create.getByText("owner@demo.example", { exact: false }).waitFor();
        assert.equal(await create.locator("button.button").count(), 1, "زر رئيسي واحد في شاشة الإنشاء");
        await settled(s, "create-stable");
        await create.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
        await create.getByRole("alert").filter({ hasText: "اكتب اسم الإسطبل" }).waitFor();
        await create.getByLabel("اسم الإسطبل").fill(THIRD);
        // إسطبلي (المرحلة ٣): المدينة مطلوبة، والشعار يُصغَّر في المتصفح ويُحفظ مع الإسطبل ويظهر في رأس التطبيق.
        await create.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
        await create.getByRole("alert").filter({ hasText: "اكتب المدينة" }).waitFor();
        await create.getByLabel("المدينة", { exact: true }).fill("بريدة");
        await create.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: makePng(1600, 1200, [30, 80, 150]) });
        await create.locator(".stable-preview img").waitFor();
        assert.match(await create.getByLabel("بطاقة إسطبلك").innerText(), new RegExp(`${THIRD}[\\s\\S]*بريدة`));
        // إسطبلي: الوصف والموقع مطلوبان مع الشعار، ويُحفظان مسودةً للصفحة العامة.
        await create.getByLabel("وصف الإسطبل وخدماته").fill("إيواء وتدريب ودروس ركوب للمبتدئين");
        // إسطبلي (الجولة ٣٣، D-08): اسم حقل الرابط «رابط الموقع على الخريطة» (كان «رابط موقع الإسطبل على الخريطة»).
        await create.getByLabel("رابط الموقع على الخريطة").fill("https://www.google.com/maps?q=26.326000,43.975000");
        await shot(s, "create-stable-with-logo");
        await create.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
        await mainNav(page).waitFor({ timeout: 60000 });
        await dismissIntro(page);
        assert.equal(await headerName(page), THIRD);
        await page.locator('header .stable-avatar img[src^="data:image/png"]').waitFor();
        await eventually(async () => {
          const made = (await db.collection("stables").where("name", "==", THIRD).get()).docs[0];
          const logo = (await db.doc(`stables/${made.id}/files/logo`).get()).data();
          assert.deepEqual([made.data().city, made.data().status, logo.contentType, logo.version], ["بريدة", "active", "image/png", made.data().logo]);
          const draft = (await db.doc(`stables/${made.id}/page/state`).get()).data();
          assert.deepEqual([draft.options.description, draft.options.mapUrl], ["إيواء وتدريب ودروس ركوب للمبتدئين", "https://www.google.com/maps?q=26.326000,43.975000"]);
          assert.ok(logo.size > 100 && logo.size <= 200 * 1024, `حجم الشعار ${logo.size}`);
          // الشعار المحفوظ هو الصورة المصغّرة (أطول ضلع ٥١٢)، لا الملف الأصلي.
          const bytes = Buffer.from(logo.data);
          assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [512, 384]);
        });
        await tab(page, "الخيل");
        await sleep(600);
        assert.deepEqual(await seen(), [], "ظهر خيل من إسطبل آخر داخل الإسطبل الجديد");
        await settled(s, "third-stable-empty");
        const mine = (await db.collection("stables").where("createdBy", "==", ids.owner).get()).docs;
        assert.deepEqual(mine.map((d) => d.data().name).sort(), [SECOND, THIRD].sort());
        const third = mine.find((d) => d.data().name === THIRD).id;
        assert.equal((await db.doc(`stables/${third}/settings/main`).get()).data().stableName, THIRD);
        assert.equal((await db.doc(`stables/${third}/users/${ids.owner}`).get()).data().primary, true);
        assert.equal((await db.collection(`stables/${third}/horses`).get()).size, 0);
        // إسطبل العرض لم يتغير فيه شيء من هذا كله.
        assert.equal((await docData("settings/main")).stableName, "إسطبل الريان");
        assert.ok(originalHorses.some(horse => horse.id === ids.najmah && horse.status !== "archived"));
        assert.deepEqual(await find("horses", {}), originalHorses);
        assert.equal((await docData(`users/${ids.owner}`)).role, "owner");
      });
      // إسطبلي: «جرّب ببيانات تجريبية» في الإسطبل الجديد الفارغ: تعبئة بتأكيد، شريط ظاهر، ثم مسح ما أُنشئ بالضبط (الأسماء لم تعد موسومة «تجريبي»).
      await step("sample data: the primary manager fills the empty stable, sees the banner, then clears exactly what was created", s, async () => {
        const third = (await db.collection("stables").where("name", "==", THIRD).get()).docs[0].id;
        const openSettings = async () => {
          await menuItem(page, "حسابي");
          await page.locator("main").getByRole("button", { name: "بيانات الإسطبل", exact: true }).click();
          return page.getByRole("dialog", { name: "بيانات الإسطبل", exact: true });
        };
        let sheet = await openSettings();
        await sheet.getByRole("button", { name: "جرّب ببيانات تجريبية", exact: true }).click();
        // إسطبلي: بعد حفظ حركات التغذية تعرض الواجهة تقدم المرحلة الأولى حتى تثبيت باقي السجلات.
        await Promise.all([
          sheet.locator('progress[value="1"]').waitFor(),
          sheet.getByRole("button", { name: "أضفها", exact: true }).click(),
        ]);
        await page.locator(".sample-banner").filter({ hasText: "بيانات تجريبية" }).waitFor({ timeout: 60000 });
        // إسطبلي: المجموعة تتبع معرّف الإسطبل، والعلامة محفوظة على الخادم.
        let displayedHorse;
        await shot(s, "sample-data-banner");
        await eventually(async () => {
          const horses = (await db.collection(`stables/${third}/horses`).get()).docs.map((d) => d.data().name);
          assert.equal(horses.length, 6);
          assert.ok(horses.every((name) => name && !name.includes("تجريبي")), horses.join("، "));
          displayedHorse = horses[0];
          const visits=(await db.collection(`stables/${third}/bookings`).get()).docs.map(d=>d.data());
          const today=riyadhDay();
          const next=addDays(today,1);
          const workingDay=new Date(next+"T12:00Z").getUTCDay()===5 ? addDays(next,1) : next;
          assert.equal(visits.length,workingDay.slice(0,7)===today.slice(0,7) ? 24 : 27);
          assert.equal(visits.filter(b=>b.status==="no_show").length,1);
        });
        // إسطبلي: زر الرجوع يغلق النافذة المفتوحة ولا يغادر التطبيق.
        await sheet.waitFor({ state: "detached" });
        sheet = await openSettings();
        const url = page.url();
        await page.goBack();
        await sheet.waitFor({ state: "detached" });
        assert.equal(page.url(), url, "بقي في التطبيق");
        await tab(page, "الخيل");
        await page.locator("main").getByText(displayedHorse, { exact: true }).first().waitFor();
        await mainNav(page).waitFor();
        sheet = await openSettings();
        await sheet.getByRole("button", { name: "مسح البيانات التجريبية", exact: true }).click();
        await sheet.getByRole("button", { name: "امسحها", exact: true }).click();
        await page.locator(".sample-banner").waitFor({ state: "detached", timeout: 60000 });
        await eventually(async () => {
          assert.equal((await db.collection(`stables/${third}/horses`).get()).size, 0);
          assert.equal((await db.collection(`stables/${third}/owners`).get()).size, 0);
          assert.equal((await db.collection(`stables/${third}/bookings`).get()).size, 0);
          assert.equal((await db.doc(`stables/${third}/settings/main`).get()).data().stableName, THIRD, "الإعدادات الحقيقية باقية");
        });
        await settled(s, "sample-data-cleared");
      });
    }, { stable: SECOND, watch: RAYYAN_HORSES });
}


if (ready) {
  // ---------------- ٨) إسطبلي (المرحلة ٣): طبقات ما قبل الدخول ----------------
  // دليل الإسطبلات بلا تسجيل دخول، الانضمام كزائر والحجز، طلب الإيواء حتى القبول، رابط الدعوة، ولوحة مشرف المنصة.
  const SAFINAT = "مربط الصافنات", NUKHBA = "إسطبل النخبة", FOAL = "مهرة الزائرة";
  const layer = {};
  const stableIdOf = async (name) => (await db.collection("stables").where("name", "==", name).get()).docs[0]?.id;
  /** صفحة تُفتح بلا دخول مسبق (سياق متصفح جديد). */
  async function visit(role, path, body) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ar-SA", timezoneId: "Asia/Riyadh" });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(60000);
    const s = { role, page, log: { errors: [], other: [] } };
    page.on("pageerror", (e) => s.log.errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      (consoleErrors.bad(m.text()) ? s.log.errors : s.log.other).push(`console: ${m.text()}`);
    });
    try { await page.goto(BASE + path); await body(s); }
    catch (e) { await step(`${role}: unexpected error`, s, () => { throw e; }); }
    finally {
      for (const line of new Set(s.log.other)) note(`${role} ${line}`);
      await context.close().catch(() => {});
    }
  }
  /** الدخول التجريبي من نافذة الدخول في شاشات ما قبل الدخول. */
  async function layerLogin(page, label) {
    const dialog = page.getByRole("dialog", { name: "تسجيل الدخول", exact: true });
    await dialog.waitFor();
    await dialog.getByRole("button", { name: new RegExp(`^${escapeRe(label)} ·`) }).click();
  }
  const directory = (page) => page.getByRole("list", { name: "الإسطبلات المنشورة" });
  const names = (page) => directory(page).locator("b").allInnerTexts();
  const searchFor = async (page, text) => {
    await page.getByRole("searchbox", { name: "ابحث باسم الإسطبل أو المدينة" }).fill(text);
    await page.getByRole("button", { name: "بحث", exact: true }).click();
  };
  const seeded = await step("layers: seed has two published stables, one awaiting review and a platform admin", null, async () => {
    layer.safinat = await stableIdOf(SAFINAT); layer.nukhba = await stableIdOf(NUKHBA);
    assert.ok(layer.safinat && layer.nukhba, "إسطبلا العرض الإضافيان");
    const published = (await db.collection("publicStables").get()).docs.map((d) => d.id).sort();
    assert.deepEqual(published, [STABLE, layer.safinat].sort(), "المنشور: الريان والصافنات فقط");
    assert.equal((await db.doc(`platformReviews/${layer.nukhba}`).get()).data().version, 1);
    assert.deepEqual((await db.doc(`publicStables/${layer.safinat}`).get()).data().badges, ["شريك التجربة"]);
  });

  if (seeded) {
    // ---- ٨-١) بلا تسجيل دخول: الترحيب ← «أبغى أزور إسطبلاً» ← الدليل والبحث وصفحة الإسطبل ----
    await visit("guest", "/", async (s) => {
      const { page } = s;
      await step("guest: the welcome screen offers three choices and opens the directory without signing in", s, async () => {
        const welcome = page.locator(".welcome");
        const tile = (name) => welcome.locator(".choice-card", { hasText: name });
        // إسطبلي: أيقونة الزائر «الزائر» (كانت «الزوّار») بلفظ الموقع نفسه.
        await tile("الزائر").waitFor({ timeout: 60000 });
        await dismissIntro(page);
        assert.equal(await welcome.locator(".choice-card").count(), 3);
        for (const name of ["مالك الإسطبل", "مالك الخيل"]) await tile(name).waitFor();
        await settled(s, "welcome");
        // إسطبلي: الزر والدائرة يفتحان الدليل مباشرة بلا دخول.
        await welcome.getByRole("button", { name: "تصفح الإسطبلات", exact: true }).waitFor();
        await tile("الزائر").click();
        await page.getByRole("heading", { name: "دليل الإسطبلات", exact: true }).waitFor();
        await directory(page).getByRole("listitem").nth(1).waitFor();
        // المنشور فقط (الريان في الرياض ثم الصافنات في جدة)؛ لا إسطبل بانتظار المراجعة ولا إسطبلات لم تُنشر.
        assert.deepEqual(await names(page), ["إسطبل الريان", SAFINAT]);
        // إسطبلي: دليل الضيف يعرض التنقل العام وحده.
        await guestNav(page);
        await settled(s, "directory");
      });
      await step("guest: search finds stables by name or city (hamza, taa marbuta and «ال» normalised) and never an unpublished one", s, async () => {
        await searchFor(page, "الصافنات");
        await page.waitForFunction((n) => [...document.querySelectorAll(".directory-list b")].map((b) => b.textContent).join("|") === n, SAFINAT);
        await searchFor(page, "جده");
        await page.waitForFunction((n) => [...document.querySelectorAll(".directory-list b")].map((b) => b.textContent).join("|") === n, SAFINAT);
        await searchFor(page, "رياض");
        await page.waitForFunction(() => [...document.querySelectorAll(".directory-list b")].map((b) => b.textContent).join("|") === "إسطبل الريان");
        await searchFor(page, "النخبة");
        await page.getByText("لا نتائج").waitFor();
        await shot(s, "directory-no-results");
        await searchFor(page, "الصافنات");
        await directory(page).getByRole("link", { name: new RegExp(SAFINAT) }).waitFor();
      });
      await step("guest: a public stable page shows its approved info and booking services, and WhatsApp only when the stable opted in", s, async () => {
        await directory(page).getByRole("link", { name: new RegExp(SAFINAT) }).click();
        await page.getByRole("heading", { name: SAFINAT, exact: true }).waitFor();
        assert.equal(new URL(page.url()).pathname, `/s/${layer.safinat}`);
        assert.equal(await page.getByText("شريك التجربة").count(), 0, "الشارات مخفية الآن (D-128، P-080)");
        assert.match(plain(await page.getByRole("region", { name: "خدمات الحجز" }).innerText()), /زيارة المربط[\s\S]*30 دقيقة[\s\S]*مجانًا/);
        assert.equal(await page.getByRole("link", { name: /تواصل عبر واتساب/ }).count(), 0, "الصافنات لم ينشر رقمه");
        assert.equal(await page.locator("main .button.gold").count(), 1, "زر رئيسي واحد");
        await settled(s, "public-page");
        await page.goto(`${BASE}/s/${STABLE}`);
        await page.getByRole("heading", { name: "إسطبل الريان", exact: true }).waitFor();
        assert.equal(await page.getByRole("link", { name: /تواصل عبر واتساب/ }).getAttribute("href"), "https://wa.me/966550000000");
        // إسطبلي: سعر الزائر بخانتين عشريتين كبقية التطبيق.
        assert.match(plain(await page.getByRole("region", { name: "خدمات الحجز" }).innerText()), /ركوب الخيل[\s\S]*150\.00 ر\.س/);
        // صفحة إسطبل غير منشور (بانتظار المراجعة) لا تُعرض.
        await page.goto(`${BASE}/s/${layer.nukhba}`);
        await page.getByText("هذه الصفحة غير منشورة").waitFor();
      });
      // ---- ٨-٢) الانضمام كزائر من صفحة الإسطبل ثم حجز زيارة ----
      await step("visitor: joins «مربط الصافنات» from its public page after signing in, and the stable opens", s, async () => {
        await page.goto(`${BASE}/s/${layer.safinat}`);
        await page.getByRole("button", { name: "احجز زيارتك", exact: true }).click();
        assert.equal((await db.doc(`stables/${layer.safinat}/users/${ids.visitor}`).get()).exists, false, "لا انضمام قبل الدخول");
        await layerLogin(page, "زائر");
        // حسابه عضو في إسطبل العرض أيضاً: ننتظر أن يُفتح الإسطبل المقصود نفسه.
        await page.waitForFunction((n) => document.querySelector("header .stable-name")?.textContent === n, SAFINAT, { timeout: 60000 });
        await mainNav(page).waitFor({ timeout: 60000 });
        await dismissIntro(page);
        assert.equal(await headerName(page), SAFINAT);
        // إسطبلي: نطابق أزرار الزائر الأربعة بعد الانضمام، ثم نراجع العضويتين.
        assert.deepEqual((await mainNav(page).getByRole("button").allInnerTexts()).map((t) => t.trim()), ["الخدمات والحجوزات", "حجوزاتي", "دليل الإسطبلات", "حسابي"]);
        await eventually(async () => {
          const member = (await db.doc(`stables/${layer.safinat}/users/${ids.visitor}`).get()).data();
          assert.deepEqual([member.role, member.membershipApproved, member.disabled, member.joinedBy], ["visitor", true, false, "public"]);
          assert.deepEqual((await db.doc(`users/${ids.visitor}/memberships/${layer.safinat}`).get()).data(), { stableName: SAFINAT, role: "visitor", disabled: false, primary: false });
        });
        // عضويته في إسطبل العرض لم تتغير.
        assert.equal((await docData(`users/${ids.visitor}`)).role, "visitor");
        await settled(s, "joined-as-visitor");
      });
      await step("visitor: books a visit in the stable he just joined (the existing booking flow)", s, async () => {
        // إسطبلي: يفتح «احجز زيارتك» الخدمات مباشرة بعد الدخول للإسطبل الصحيح.
        await page.locator("main section.card", { hasText: "زيارة المربط" }).getByRole("button", { name: "احجز موعدًا", exact: true }).waitFor();
        const date = await bookSlot(page, { service: "زيارة المربط", dayIndex: 2, time: "17:00", agree: "اطّلعت على الشروط وأوافق عليها" });
        await page.locator(".svc-ok", { hasText: "تم إرسال طلب الحجز" }).waitFor();
        await eventually(async () => {
          const rows = (await db.collection(`stables/${layer.safinat}/bookings`).where("visitorId", "==", ids.visitor).get()).docs.map((d) => d.data());
          assert.deepEqual(rows.map((b) => [b.who, b.date, b.time, b.status]), [["visitor", date, "17:00", "pending"]]);
        });
        await tab(page, "حجوزاتي");
        await page.locator("main").getByText("زيارة المربط").first().waitFor();
        await settled(s, "visit-booked");
      });
    });

    // ---- ٨-٣) طلب إيواء من صفحة الإسطبل حتى القبول: الزائر يصير مالكاً ----
    await visit("boarder", `/s/${layer.safinat}`, async (s) => {
      const { page } = s;
      // إسطبلي: الريان يستقبل طلبات الإيواء، والصافنات يستقبل الطلب عبر قائمة الانتظار.
      const sent = await step("ينضم الزائر لقائمة انتظار الصافنات ويقدّم طلب الإيواء", s, async () => {
        await page.goto(`${BASE}/s/${STABLE}`);
        // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب، والزر «اطلب إيواء».
        await page.getByRole("button",{name:"اطلب إيواء",exact:true}).waitFor();
        await page.goto(`${BASE}/s/${layer.safinat}`);
        await page.getByRole("button",{name:"انضم لقائمة الانتظار",exact:true}).click();
        await layerLogin(page, "زائر");
        // حسابه عضو في إسطبل العرض أيضاً: ننتظر أن يُفتح الإسطبل المقصود نفسه.
        await page.waitForFunction((n) => document.querySelector("header .stable-name")?.textContent === n, SAFINAT, { timeout: 60000 });
        await mainNav(page).waitFor({ timeout: 60000 });
        await dismissIntro(page);
        assert.equal(await headerName(page), SAFINAT);
        const form = page.getByRole("dialog", { name: "الانضمام لقائمة الانتظار", exact: true });
        await form.waitFor();
        await form.getByLabel("اسم الخيل").fill(FOAL);
        await form.getByLabel("العمر").fill("3");
        await shot(s, "boarding-request-form");
        await form.getByRole("button", { name: "إرسال الطلب", exact: true }).click();
        await form.waitFor({ state: "hidden" });
        // إسطبلي (الجولة ٢٥): الطلب المرسل «بانتظار المراجعة»، و«قيد المراجعة» بعد فتحه، و«قُبل الطلب» بعد القبول.
        await page.locator("section.card", { hasText: FOAL }).locator(".pill", { hasText: "بانتظار المراجعة" }).waitFor();
        await eventually(async () => {
          const rows = (await db.collection(`stables/${layer.safinat}/registrationRequests`).where("horseName", "==", FOAL).get()).docs;
          assert.equal(rows.length, 1);
          assert.equal(rows[0].data().waitlist,true);
          assert.deepEqual([rows[0].data().ownerId, rows[0].data().status], [ids.visitor, "pending"]);
          layer.request = rows[0].id;
        });
        // الطلب في هذا الإسطبل وحده.
        assert.equal((await find("registrationRequests", { horseName: FOAL })).length, 0);
      });
      const offered = sent && await step("boarder: the stable's manager reviews the request and sends his offer (real callable)", null, async () => {
        const { initializeApp } = await import("firebase/app");
        const { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } = await import("firebase/auth");
        const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
        const app = initializeApp({ apiKey: "demo-key", projectId: "demo-stables" }, "ui-e2e-safinat");
        const auth = getAuth(app);
        connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
        const functions = getFunctions(app);
        connectFunctionsEmulator(functions, "127.0.0.1", emulators.functions.port);
        await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: "seed-manager-safinat", email: "safinat@demo.example", email_verified: true, name: "نورة الشمري" })));
        await httpsCallable(functions, "operate")({ stableId: layer.safinat, action: "request.review", requestId: "ui-e2e-layer-review", id: layer.request, data: { status: "awaiting_owner_approval", boardingFee: 1250 } });
      });
      const promoted = offered &&
        await step("boarder: accepts the offer, the horse is registered and the visitor becomes a horse owner in that stable only", s, async () => {
          const card = page.locator("section.card", { hasText: FOAL });
          await card.locator(".pill", { hasText: "بانتظار موافقتك" }).waitFor();
          await card.getByRole("button", { name: "موافقة وتسجيل الخيل", exact: true }).click();
          const dialog = page.getByRole("dialog", { name: "الموافقة وتسجيل الخيل", exact: true });
          await dialog.getByText(/حساب مالك خيل/).waitFor();
          await shot(s, "boarding-accept");
          await dialog.getByRole("button", { name: "تأكيد العملية", exact: true }).click();
          // صفته تغيّرت: يظهر تنقل المالك («خيلي») وخيله.
          await mainNav(page).getByRole("button", { name: "خيلي", exact: true }).waitFor({ timeout: 60000 });
          await dismissIntro(page);
          await tab(page, "خيلي");
          await page.locator("main").getByText(FOAL).first().waitFor();
          await eventually(async () => {
            assert.equal((await db.doc(`stables/${layer.safinat}/users/${ids.visitor}`).get()).data().role, "owner");
            assert.equal((await db.doc(`users/${ids.visitor}/memberships/${layer.safinat}`).get()).data().role, "owner");
            const horse = (await db.doc(`stables/${layer.safinat}/horses/request_${layer.request}`).get()).data();
            assert.deepEqual([horse.name, horse.ownerId, horse.boardingFee], [FOAL, ids.visitor, 1250]);
          });
          // في إسطبل العرض ما زال زائراً.
          assert.equal((await docData(`users/${ids.visitor}`)).role, "visitor");
          await settled(s, "boarder-is-owner");
        });
      // إسطبلي: الزيارة التي حجزها كزائر (٨-٢) تتبعه بعد أن صار مالكاً: يراها في «حجوزاتي» ويلغيها، ويرى حساب زياراته.
      if (promoted)
        await step("boarder: now an owner, he still sees the visit he booked as a visitor in «حجوزاتي» and his visits account, and cancels the visit", s, async () => {
          const visits = (await db.collection(`stables/${layer.safinat}/bookings`).where("visitorId", "==", ids.visitor).get()).docs;
          assert.deepEqual(visits.map((d) => [d.data().who, d.data().time, d.data().status]), [["visitor", "17:00", "pending"]]);
          const visit = visits[0].data();
          await tab(page, "الخدمات والحجوزات");
          // إسطبلي (الجولة ٣٢، C-39، الصف 177): صفحة المالك بلا تبويبات ولا نموذج حجز؛ سطر واتساب ثم قسم «حجوزاتي» (كان تبويب «حجوزاتي»).
          await page.locator(".svc-owner-whatsapp").waitFor();
          await page.locator(".svc-sec").filter({ hasText: exact("حجوزاتي") }).waitFor();
          assert.equal(await page.getByRole("button", { name: "احجز موعدًا", exact: true }).count(), 0);
          const row = page.locator(".svc-bk", { hasText: dayLabel(visit.date) });
          await row.getByText("زيارة المربط").waitFor();
          await row.locator(".svc-nm small", { hasText: /· زيارة$/ }).waitFor();
          await row.locator(".svc-pill", { hasText: "بانتظار التأكيد" }).waitFor();
          assert.equal(await page.locator(".svc-bk").count(), 1, "لا يظهر له إلا حجزه هو");
          await shot(s, "promoted-owner-visit");
          await row.getByRole("button", { name: "إلغاء", exact: true }).click();
          await row.getByText("لا تترتب على إلغاء هذا الحجز أي رسوم.").waitFor();
          await row.getByRole("button", { name: "إلغاء الحجز", exact: true }).click();
          await row.locator(".svc-pill", { hasText: "ملغى" }).waitFor();
          await eventually(async () => {
            const b = (await visits[0].ref.get()).data();
            assert.deepEqual([b.status, b.cancelledByStaff, b.who, b.visitorId], ["cancelled", false, "visitor", ids.visitor]);
            assert.equal((await db.doc(`stables/${layer.safinat}/users/${ids.visitor}`).get()).data().role, "owner", "ألغاها بصفته مالكاً");
            const slot = (await db.doc(`stables/${layer.safinat}/bookingSlots/${visit.serviceId}_${visit.date}`).get()).data();
            assert.equal(Number(slot.counts["17:00"]), 0, "المكان رجع متاحاً");
          });
          await tab(page, "حسابي");
          const account = page.getByLabel("حساب الزيارات", { exact: true });
          await account.getByText("حساب زياراتك السابقة").waitFor();
          await account.getByText("المبلغ المستحق").waitFor();
          await settled(s, "promoted-owner-visit-cancelled");
        });
    });

    // ---- إسطبلي: معاينة الرابط كما يجلبها واتساب (طلب بلا متصفح عبر الوسيط ← وظيفة stablePreview في المحاكي) ----
    await step("link preview: fetching /s/<id> through the proxy returns the app page with the published stable's title, description and image; an unpublished stable gets the generic page", null, async () => {
      const metas = (html) => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+|description)" content="([^"]*)" \/>/g)].map((m) => [m[1], m[2]]));
      const appPage = readFileSync(join(root, ".test-dist/index.html"), "utf8");
      const live = (await db.doc(`publicStables/${layer.safinat}`).get()).data();
      const answer = await fetch(`${BASE}/s/${layer.safinat}`, { headers: { "user-agent": "WhatsApp/2.23.20.0" } });
      const html = await answer.text(), tags = metas(html);
      assert.deepEqual([answer.status, answer.headers.get("content-type"), answer.headers.get("cache-control")], [200, "text/html; charset=utf-8", "public, max-age=300, s-maxage=600"]);
      // إسطبلي (الجولة ٢٨): اسم الموقع «إسطبلي · Stably» من og:site_name في صفحة التطبيق.
      assert.equal(/<title>([^<]*)<\/title>/.exec(html)[1], `${SAFINAT} | إسطبلي · Stably`);
      assert.deepEqual([tags["og:title"], tags["og:description"], tags["og:url"], tags["og:site_name"], tags["twitter:card"]],
        [SAFINAT, live.description, `${BASE}/s/${layer.safinat}`, "إسطبلي · Stably", live.cover ? "summary_large_image" : "summary"]);
      // بقية الصفحة هي التطبيق نفسه (نفس ملفاته)، فيفتح للزائر كما كان.
      assert.equal(html.slice(html.indexOf("</head>")), appPage.slice(appPage.indexOf("</head>")));
      assert.ok(/<script type="module"[^>]* src="\/assets\//.test(html), "ملفات التطبيق في الصفحة");
      // الصورة برابط حقيقي يعيد بايتات النسخة المنشورة ونوعها.
      const kind = live.cover ? "cover" : live.logo ? "logo" : "";
      if (kind) {
        assert.equal(tags["og:image"], `${BASE}/og/${layer.safinat}/${kind}?v=${live[kind]}`);
        const image = await fetch(tags["og:image"]);
        const stored = (await db.doc(`publicStables/${layer.safinat}/images/${kind}`).get()).data();
        assert.deepEqual([image.status, image.headers.get("content-type"), image.headers.get("cache-control")], [200, stored.contentType, "public, max-age=300, s-maxage=600"]);
        assert.ok(Buffer.from(await image.arrayBuffer()).equals(Buffer.from(stored.data)), "بايتات الصورة المنشورة");
      } else assert.equal(tags["og:image"], `${BASE}/brand/stably-og.jpg`); // إسطبلي (الجولة ٢٨): صورة المعاينة العامة صارت شعار Stably (الحصان في الحذوة) بدل الختم الفحمي.
      // إسطبل صفحته بانتظار المراجعة، ومعرّف بلا إسطبل، وصيغة خاطئة: صفحة التطبيق كما هي بوسوم إسطبلي العامة.
      assert.equal((await db.doc(`publicStables/${layer.nukhba}`).get()).exists, false);
      for (const path of [`/s/${layer.nukhba}`, "/s/st0000000000000000000000ff", "/s/abc"]) {
        const plain = await fetch(BASE + path);
        assert.deepEqual([plain.status, await plain.text()], [200, appPage], path);
      }
      assert.equal(metas(appPage)["og:title"], "إسطبلي | إدارة الإسطبل");
      assert.equal((await fetch(`${BASE}/og/${layer.nukhba}/logo`)).status, 404);
    });

    // ---- ٨-٤) رابط الدعوة: المدير ينشئه، وحساب آخر يقبله مرة واحدة ----
    await session("admin-invite", "مالك الإسطبل", async (s) => {
      const { page } = s;
      await step("admin: creates an invite link for an employee, with copy and WhatsApp share; only its hash is stored", s, async () => {
        await menuItem(page, "الأعضاء");
        const invites = page.getByRole("region", { name: "روابط الدعوة" });
        await invites.getByLabel("نوع الدعوة").selectOption("admin");
        // إسطبلي (الجولة ٢٥): «صاحب الإسطبل» صار «مالك الإسطبل»، فوصف دعوة النائب يقول «لمالكه» (كان «لصاحبه»).
        await invites.getByText(/تبقى ملكية الإسطبل وإدارة النواب لمالكه/).waitFor();
        await invites.getByLabel("نوع الدعوة").selectOption("employee");
        await invites.getByLabel("اسم المدعو (اختياري)").fill("موظف بالرابط");
        await invites.getByRole("button", { name: "إنشاء رابط دعوة", exact: true }).click();
        const fresh = invites.getByLabel("رابط الدعوة الجديد");
        await fresh.waitFor();
        const link = (await fresh.locator(".link-box").innerText()).trim();
        assert.match(link, new RegExp(`^${escapeRe(BASE)}/i/[A-Za-z0-9_-]{43}$`));
        layer.token = link.split("/i/")[1];
        const share = decodeURIComponent(await fresh.getByRole("link", { name: /إرسال عبر واتساب/ }).getAttribute("href"));
        assert.match(share, /^https:\/\/wa\.me\/\?text=السلام عليكم، موظف بالرابط\. يدعوك إسطبل الريان للانضمام بصفة موظف عبر إسطبلي/);
        assert.ok(share.endsWith(link), "رسالة واتساب تحمل الرابط نفسه");
        await invites.locator("[data-invite]", { hasText: "موظف بالرابط" }).waitFor();
        await eventually(async () => {
          const stored = (await db.doc(`invites/${createHash("sha256").update(layer.token).digest("hex")}`).get()).data();
          assert.deepEqual([stored.stableId, stored.role, stored.status, stored.label, stored.createdBy], [STABLE, "employee", "open", "موظف بالرابط", ids.founder]);
          assert.ok(!JSON.stringify(stored).includes(layer.token), "الرمز نفسه غير محفوظ");
        });
        await shot(s, "invite-created");
      });

      await step("admin: withdraws WhatsApp while the approved page stays public", s, async () => {
        const publicRef = db.doc(`publicStables/${STABLE}`);
        const before = (await publicRef.get()).data();
        assert.ok(before.whatsapp);
        await menuItem(page, "حسابي");
        await button(page.locator("main"), "الصفحة العامة").click();
        const panel = dialog(page, "الصفحة العامة");
        await button(panel, "سحب رقم واتساب من الصفحة").click();
        await button(panel, "تأكيد السحب").click();
        await panel.getByRole("status").filter({ hasText: "سُحب رقم واتساب من الصفحة" }).waitFor();
        assert.equal(await panel.getByRole("checkbox", { name: /^أظهر رقم واتساب/ }).isChecked(), false);
        assert.deepEqual((await publicRef.get()).data(), { ...before, whatsapp: "" });
        assert.equal((await docData("page/state")).options.publishWhatsapp, false);
        await button(panel, "افتح الصفحة العامة").click();
        await page.getByRole("heading", { name: before.name, exact: true }).waitFor();
        assert.equal(await page.getByRole("link", { name: /تواصل عبر واتساب/ }).count(), 0);
      });
      await step("admin: the platform panel refuses a stable manager", s, async () => {
        await page.goto(`${BASE}/platform`);
        await page.getByText("هذه الصفحة لإدارة المنصة فقط").waitFor({ timeout: 60000 });
        assert.equal(await page.getByRole("tab").count(), 0);
        await shot(s, "platform-refused");
      });
    });
    if (layer.token)
      await visit("invitee", `/i/${layer.token}`, async (s) => {
        const { page } = s;
        await step("invitee: before signing in the link shows only the stable name and the kind of invite, and is not consumed", s, async () => {
          await page.getByRole("heading", { name: "إسطبل الريان", exact: true }).waitFor({ timeout: 60000 });
          // إسطبلي (الجولة ٢٥): اسم نوع العضوية نفسه في كل التطبيق («موظف»).
          await page.getByText("موظف", { exact: true }).waitFor();
          for (const secret of ["ريح الشمال", "فهد العتيبي", "موظف بالرابط"]) assert.equal(await page.getByText(secret).count(), 0, secret);
          await settled(s, "invite-preview");
          const hash = createHash("sha256").update(layer.token).digest("hex");
          assert.equal((await db.doc(`invites/${hash}`).get()).data().status, "open");
        });
        await step("invitee: signs in, confirms on the stable-and-kind screen, joins as an employee and the stable opens", s, async () => {
          await page.getByRole("button", { name: "تسجيل الدخول للمتابعة", exact: true }).click();
          await layerLogin(page, "مشرف المنصة");
          const accept = page.getByRole("button", { name: "قبول الدعوة والدخول", exact: true });
          await accept.waitFor();
          await page.getByText("platform@demo.example").waitFor();
          assert.equal((await db.collection(`stables/${STABLE}/users`).where("email", "==", "platform@demo.example").get()).size, 0, "لا انضمام قبل التأكيد");
          await shot(s, "invite-confirm");
          await accept.click();
          // إسطبلي: حتى بعد قبول الدعوة يفتح حساب المشرف إدارة المنصة أولًا ثم يختار عضويته صراحةً.
          await page.getByRole("heading",{name:"إدارة المنصة",exact:true}).waitFor();
          await page.getByRole("button",{name:"إسطبلاتي",exact:true}).click();
          await stableButton(page,"إسطبل الريان").click();
          await mainNav(page).waitFor({ timeout: 60000 });
          await dismissIntro(page);
          assert.equal(await headerName(page), "إسطبل الريان");
          await mainNav(page).getByRole("button", { name: "الخيل", exact: true }).waitFor();
          await eventually(async () => {
            const member = await one("users", { email: "platform@demo.example" });
            layer.platformUid = member.id;
            assert.deepEqual([member.role, member.membershipApproved, member.disabled, member.primary, member.approvedBy, member.joinedBy], ["employee", true, false, undefined, ids.founder, "invite"]);
            const stored = (await db.doc(`invites/${createHash("sha256").update(layer.token).digest("hex")}`).get()).data();
            assert.deepEqual([stored.status, stored.usedBy], ["used", member.id]);
          });
          await settled(s, "invite-joined");
        });
      });
    if (layer.platformUid)
      await visit("late-invitee", `/i/${layer.token}`, async (s) => {
        await step("invitee: the same link is single-use — a second opening says to ask the stable for a new one", s, async () => {
          await s.page.getByText("هذا الرابط لم يعد صالحًا").waitFor({ timeout: 60000 });
          await s.page.getByText(/اطلب من إسطبلك رابطًا جديدًا/).waitFor();
          await shot(s, "invite-used");
        });
      });

    // ---- ٨-٥) مشرف المنصة: يعتمد صفحة، ويعلّق إسطبلاً ثم يرجعه ----
    await visit("platform", "/platform", async (s) => {
      const { page } = s;
      await step("platform: the panel asks for sign-in, then shows the inbox counts", s, async () => {
        await page.locator("main").getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
        await layerLogin(page, "مشرف المنصة");
        await page.getByRole("heading", { name: "إدارة المنصة", exact: true }).waitFor({ timeout: 60000 });
        const counts = page.getByLabel("عدادات الوارد");
        await counts.waitFor();
        await page.getByText("جارٍ التحميل…", { exact: true }).waitFor({state:"hidden"});
        await assertReadable(page, "لوحة المنصة");
        const text = plain(await counts.innerText());
        assert.match(text, /1\s*صفحات للمراجعة/, text);
        // إسطبلي (قرار أمجد 2026-11-19): بلاغ المدير التقني المرسل في هذا التشغيل يصل المشرف أيضاً، فوق بلاغ بيانات العرض.
        assert.ok(Number(text.match(/(\d+)\s*بلاغات جديدة/)?.[1]) >= 2, text);
        await settled(s, "platform-inbox");
      });
      await step("platform: reviews the pending page and approves exactly that version; it appears in the directory", s, async () => {
        await page.getByRole("tab", { name: /^المراجعة/ }).click();
        const card = page.locator("section.card", { hasText: NUKHBA });
        await card.getByRole("button", { name: "راجع الصفحة", exact: true }).click();
        const review = page.getByRole("region", { name: "مراجعة الصفحة" });
        // إسطبلي: طابق وصف النخبة في نسخة العرض الحالية.
        assert.match(await review.innerText(), /إسطبل النخبة[\s\S]*الدمام[\s\S]*إسطبل للفروسية وركوب الخيل في الشرقية/);
        await shot(s, "platform-review");
        await review.getByRole("button", { name: "موافقة ونشر", exact: true }).click();
        await page.getByText("نُشرت الصفحة").waitFor();
        await eventually(async () => {
          const live = (await db.doc(`publicStables/${layer.nukhba}`).get()).data();
          assert.deepEqual([live.name, live.city, live.version, live.whatsapp], [NUKHBA, "الدمام", 1, ""]);
          assert.equal((await db.doc(`platformReviews/${layer.nukhba}`).get()).exists, false);
        });
      });
      await step("platform: the stables list shows operational fields and totals only", s, async () => {
        await page.getByRole("tab", { name: /^الإسطبلات/ }).click();
        const row = page.locator(`[data-stable="${STABLE}"]`);
        await row.waitFor();
        const text = plain(await row.innerText());
        assert.match(text, /إسطبل الريان[\s\S]*منشورة[\s\S]*الرياض · الثمامة[\s\S]*الخيل[\s\S]*الأعضاء/);
        const body = await page.locator("main").innerText();
        for (const secret of ["ريح الشمال", "نجمة الصحراء", "فهد العتيبي", "خالد الشمري", "owner@demo.example", "0552222222"]) assert.ok(!body.includes(secret), `ظهر «${secret}» في لوحة المشرف`);
        await settled(s, "platform-stables");
      });
      await step("platform: suspends a stable with a reason — its public page disappears at once — then restores it", s, async () => {
        const row = page.locator(`[data-stable="${layer.safinat}"]`);
        await row.getByRole("button", { name: "إيقاف الإسطبل مؤقتًا", exact: true }).click();
        const ask = page.getByRole("dialog", { name: `إيقاف ${SAFINAT} مؤقتًا`, exact: true });
        await ask.getByLabel("سبب الإيقاف").fill("تجربة التعليق في الفحص");
        await ask.getByRole("button", { name: "إيقاف الإسطبل مؤقتًا", exact: true }).click();
        await ask.waitFor({ state: "hidden" });
        // إسطبلي: حالة الإسطبل بنفس كلمة الإجراء («إيقاف الإسطبل مؤقتًا» ← «موقوف مؤقتًا»، الجولة ٢٥).
        await row.locator(".pill", { hasText: "موقوف مؤقتًا" }).waitFor();
        await eventually(async () => {
          const stable = (await db.doc(`stables/${layer.safinat}`).get()).data();
          // إسطبلي: السبب في وثيقة للخادم وحده، لا في وثيقة الإسطبل التي يقرؤها الأعضاء.
          assert.deepEqual([stable.status, stable.suspension.reason, (await db.doc(`stables/${layer.safinat}/page/suspension`).get()).data()?.reason], ["suspended", undefined, "تجربة التعليق في الفحص"]);
          assert.equal((await db.doc(`publicStables/${layer.safinat}`).get()).exists, false);
        });
        // العمل الداخلي لم يُمس: خيل الإسطبل وأعضاؤه كما هم.
        assert.equal((await db.doc(`stables/${layer.safinat}/horses/request_${layer.request}`).get()).exists, !!layer.request);
        await shot(s, "platform-suspended");
        await row.getByRole("button", { name: "إرجاع الإسطبل", exact: true }).click();
        await row.getByRole("button", { name: "إيقاف الإسطبل مؤقتًا", exact: true }).waitFor();
        await eventually(async () => {
          assert.equal((await db.doc(`stables/${layer.safinat}`).get()).data().status, "active");
          assert.equal((await db.doc(`publicStables/${layer.safinat}`).get()).exists, false, "الإرجاع لا ينشر الصفحة تلقائياً");
        });
      });
      await step("platform: after all that the public directory lists the approved page and not the suspended one", s, async () => {
        await page.goto(`${BASE}/stables`);
        await directory(page).getByRole("listitem").nth(1).waitFor({ timeout: 60000 });
        assert.deepEqual(await names(page), [NUKHBA, "إسطبل الريان"]);
        await page.goto(`${BASE}/s/${layer.safinat}`);
        await page.getByText("هذه الصفحة غير منشورة").waitFor();
        await shot(s, "directory-after-review");
      });

      await step("platform: hides a published page with a reason while its stable stays active", s, async () => {
        await page.goto(`${BASE}/platform`);
        await page.getByRole("tab", { name: /^الإسطبلات/ }).click();
        const row = page.locator(`[data-stable="${layer.nukhba}"]`), reason = "مراجعة وصف الصفحة التجريبية";
        await button(row, "إخفاء الصفحة").click();
        const ask = dialog(page, `إخفاء صفحة ${NUKHBA}`);
        await ask.getByLabel("سبب الإخفاء").fill(reason);
        await button(ask, "إخفاء الصفحة").click();
        await row.locator(".pill", { hasText: exact("مخفية") }).waitFor();
        const state = (await db.doc(`stables/${layer.nukhba}/page/state`).get()).data();
        assert.deepEqual([state.live, state.hidden], [null, { by: "platform", reason }]);
        assert.equal((await db.doc(`stables/${layer.nukhba}`).get()).data().status, "active");
        assert.equal((await db.doc(`publicStables/${layer.nukhba}`).get()).exists, false);
        await page.goto(`${BASE}/stables`);
        await directory(page).getByText("إسطبل الريان", { exact: true }).waitFor();
        assert.deepEqual(await names(page), ["إسطبل الريان"]);
        await page.goto(`${BASE}/s/${layer.nukhba}`);
        await page.getByText("هذه الصفحة غير منشورة").waitFor();
      });
    });
  }
}

await browser.close().catch(() => {});
await new Promise((done) => proxy.close(done));
const failed = results.filter((r) => !r.ok);
writeFileSync(join(OUT, "report.json"), JSON.stringify({ base: BASE, results, notes }, null, 2));
console.log(`\n${results.length - failed.length} PASS, ${failed.length} FAIL · اللقطات في ${OUT}`);
console.log(`إعادة اتصال القاعدة بنفسها: ${consoleErrors.reconnects()} (الحد ${RECONNECT_LIMIT})`);
for (const r of failed) console.log(`  ✗ ${r.name}: ${r.detail}`);
process.exit(failed.length ? 1 : 0);
