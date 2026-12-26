// إسطبلي (T-157): انقطاع رد الخادم في التطبيق الحقيقي: المتصفح والتطبيق المبني ووظائف الخادم وقاعدة البيانات، كلها على المحاكي.
// يثبت أن المبلغ لا يُكتب مرتين، وأن الشاشة لا تقول «تم» والمكتوب غيره. المكتوب يُقرأ من قاعدة المحاكي مباشرة بعد كل خطوة.
// القطع على طلب operate وحده، بلا خادم مصطنع:
//   after  : يصل الطلب إلى الخادم ويكتمل، ثم يُقطع رده عن الصفحة.
//   before : يُقطع قبل أن يصل إلى الخادم.
//   hold   : يصل ويكتمل، ويبقى رده معلقًا (لتحديث الصفحة وسط الانتظار).
//   slow   : يتأخر الطلب ثانية ثم يمضي كما هو (للضغطات السريعة).
// يعمل داخل emulators:exec ببيانات العرض ونسخة .test-dist، ويجهّز خيله وملاكه وخدماته بنفسه:
//   npm test -- --part=app --only=send-loss-e2e
//   ومع البقية: npm test -- --part=app
// سيناريوهات محددة: SEND_LOSS_ONLY=1,4,5
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { signIn } from "./emulator-client.ts";
import { addDays, button, dialog, dismissIntro, eventually, exact, flat, mainNav, namedCard, riyadhDay, sleep, startsWith } from "./e2e-tools.mjs";
import { root } from "./env.mjs";
import { startProxy } from "./serve.mjs";
import { DEMO_ACCOUNTS } from "../src/demo-accounts.ts";
import { collections, emptyState } from "../functions/src/domain.ts";
import { normalizeRecord, storageCollection } from "../functions/src/records.ts";
import { itemShares } from "../functions/src/service-commands.ts";
import { bookingPolicy, bookingPrice } from "../functions/src/services.ts";

