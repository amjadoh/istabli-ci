// إسطبلي: فحص مركّز على المحاكي لـ«جرّب ببيانات تجريبية» في إسطبل أُنشئ كما تنشئه الواجهة.
// الإسطبل الجديد فيه سجلات نظام قبل أي سجل للمستخدم: الإعدادات والشعار ومسودة الصفحة (createStable)، ثم فترة
// الشهر الجاري وسندها (صيانة فتح التطبيق finance.rollover). التعبئة كانت ترفضه برسالة «توجد سجلات سابقة تتداخل
// مع فترة العرض». هنا: التعبئة تنجح بمرحلتيها، لا ملاحظة «بيانات تحتاج مراجعة» لتكلفة الخيل، والمسح يعيد الإسطبل
// كما كان قبل التعبئة وثيقةً وثيقة، ولو أرسل التطبيق صيانة الفتح (finance.rollover) بعد التعبئة: الصيانة ليست تعديلاً
// من المستخدم فلا تُبقي سجلاً تجريبياً. (تغيّر اليوم والشهر لا يُحاكى هنا لأن ساعة الخادم حقيقية؛ يغطيه
// tests/sample-system-rows.test.ts.)
// التشغيل (محاكي الاختبار وحده):
//   EMULATOR_CONFIG=../firebase.ui.json firebase emulators:exec --config firebase.ui.json --project demo-stables \
//     --only auth,firestore,functions "node --import tsx scripts/sample-fill-check.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { root, PROJECT } from "./env.mjs";
import { assertLocal } from "./store-shots.mjs";

// لا شيء هنا يعمل إلا على محاكي هذا الإعداد: firebase-admin بلا محاكي قد يصل لمشروع حقيقي.
assertLocal(process.env, JSON.parse(readFileSync(join(root, "firebase.ui.json"), "utf8")));
const backend = createRequire(join(root, "functions/package.json"));
process.env.GCLOUD_PROJECT ||= PROJECT;
const adminApp = backend("firebase-admin/app").initializeApp({ projectId: PROJECT }, "sample-fill-check");
const db = backend("firebase-admin/firestore").getFirestore(adminApp);
const { png } = createRequire(import.meta.url)("./layers-ui-check.cjs");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** قيمة مخزَّنة بصيغة ثابتة للمقارنة الحرفية: الطوابع الزمنية والبايتات بنوعها، والمفاتيح مرتبة. */
function canon(value) {
  if (value === null || typeof value !== "object") return value;
  if (typeof value.toDate === "function") return { $timestamp: [value.seconds, value.nanoseconds] };
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString("base64") };
  if (Array.isArray(value)) return value.map(canon);
  return Object.fromEntries(Object.keys(value).sort().map((name) => [name, canon(value[name])]));
}
/** كل وثائق الإسطبل (وثيقته وكل مجموعاته الفرعية) كما هي في قاعدة البيانات. */
async function dump(stableId) {
  const out = new Map(), top = db.doc("stables/" + stableId);
  out.set(top.path, JSON.stringify(canon((await top.get()).data())));
  const walk = async (ref) => {
    for (const group of await ref.listCollections())
      for (const doc of (await group.get()).docs) {
        out.set(doc.ref.path, JSON.stringify(canon(doc.data())));
        await walk(doc.ref);
      }
  };
  await walk(top);
  return out;
}
/** ينتظر حتى تهدأ كتابات الخادم اللاحقة (المشغّلات) ثم يعيد محتوى الإسطبل. */
async function settled(stableId) {
  let last = await dump(stableId);
  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    const next = await dump(stableId);
    if (next.size === last.size && [...next].every(([path, value]) => last.get(path) === value)) return next;
    last = next;
  }
  throw new Error("لم تهدأ كتابات الخادم في الإسطبل");
}