const CONFIG = "firebase.ui.json", PORT = 24710, BASE = `http://127.0.0.1:${PORT}`;
const OUT = resolve(root, process.env.UI_E2E_OUTPUT || ".qa-results/send-loss");
// firebase-admin بلا محاكي قد يصل إلى مشروع حقيقي: لا يعمل إلا على محاكي هذا الإعداد.
const emulators = JSON.parse(readFileSync(join(root, CONFIG), "utf8")).emulators;
if (!["127.0.0.1", "localhost", "[::1]"].some((host) => process.env.FIRESTORE_EMULATOR_HOST === `${host}:${emulators.firestore.port}`) || process.env.EMULATOR_CONFIG !== `../${CONFIG}`) {
  console.error(`✗ يعمل هذا الفحص داخل emulators:exec --config ${CONFIG} ومعه EMULATOR_CONFIG=../${CONFIG} فقط`);
  process.exit(1);
}
if (!existsSync(join(root, ".test-dist/index.html"))) { console.error("✗ ابنِ التطبيق أولاً: vite build --mode emulator --outDir .test-dist"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const backend = createRequire(join(root, "functions/package.json"));
process.env.GCLOUD_PROJECT ||= "demo-stables";
const db = backend("firebase-admin/firestore").getFirestore(backend("firebase-admin/app").initializeApp({ projectId: "demo-stables" }, "send-loss"));
const { launchBrowser } = createRequire(import.meta.url)("./ui-harness.cjs");
const started = Date.now(), today = riyadhDay(), STABLE_NAME = "إسطبل الريان";
const money = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------- المكتوب في القاعدة ----------
let STABLE = "";
async function books() {
  const s = emptyState();
  await Promise.all(collections.map(async (name) => {
    const snap = await db.collection(`stables/${STABLE}/${storageCollection(name)}`).get();
    s[name] = snap.docs.map((d) => normalizeRecord(name, d.id, d.data()));
  }));
  return s;
}
/** كل ما كُتب على خيل التجربة: المبلغ، وعلى من (بدالة الخادم التي تقسم البند على ملاكه). */
async function written(horseId) {
  const s = await books(), horse = s.horses.find((h) => h.id === horseId);
  const on = (item) => itemShares(s, horse, item, riyadhDay()).map((x) => `${x.name} ${x.amount}`).join(" + ");
  return {
    expense: s.expenses.filter((e) => (e.horseIds || []).includes(horseId)).map((e) => ({ amount: e.cost, on: on("expense_" + e.id) })).sort((a, b) => a.amount - b.amount),
    charge: (horse.serviceCharges || []).map((c) => ({ amount: c.amount, quantity: c.quantity, ...(c.cancelled ? { cancelled: true } : { on: on("service_charge_" + c.id) }) })).sort((a, b) => a.amount - b.amount),
    income: s.income.filter((r) => r.horseId === horseId).map((r) => ({ amount: r.amount, status: r.status, on: r.ownerName })).sort((a, b) => a.amount - b.amount),
    booking: s.bookings.filter((b) => b.horseId === horseId).map((b) => ({ amount: b.price, status: b.status, date: b.date, time: b.time, ownerId: b.ownerId })),
  };
}
/** السجلات المكتوبة كما يجب بالضبط: عددها ومبالغها. والفشل يقول المكتوب فعلًا. */
async function wrote(horse, kind, amounts, note) {
  const rows = (await written(horse.id))[kind].filter((x) => !x.cancelled);
  proof(`المكتوب ${note}`, rows);
  assert.deepEqual(rows.map((x) => x.amount), amounts, `${note}: المكتوب ${rows.length} سجل بمبالغ [${rows.map((x) => x.amount).join("، ")}]، والصحيح [${amounts.join("، ")}]`);
  return rows;
}

// ---------- التجهيز ----------
const account = (sub) => DEMO_ACCOUNTS.find((a) => a.sub === sub);
const founder = await signIn(account("demo-founder"));
STABLE = (await founder.call("createStable", { requestId: "seed-stable", name: STABLE_NAME, city: "الرياض" })).stableId;
founder.use(STABLE);
await founder.call("ensureProfile", {});
const A = { id: "seed-loss-owner-a", name: "راشد التجربة" }, B = { id: "seed-loss-owner-b", name: "ماجد التجربة" };
await founder.op("owner.save", "loss-owner-a", { displayName: A.name, phoneNumber: "0556000001" });
await founder.op("owner.save", "loss-owner-b", { displayName: B.name, phoneNumber: "0556000002" });
const nextMonth = addDays(today.slice(0, 7) + "-28", 7).slice(0, 7) + "-01";
const horseData = (name, ownerId) => ({ name, ownerId, status: "boarding", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", entryDate: today, dueDate: nextMonth, registrationNum: "", notes: "", feeding: [] });
let horseNo = 0;
async function newHorse() {
  const n = String(++horseNo).padStart(2, "0"), name = `خيل القطع ${n}`;
  await founder.op("horse.save", `loss-horse-${n}`, horseData(name, A.id));
  return { id: `seed-loss-horse-${n}`, name };
}
let moves = 0;
/** نقل الخيل إلى المالك الثاني من جلسة أخرى، وما على الأول يبقى عليه. */
const moveHorse = (horse) => founder.op("horse.save", `loss-move-${++moves}`, { ...horseData(horse.name, B.id), ownerTransfer: "keep" }, horse.id);
const CARE = { id: "seed-loss-care", name: "عناية تجربة القطع" }, RIDE = { id: "seed-loss-ride", name: "ركوب تجربة القطع" };
await founder.op("service.save", "loss-care", { kind: "horse", name: CARE.name, billing: "per_use", unit: "session", price: 85.75 });
const ride = { kind: "booking", name: RIDE.name, description: "", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "00:00", to: "23:30", capacity: 3, visitorPrice: 100, ownerFree: false, ownerPrice: 60, policy: { freeHours: 2, noShow: "percent", percent: 50 } };
await founder.op("service.save", "loss-ride", ride);
const booking = (who, date, time, extra = {}) => ({ serviceId: RIDE.id, date, time, acceptPolicy: true, expectedPrice: bookingPrice(ride, who), expectedPolicy: bookingPolicy(ride, bookingPrice(ride, who), who).text, ...extra });
console.log(`✓ جُهز المالكان والخدمتان على المحاكي (${Math.round((Date.now() - started) / 1000)} ث)`);

// ---------- المتصفح ----------
const proxy = await startProxy({ port: PORT, config: CONFIG, app: ".test-dist" });
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ar-SA", timezoneId: "Asia/Riyadh" });
// كل رسالة نجاح ظهرت منذ فتح الصفحة، ولو اختفت بعد ثوانٍ.
await context.addInitScript(() => {
  window.__toasts = [];
  const scan = () => document.querySelectorAll(".toast:not(.arrival-notice)").forEach((x) => { const text = x.textContent.trim(); if (text && !window.__toasts.includes(text)) window.__toasts.push(text); });
  new MutationObserver(scan).observe(document, { subtree: true, childList: true, characterData: true });
});
const page = await context.newPage();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(60000);
/** كل طلب operate أرسلته الصفحة، بترتيبه. `reason`: رفض الخادم. */
let calls = [], errors = [], cut = null;
const OPERATE = /\/demo-stables\/us-central1\/operate$/;
await page.route(OPERATE, async (route) => {
  const request = route.request(), { data } = request.postDataJSON(), call = { request, action: data.action, requestId: data.requestId, data: data.data, done: false };
  calls.push(call);
  if (cut?.action !== data.action) return route.continue();
  call.cut = cut.mode; cut = null;
  if (call.cut === "slow") { await sleep(1000); return route.continue(); }
  if (call.cut === "before") return route.abort("connectionreset");
  const reply = await route.fetch({ timeout: 60000 });
  call.server = reply.status();
  if (call.cut === "after") return route.abort("connectionreset");
  call.done = true; // hold: لا يصل الرد، وتحديث الصفحة يلغي الطلب.
});
page.on("response", async (r) => {
  const call = calls.find((c) => c.request === r.request());
  if (!call) return;
  if (r.status() >= 400) { const { error } = await r.json().catch(() => ({})); call.reason = error?.details?.reason || error?.message || String(r.status()); }
  call.done = true;
});
page.on("requestfailed", (r) => { const call = calls.find((c) => c.request === r); if (call) call.done = true; });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()} ${m.location().url || ""}`.trim()); });
/** أخطاء المتصفح غير المقصودة: يُستثنى لكل طلب قطعناه سطر انقطاع واحد، ولكل رفض من الخادم سطر واحد. */
function browserErrors() {
  let cuts = calls.filter((c) => c.cut === "after" || c.cut === "before").length, refusals = calls.filter((c) => c.reason).length;
  return errors.filter((x) => {
    if (/ERR_CONNECTION_RESET\b.*\/operate$/.test(x) && cuts > 0) return cuts--, false;
    if (/status of 4\d\d\b.*\/operate$/.test(x) && refusals > 0) return refusals--, false;
    return true;
  });
}
const toasts = () => page.evaluate(() => window.__toasts);
/** يضغط وينتظر حتى يُعرف مصير الطلب في الصفحة، ويعيده. */
async function press(target, action, mode) {
  const from = calls.length;
  cut = mode ? { action, mode } : null;
  await target.click();
  await eventually(() => assert.ok(calls.length > from && calls.slice(from).every((c) => c.done), `لم يُرسل ${action} أو لم يصل رده`), 60000);
  await sleep(600);
  const sent = calls.slice(from);
  assert.deepEqual(sent.map((c) => c.action), [action], "الطلب المرسل");
  if (mode === "after" || mode === "hold") assert.equal(sent[0].server, 200, "الطلب المقطوع رده يجب أن يكتمل في الخادم أولًا");
  return sent[0];
}
/** ضغطتان في اللحظة نفسها، وثالثة والطلب في الطريق. */
async function hammer(target, action) {
  const el = await target.elementHandle(), from = calls.length;
  cut = { action, mode: "slow" };
  await el.evaluate((b) => { b.click(); b.click(); });
  await sleep(300);
  await el.evaluate((b) => { if (b.isConnected) b.click(); });
  await eventually(() => assert.ok(calls.length > from && calls.slice(from).every((c) => c.done)), 60000);
  await sleep(1500);
  proof("طلبات أرسلتها ثلاث ضغطات", calls.length - from);
}
const text = async (target) => flat(await target.innerText());
const shows = async (target, ...parts) => {
  await target.waitFor();
  await eventually(async () => { const now = await text(target); for (const p of parts) assert.ok(now.includes(p), `المعروض لا يذكر «${p}»: «${now.slice(0, 300)}»`); });
  const now = await text(target);
  proof("المعروض", now.slice(0, 260));
  return now;
};
const noFalseDone = async (note) => assert.deepEqual(await toasts(), [], `${note}: الشاشة قالت «${(await toasts()).join("» و«")}»`);
const offline = async (scope) => { await shows(scope.locator(".notice.error").first(), "تعذر الاتصال"); await noFalseDone("بعد انقطاع الرد"); };

/** يفتح الصفحة من جديد ويدخل الإسطبل إن سُئل عنه. */
async function open() {
  await page.goto(BASE + "/");
  const more = page.getByRole("button", { name: /افتح المزيد$/ }), gate = page.getByRole("main", { name: "اختيار الإسطبل", exact: true });
  await more.or(gate).first().waitFor({ timeout: 60000 });
  if (await gate.isVisible()) await gate.getByRole("button", { name: startsWith(STABLE_NAME) }).click();
  await more.waitFor({ timeout: 60000 });
  await mainNav(page).waitFor();
}
async function login() {
  await page.goto(BASE + "/");
  const enter = page.locator(".header-login");
  await enter.waitFor({ timeout: 60000 });
  await dismissIntro(page);
  await enter.click();
  await page.getByRole("dialog").getByRole("button", { name: /^مالك الإسطبل ·/ }).click();
  const more = page.getByRole("button", { name: /افتح المزيد$/ }), gate = page.getByRole("main", { name: "اختيار الإسطبل", exact: true });
  await more.or(gate).first().waitFor({ timeout: 60000 });
  if (await gate.isVisible()) await gate.getByRole("button", { name: startsWith(STABLE_NAME) }).click();
  await more.waitFor({ timeout: 60000 });
  await dismissIntro(page);
}
const go = (label) => button(mainNav(page), label).click();
async function openHorse(horse) {
  await go("الخيل");
  await page.locator(".horse-card").filter({ has: page.getByRole("heading", { name: horse.name, exact: true }) }).click();
  const card = dialog(page, horse.name);
  await card.waitFor();
  return card;
}
/** «مصروف جديد» من المالية: نوعه «على المالك»، والخيل، والاسم، والمبلغ. */
async function expenseForm(horse, name, cost) {
  await go("المالية");
  await button(page.getByRole("group", { name: "أقسام المالية" }), "المصروفات").click();
  await button(page.locator("main"), "إضافة مصروف").first().click();
  const form = dialog(page, "مصروف جديد");
  await form.getByLabel(/^نوع المصروف/).selectOption("owner_charge");
  await form.getByLabel(/^اسم المصروف/).fill(name);
  await form.getByLabel(/^التكلفة/).fill(String(cost));
  await form.locator("label.check-field").filter({ hasText: horse.name }).locator("input").check();
  return form;
}
/** «مصروف على الخيل» من بطاقته. */
async function horseExpenseForm(horse, name, cost) {
  await button(await openHorse(horse), "إضافة مصروف").click();
  const form = dialog(page, `مصروف على الخيل · ${horse.name}`);
  await form.getByLabel(/^اسم المصروف/).fill(name);
  await form.getByLabel(/^التكلفة/).fill(String(cost));
  await form.getByLabel(/^على من؟/).selectOption("owner");
  return form;
}
async function serviceForm(horse, quantity) {
  const card = await openHorse(horse), panel = card.getByRole("region", { name: "خدمات الخيل" });
  await button(panel, "تسجيل خدمة حسب عدد المرات").click();
  const form = panel.locator(".svc-record");
  await form.getByRole("combobox", { name: /^الخدمة/ }).selectOption(CARE.id);
  await form.getByLabel(/^الكمية/).fill(String(quantity));
  return { card, panel, form };
}
async function paymentForm(horse, amount) {
  await button(await openHorse(horse), "تسجيل دفعة").click();
  const form = dialog(page, "كشف الحساب والدفعات");
  await form.getByLabel(/^المبلغ المستلم/).fill(String(amount));
  return form;
}
const savedBox = (scope) => scope.locator(".saved-record");
/** مبلغ المصروف في بطاقته في صفحة المالية. */
const expenseCard = async (name, amount) => shows(namedCard(page, name).locator(".expense-month-cost"), money(amount));

// ---------- السيناريوهات ----------
const results = [], only = process.env.SEND_LOSS_ONLY?.split(",");
let proofs = [];
const proof = (what, value) => { const line = `${what}: ${typeof value === "string" ? value : JSON.stringify(value)}`; proofs.push(line); console.log(`    ${line}`); };
/** `refused`: كم مرة يرفض الخادم لأن المعرّف محفوظ بمحتوى آخر. أي رفض غيره، أو خطأ في المتصفح، يُفشل السيناريو. */
async function scenario(id, title, run, { refused = 0 } = {}) {
  if (only && !only.includes(id.replace(/\D+$/, ""))) return;
  console.log(`\n── ${id}) ${title}`);
  const from = Date.now(), horses = [];
  proofs = []; calls = []; errors = []; cut = null;
  let detail = "", timer;
  try {
    await Promise.race([(async () => {
      await open();
      await run(async () => { const h = await newHorse(); horses.push(h); return h; });
    })(), new Promise((_, no) => { timer = setTimeout(() => no(new Error("علق السيناريو أكثر من 4 دقائق")), 240_000); })]);
    assert.deepEqual(calls.filter((c) => c.reason).map((c) => c.reason), Array(refused).fill("receipt-different"), "رفض الخادم");
    assert.deepEqual(browserErrors(), [], "أخطاء في المتصفح");
  } catch (e) {
    detail = String(e?.message || e).replace(/\u001b\[\d+m/g, "").split("\n").filter(Boolean).slice(0, 5).join(" / ").slice(0, 700);
    for (const h of horses) proof(`عند الفشل، المكتوب على ${h.name}`, await written(h.id).catch((x) => String(x)));
    proof("عند الفشل، رسائل النجاح", await toasts().catch(() => []));
    proof("عند الفشل، الطلبات", calls.map((c) => [c.action, c.requestId?.slice(0, 8), c.data?.cost ?? c.data?.amount ?? c.data?.quantity ?? "", c.cut || "", c.reason || ""].join(" ").trim()));
    proof("عند الفشل، النافذة", await page.getByRole("dialog").last().innerText({ timeout: 1500 }).then((x) => flat(x).slice(0, 400), () => "لا نافذة"));
    proof("عند الفشل، أخطاء المتصفح", browserErrors());
  } finally { clearTimeout(timer); }
  await page.screenshot({ path: join(OUT, `${detail ? "FAIL" : "PASS"}-${id}.png`) }).catch(() => {});
  const seconds = Math.round((Date.now() - from) / 1000);
  results.push({ id, title, ok: !detail, seconds, detail, proofs });
  console.log(`${detail ? "FAIL" : "PASS"} ${id}) ${title} (${seconds} ث)${detail ? `: ${detail}` : ""}`);
}

await login();

await scenario("1", "مصروف 100 ضاع رده ثم صار 150: سجل واحد 100 معروض وله تعديل، وبعد التعديل 150", async (horse) => {
  const h = await horse(), name = "مصروف القطع الأول", form = await expenseForm(h, name, 100);
  await press(button(form, "حفظ"), "expense.save", "after");
  await wrote(h, "expense", [100], "بعد انقطاع الرد");
  await offline(form);
  await form.getByLabel(/^التكلفة/).fill("150");
  await press(button(form, "حفظ"), "expense.save");
  await wrote(h, "expense", [100], "بعد الحفظ بـ150");
  await noFalseDone("المكتوب 100 والنموذج 150");
  const saved = dialog(page, "سجل محفوظ");
  await shows(savedBox(saved), "ولم يُحفظ ما غيّرته", name, money(100), `على ${A.name}`);
  await button(saved, "تعديل السجل المحفوظ").click();
  const edit = dialog(page, "تعديل مصروف");
  assert.equal(await edit.getByLabel(/^التكلفة/).inputValue(), "100", "نموذج التعديل يبدأ من المحفوظ");
  await edit.getByLabel(/^التكلفة/).fill("150");
  await press(button(edit, "حفظ"), "expense.save");
  await edit.waitFor({ state: "hidden" });
  const [row] = await wrote(h, "expense", [150], "بعد التعديل");
  assert.equal(row.on, `${A.name} 150`);
  assert.deepEqual(await toasts(), ["تم الحفظ بنجاح"]);
  await expenseCard(name, 150);
}, { refused: 1 });

await scenario("2", "مصروف 100 لم يصل الخادم ثم صار 150: سجل واحد 150", async (horse) => {
  const h = await horse(), name = "مصروف القطع الثاني", form = await expenseForm(h, name, 100);
  await press(button(form, "حفظ"), "expense.save", "before");
  await wrote(h, "expense", [], "بعد طلب لم يصل");
  await offline(form);
  await form.getByLabel(/^التكلفة/).fill("150");
  await press(button(form, "حفظ"), "expense.save");
  await form.waitFor({ state: "hidden" });
  const [row] = await wrote(h, "expense", [150], "بعد الحفظ بـ150");
  assert.equal(row.on, `${A.name} 150`);
  assert.deepEqual(await toasts(), ["تم الحفظ بنجاح"]);
  await expenseCard(name, 150);
});

await scenario("3", "مصروف 100 لم يصل وأُغلق نموذجه، ونموذج ثانٍ بالمبلغ نفسه ضاع رده ثم صار 150: سجل واحد", async (horse) => {
  const h = await horse(), name = "مصروف القطع الثالث", first = await horseExpenseForm(h, name, 100);
  await press(button(first, "حفظ"), "expense.save", "before");
  await wrote(h, "expense", [], "بعد طلب لم يصل");
  await button(first, "رجوع").click();
  await button(first.getByRole("alertdialog"), "تجاهل").click();
  await first.waitFor({ state: "hidden" });
  const second = await horseExpenseForm(h, name, 100);
  await press(button(second, "حفظ"), "expense.save", "after");
  await wrote(h, "expense", [100], "بعد النموذج الثاني وقد ضاع رده");
  await offline(second);
  await second.getByLabel(/^التكلفة/).fill("150");
  await press(button(second, "حفظ"), "expense.save");
  await wrote(h, "expense", [100], "بعد الحفظ بـ150");
  await noFalseDone("المكتوب 100 والنموذج 150");
  await shows(savedBox(dialog(page, "سجل محفوظ")), "ولم يُحفظ ما غيّرته", name, money(100), `على ${A.name}`);
}, { refused: 1 });

await scenario("4", "خدمة 85.75 مرتين ضاع ردها ثم صار العدد 3: سجل واحد 171.50، وبعد البديل 257.25 وحده", async (horse) => {
  const h = await horse(), { card, panel, form } = await serviceForm(h, 2);
  await shows(form, money(171.5));
  await press(button(form, "تسجيل"), "service.record", "after");
  await wrote(h, "charge", [171.5], "بعد انقطاع الرد");
  await offline(card);
  await form.getByLabel(/^الكمية/).fill("3");
  await press(button(form, "تسجيل"), "service.record");
  await wrote(h, "charge", [171.5], "بعد التسجيل بعدد 3");
  await noFalseDone("المكتوب 171.50 والنموذج 257.25");
  await shows(savedBox(panel), "ولم يُحفظ ما غيّرته", money(171.5), `على ${A.name}`);
  await button(savedBox(panel), "إلغاء المسجَّل وتسجيله من جديد").click();
  await panel.getByLabel("سبب الإلغاء").fill("العدد ثلاث مرات");
  await press(button(panel.locator(".svc-confirm"), "إلغاء التسجيل"), "service.record.cancel");
  await wrote(h, "charge", [], "بعد إلغاء الأولى وقبل البديل");
  assert.equal(await form.getByLabel(/^الكمية/).inputValue(), "3", "نموذج البديل يعود بما كُتب");
  await shows(form, "أُلغي المسجَّل", money(257.25));
  await press(button(form, "تسجيل"), "service.record");
  await form.waitFor({ state: "hidden" });
  const [row] = await wrote(h, "charge", [257.25], "بعد البديل");
  assert.deepEqual([row.quantity, row.on], [3, `${A.name} 257.25`]);
  proof("كل خدماته ومعها الملغاة", (await written(h.id)).charge);
  await eventually(async () => assert.equal(await panel.locator(".svc-charge").count(), 2));
  assert.deepEqual((await panel.locator(".svc-charge b:not(.svc-strike)").allInnerTexts()).map(flat), [`${money(257.25)} ر.س`], "القائم المعروض");
}, { refused: 1 });

await scenario("5", "دفعة 100 ضاع ردها ثم صارت 150: المكتوب 100 وظاهر، ولا «سُجّلت» كاذبة", async (horse) => {
  const h = await horse(), form = await paymentForm(h, 100);
  await press(button(form, "حفظ"), "income.pay", "after");
  await wrote(h, "income", [100], "بعد انقطاع الرد");
  await offline(form);
  await form.getByLabel(/^المبلغ المستلم/).fill("150");
  await press(button(form, "حفظ"), "income.pay");
  await wrote(h, "income", [100], "بعد الحفظ بـ150");
  await noFalseDone("المكتوب 100 والنموذج 150");
  await shows(savedBox(form), "ولم يُحفظ ما غيّرته", money(100), `على ${A.name}`);
  await button(savedBox(form), "تعديل السجل المحفوظ").waitFor();
  const receipts = await form.locator(".account-receipt summary").allInnerTexts();
  proof("السندات المعروضة", receipts.map(flat));
  assert.equal(receipts.length, 1);
  assert.ok(flat(receipts[0]).includes(money(100)));
}, { refused: 1 });

await scenario("6أ", "مصروف ضاع رده وحُدّثت الصفحة وكُتب نفسه: تنبيه قبل الكتابة، سجل واحد، وبالتجاوز سجلان", async (horse) => {
  const h = await horse(), name = "مصروف القطع السادس", form = await expenseForm(h, name, 100);
  await press(button(form, "حفظ"), "expense.save", "after");
  await wrote(h, "expense", [100], "بعد انقطاع الرد");
  await offline(form);
  await open();
  const again = await expenseForm(h, name, 100), ask = again.getByRole("alertdialog"), before = calls.length;
  await button(again, "حفظ").click();
  await shows(ask, "يوجد سجل مطابق", name, money(100));
  assert.equal(calls.length, before, "أُرسل الطلب قبل التنبيه");
  await button(ask, "تراجع").click();
  await sleep(500);
  assert.equal(calls.length, before);
  await wrote(h, "expense", [100], "بعد التنبيه والتراجع");
  await button(again, "حفظ").click();
  await press(button(ask, "نعم، احفظ"), "expense.save");
  await again.waitFor({ state: "hidden" });
  await wrote(h, "expense", [100, 100], "بعد التجاوز المقصود");
});

await scenario("6ب", "دفعة معلّق ردها وحُدّثت الصفحة وكُتبت نفسها: تنبيه قبل الكتابة، سجل واحد، وبالتجاوز سجلان", async (horse) => {
  const h = await horse(), form = await paymentForm(h, 100);
  await press(button(form, "حفظ"), "income.pay", "hold");
  await wrote(h, "income", [100], "والرد معلّق");
  await shows(form.locator("form button[type=submit]"), "جارٍ الحفظ");
  await noFalseDone("والرد معلّق");
  await open();
  const again = await paymentForm(h, 100), before = calls.length;
  await button(again, "حفظ").click();
  await shows(again.locator("form .notice.warning"), "يوجد سجل مطابق", money(100));
  await sleep(500);
  assert.equal(calls.length, before, "أُرسل الطلب قبل التنبيه");
  await wrote(h, "income", [100], "بعد التنبيه");
  await press(button(again, "تسجيل مرة أخرى"), "income.pay");
  await wrote(h, "income", [100, 100], "بعد التجاوز المقصود");
});

/** نُقل الخيل والنموذج مفتوح: الحفظ مقفل بأي ضغطة، ثم يُؤكَّد الاسم، ثم يُحفظ على من تأكد. */
async function movedForm(h, scope, action, kind, amount) {
  await moveHorse(h);
  const box = scope.locator(".owner-confirm"), save = button(scope, `احفظ على ${B.name}`), before = calls.length;
  await shows(box, `انتقل «${h.name}» من ${A.name} إلى ${B.name}`, `سيُسجَّل المبلغ على ${B.name}`);
  assert.equal(await save.isDisabled(), true, "زر الحفظ مفتوح قبل تأكيد الاسم");
  await save.click({ force: true });
  await save.evaluate((b) => { b.click(); b.click(); });
  await scope.getByLabel(kind === "expense" ? /^التكلفة/ : /^الكمية/).press("Enter");
  await sleep(1000);
  assert.equal(calls.length, before, "أُرسل طلب بلا تأكيد");
  await wrote(h, kind, [], "بعد ضغطات بلا تأكيد");
  await button(box, `تأكيد التسجيل على ${B.name}`).click();
  await press(save, action);
  await scope.waitFor({ state: "hidden" });
  const [row] = await wrote(h, kind, [amount], "بعد تأكيد الاسم");
  assert.equal(row.on, `${B.name} ${amount}`, "على المالك المؤكد وحده");
}
await scenario("7أ", "نُقل الخيل من جلسة أخرى ونموذج المصروف مفتوح: لا كتابة بلا تأكيد، ثم على المؤكد", async (horse) => {
  const h = await horse(), form = await expenseForm(h, "مصروف القطع السابع", 100);
  await movedForm(h, form, "expense.save", "expense", 100);
});
await scenario("7ب", "نُقل الخيل من جلسة أخرى ونموذج الخدمة مفتوح: لا كتابة بلا تأكيد، ثم على المؤكد", async (horse) => {
  const h = await horse(), { form } = await serviceForm(h, 2);
  await movedForm(h, form, "service.record", "charge", 171.5);
});

await scenario("8أ", "ضغطات سريعة على حفظ المصروف: سجل واحد", async (horse) => {
  const h = await horse(), form = await expenseForm(h, "مصروف القطع الثامن", 100);
  await hammer(button(form, "حفظ"), "expense.save");
  await form.waitFor({ state: "hidden" });
  await wrote(h, "expense", [100], "بعد الضغطات");
});
await scenario("8ب", "ضغطات سريعة على تسجيل الخدمة: سجل واحد", async (horse) => {
  const h = await horse(), { panel, form } = await serviceForm(h, 2);
  await hammer(button(form, "تسجيل"), "service.record");
  await form.waitFor({ state: "hidden" });
  await wrote(h, "charge", [171.5], "بعد الضغطات");
  assert.equal(await panel.locator(".svc-charge").count(), 1);
});
await scenario("8ج", "ضغطات سريعة على حفظ الدفعة: سجل واحد", async (horse) => {
  const h = await horse(), form = await paymentForm(h, 100);
  await hammer(button(form, "حفظ"), "income.pay");
  await form.locator(".account-receipt").first().waitFor();
  await wrote(h, "income", [100], "بعد الضغطات");
  assert.equal(await form.locator(".account-receipt").count(), 1);
});

const servicesPage = async (name) => { await go("الخدمات والحجوزات"); await page.getByRole("group", { name: "أقسام الخدمات" }).getByRole("button", { name: startsWith(name) }).click(); };
const bookingRow = (name) => page.locator(".svc-bk").filter({ hasText: name });
await scenario("9أ", "الحجز: اختيار الخيل الثاني والنموذج مفتوح لا يمسحه، والحجز على الثاني وحده", async (horse) => {
  const one = await horse(), two = await horse();
  await servicesPage("حجز جديد");
  await page.locator("section.card").filter({ has: page.locator(".svc-row > b", { hasText: RIDE.name }) }).getByRole("button", { name: "احجز موعدًا", exact: true }).click();
  await page.locator(".svc-days button").nth(2).click();
  const slot = page.locator(".svc-slots button").filter({ hasText: startsWith("11:00") });
  await slot.click();
  await button(page.getByRole("group", { name: "الحجز باسم" }), "مالك خيل").click();
  const pick = page.getByRole("combobox", { name: /^الخيل/ });
  await pick.selectOption(one.id);
  await sleep(300);
  assert.equal(await pick.count(), 1, "انمسح النموذج عند اختيار الخيل الأول");
  await pick.selectOption(two.id);
  await sleep(700);
  assert.equal(await pick.count(), 1, "انمسح النموذج عند اختيار الخيل الثاني");
  assert.deepEqual([await pick.inputValue(), await slot.getAttribute("aria-pressed")], [two.id, "true"], "المختار باقٍ");
  assert.equal(await page.locator("main .notice.error").count(), 0, "تنبيه بلا سبب");
  await page.getByLabel("أُبلغ صاحب الحجز بالسياسة ووافق عليها").check();
  await press(page.getByRole("button", { name: /^تأكيد الحجز/ }), "booking.create");
  await shows(page.locator(".svc-ok"), "تم حفظ الحجز");
  await wrote(one, "booking", [], "على الخيل الأول");
  const [row] = await wrote(two, "booking", [60], "على الخيل الثاني");
  assert.deepEqual([row.date, row.time, row.ownerId, row.status], [addDays(today, 2), "11:00", A.id, "confirmed"]);
});

await scenario("9ب", "صندوق الرفض مفتوح وصاحب الحجز يغيّر موعده من جلسته: الشاشة لا تتوقف والمكتوب باقٍ", async () => {
  const guest = { sub: "send-loss-visitor", email: "send-loss-visitor@demo.example", name: "زائر تجربة القطع" }, visitor = (await signIn(guest)).use(STABLE);
  await founder.call("manageMember", { action: "create", data: { email: guest.email, displayName: guest.name, phoneNumber: "0556000003", role: "visitor" } });
  await visitor.call("ensureProfile", {});
  await visitor.op("booking.create", "loss-visit", booking("visitor", addDays(today, 3), "10:00"));
  await servicesPage("الحجوزات");
  const row = bookingRow(guest.name);
  await button(row, "رفض").click();
  const box = row.getByRole("group", { name: "رفض", exact: true });
  await box.getByLabel(/سبب/).fill("الميدان مشغول");
  await visitor.op("booking.move", "loss-visit-move", { date: addDays(today, 3), time: "10:30" }, "seed-loss-visit");
  await eventually(async () => assert.equal(flat(await row.locator("time").innerText()), "10:30"));
  await sleep(700);
  assert.deepEqual(browserErrors(), [], "أخطاء في المتصفح بعد تغيّر الحجز");
  assert.equal(await box.getByLabel(/سبب/).inputValue(), "الميدان مشغول", "المكتوب في الصندوق");
  const said = await shows(row.locator(".notice.error"));
  assert.doesNotMatch(said, /انتقل الخيل/, "تنبيه نقل ملكية ولم يُنقل خيل");
  await button(box, "تراجع").click();
  await box.waitFor({ state: "hidden" });
  const saved = (await books()).bookings.find((b) => b.id === "seed-loss-visit");
  proof("المكتوب", [saved.status, saved.time]);
  assert.deepEqual([saved.status, saved.time], ["pending", "10:30"]);
});

await scenario("9ج", "تأكيد «لم يحضر» مفتوح ويُسجَّل الحضور من جلسة أخرى: يُغلق بلا توقف، ومبلغ الجلسة مرة واحدة", async (horse) => {
  const h = await horse(), id = "seed-loss-session", date = addDays(today, 4);
  await founder.op("booking.create", "loss-session", booking("owner", date, "12:00", { who: "owner", horseId: h.id }));
  // موعد بدأ، بلا انتظار أيام: التاريخ وعداد المكان معًا على المحاكي وحده (كما في ui-e2e).
  const slots = (d) => db.doc(`stables/${STABLE}/bookingSlots/${RIDE.id}_${d}`), batch = db.batch();
  batch.update(db.doc(`stables/${STABLE}/bookings/${id}`), { date: today, time: "00:00" });
  batch.update(slots(date), { "counts.12:00": 0 });
  batch.set(slots(today), { date: today, serviceId: RIDE.id, counts: { "00:00": 1 } }, { merge: true });
  await batch.commit();
  await servicesPage("الحجوزات");
  const row = bookingRow(h.name);
  await button(row, "لم يحضر").click();
  const box = row.getByRole("group", { name: "تسجيل عدم الحضور", exact: true });
  await box.waitFor();
  await founder.op("booking.attendance", "loss-session-attended", { attended: true }, id);
  await row.locator(".svc-pill").filter({ hasText: exact("حضر") }).waitFor();
  await box.waitFor({ state: "hidden" });
  await sleep(700);
  assert.deepEqual(browserErrors(), [], "أخطاء في المتصفح بعد تغيّر الحجز");
  proof("المعروض", await text(row));
  assert.doesNotMatch(await text(row), /انتقل الخيل/, "تنبيه نقل ملكية ولم يُنقل خيل");
  const [line] = await wrote(h, "charge", [60], "بعد تسجيل الحضور");
  assert.equal(line.on, `${A.name} 60`);
  await servicesPage("حجز جديد");
});

await browser.close().catch(() => {});
await new Promise((done) => proxy.close(done));
const failed = results.filter((r) => !r.ok);
writeFileSync(join(OUT, "report.json"), JSON.stringify(results, null, 2));
console.log(`\nانقطاع الرد: ${results.length - failed.length} PASS, ${failed.length} FAIL في ${Math.round((Date.now() - started) / 1000)} ث · اللقطات في ${OUT}`);
for (const r of failed) console.log(`  ✗ ${r.id}) ${r.title}: ${r.detail}`);
process.exit(failed.length || !results.length ? 1 : 0);