const { signIn } = await import("./emulator-client.ts");
const { DEMO_ACCOUNTS } = await import("../src/demo-accounts.ts");
const { collections, emptyState } = await import("../functions/src/domain.ts");
const { normalizeRecord, storageCollection } = await import("../functions/src/records.ts");
const { operationalFollowUp } = await import("../functions/src/follow-up.ts");
const { businessDay } = await import("../functions/src/dates.ts");
const { blankPeriod } = await import("../functions/src/sample-data.ts");
const { requiresStartupMaintenance } = await import("../src/startup-data.ts");

/** حالة الإسطبل كما يقرؤها الخادم. */
async function stateOf(stableId) {
  const state = emptyState();
  for (const name of collections)
    state[name] = (await db.collection(`stables/${stableId}/${storageCollection(name)}`).get()).docs.map((doc) => normalizeRecord(name, doc.id, doc.data()));
  return state;
}

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

const manager = await signIn(DEMO_ACCOUNTS.find((account) => account.sub === "demo-founder"));
try {
  // ---- ١) إسطبل كما تنشئه الواجهة: الاسم والمدينة والشعار والوصف والموقع، ثم ما يفعله التطبيق عند أول فتح ----
  const { stableId } = await manager.call("createStable", {
    requestId: randomUUID(), name: "إسطبل التجربة", city: "بريدة", district: "",
    logo: "data:image/png;base64," + png(512, 384, [30, 80, 150]).toString("base64"),
    description: "إيواء وتدريب ودروس ركوب للمبتدئين", mapUrl: "https://www.google.com/maps?q=26.326000,43.975000",
  });
  manager.use(stableId);
  await manager.call("ensureProfile", { language: "ar" });
  // صيانة فتح التطبيق (src/service.ts): مالك الإسطبل يرسل finance.rollover بمعرّف طلب عشوائي حين لا توجد فترة للشهر الجاري.
  const today = businessDay(new Date().toISOString()), month = today.slice(0, 7);
  same(requiresStartupMaintenance(await stateOf(stableId), today), true, "الإسطبل الجديد يحتاج صيانة الفتح");
  await manager.call("operate", { action: "finance.rollover", requestId: randomUUID() });
  const sample = (action, extra = {}) => manager.call("sampleData", { stableId, action, language: "ar", ...extra });

  const before = await settled(stableId);
  const folders = (snapshot) => [...new Set([...snapshot.keys()].map((path) => path.split("/")[2]).filter(Boolean))].sort();
  console.log("  سجلات النظام قبل التعبئة:", folders(before).join("، "), `(${before.size} وثيقة)`);
  const initial = await stateOf(stableId);
  // السجل الذي كانت التعبئة تصطدم به: فترة الشهر الجاري الفارغة التي فتحتها الصيانة.
  same(initial.financialPeriods.map((period) => period.id), [month], "فترة الشهر الجاري موجودة قبل التعبئة");
  ok(initial.financialPeriods.every(blankPeriod), "وأساسها فارغ");
  same([initial.horses.length, initial.owners.length, initial.mealTypes.length, initial.expenses.length, initial.services.length, initial.bookings.length], [0, 0, 0, 0, 0, 0], "لا سجلات للمستخدم");
  same((await sample("status")).active, false);

  // ---- ٢) التعبئة بمرحلتيها كما يرسلها التطبيق ----
  const ready = await sample("prepare");
  ok(ready.pending === true && Number.isInteger(ready.generation), "المرحلة الأولى: " + JSON.stringify(ready));
  same((await sample("status")).pending, true);
  const filled = await sample("finish", { generation: ready.generation });
  ok(filled.active === true && filled.created > 300, "المرحلة الثانية: " + JSON.stringify(filled));
  const state = await stateOf(stableId);
  same([state.horses.length, state.owners.length, state.financialPeriods.length], [6, 4, 3], "خيل وملاك وثلاث فترات");
  same(state.settings.find((row) => row.id === "main").sampleData, true, "علامة الشريط");
  // ---- ٣) لا ملاحظة «بيانات تحتاج مراجعة» لتكلفة الخيل في الإسطبل المعبأ ----
  const observations = operationalFollowUp(state, today).observations;
  same(observations.filter((note) => note.code === "horse_cost_incomplete"), [], "ملاحظات تكلفة الخيل");
  console.log("  ملاحظات المتابعة بعد التعبئة:", observations.length ? observations.map((note) => note.code).join("، ") : "لا شيء");
  // فتح التطبيق مرة أخرى في اليوم نفسه لا يحتاج صيانة جديدة (شرط التطبيق نفسه)، فلا يُرسل أمر يعلّم سجلاً كأن المستخدم عدّله.
  same(requiresStartupMaintenance(state, today), false, "لا صيانة عند إعادة الفتح في اليوم نفسه");
  same((await sample("status")).edited, 0, "لا سجل معلَّم");
  // ---- ٤) صيانة الفتح نفسها التي يرسلها التطبيق في يوم لاحق: تعيد كتابة سجلات تجريبية ولا تعلّمها كتعديل من المستخدم ----
  const stored = async () => new Map((await db.collection(`stables/${stableId}/financialPeriods`).get()).docs.map((doc) => [doc.id, doc.updateTime.toMillis()]));
  const receipts = async () => (await db.collection(`stables/${stableId}/activities`).get()).docs.map((doc) => doc.ref.path);
  const periodsBefore = await stored(), receiptsBefore = new Set(await receipts());
  await manager.call("operate", { action: "finance.rollover", requestId: randomUUID() });
  const maintenance = (await receipts()).filter((path) => !receiptsBefore.has(path));
  same(maintenance.length, 1, "سند الصيانة بعد التعبئة");
  const rewritten = [...await stored()].filter(([id, time]) => periodsBefore.get(id) !== time).map(([id]) => id);
  console.log("  فترات أعادت الصيانة كتابتها بعد التعبئة:", rewritten.join("، ") || "لا شيء");
  same((await sample("status")).edited, 0, "الصيانة لا تعلّم سجلاً كأن المستخدم عدّله");

  // ---- ٥) المسح يعيد الإسطبل كما كان قبل التعبئة ----
  const cleared = await sample("clear");
  same([cleared.active, cleared.removed, cleared.kept], [false, filled.created, 0], "المسح: " + JSON.stringify(cleared));
  const after = await settled(stableId);
  for (const [path, value] of before) {
    // علامة تحديث الدفاتر تتقدم عمداً مع التعبئة والمسح لتعيد الشاشات المفتوحة قراءة دفاترها.
    if (path.endsWith("/operationUpdates/ledger")) continue;
    same(after.get(path), value, "تغيّر سجل كان قبل التعبئة: " + path);
  }
  // الجديد بعد المسح: وثيقتا الخادم (حالة البيانات التجريبية وعلامة تحديث الدفاتر) وسند الصيانة التي أُرسلت بعد التعبئة.
  const expectedNew = [`stables/${stableId}/operationUpdates/ledger`, `stables/${stableId}/sampleData/state`, ...maintenance].filter((path) => !before.has(path)).sort();
  same([...after.keys()].filter((path) => !before.has(path)).sort(), expectedNew, "وثائق باقية بعد المسح");
  const final = await stateOf(stableId);
  same(final.financialPeriods.map((period) => period.id), [month]);
  ok(final.financialPeriods.every(blankPeriod), "فترة الشهر الجاري عادت فارغة");
  same("sampleData" in (await db.doc(`stables/${stableId}/settings/main`).get()).data(), false, "الإعدادات بلا علامة الشريط كما كانت");
  same((await sample("status")).active, false);
  console.log(`PASS sample fill on a UI-created stable: ${checks} checks (prepare+finish created ${filled.created} records in ${filled.writes} writes, no horse cost notes, start-up maintenance after the fill marked nothing as edited, clear removed ${cleared.removed} and restored ${before.size} pre-fill documents)`);
} finally {
  const { deleteApp } = await import("firebase/app");
  await deleteApp(manager.db.app);
  await backend("firebase-admin/app").deleteApp(adminApp);
}
