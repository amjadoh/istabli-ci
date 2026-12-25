// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// تجربة الحجم لإسطبلي: إسطبلات كثيرة وخيل وزوار بحسابات وهمية، وكل خاصية تمر من وظائف الخادم نفسها وقواعد
// قاعدة البيانات، كما يفعل التطبيق. محدَّدة سلفاً (نفس التشغيل يعطي نفس الخطوات) وتُكمَل بعد الانقطاع:
// كل خطوة لها مفتاح محفوظ في ملف الحالة، ومعرّفات الطلبات ثابتة، فإعادة التشغيل تكمل ولا تكرر.
//
//   المحاكي:  EMULATOR_CONFIG=../firebase.json firebase emulators:exec --project demo-stables --only auth,firestore,functions \
//               "tsx scripts/trial/run.ts --target=emulator --stables=4 --visitors=30"
//   الحقيقي:  ALLOW_LIVE_TRIAL=1 tsx scripts/trial/run.ts --target=live --stage=1|2|3   (بموافقة أمجد فقط)
//
// القاعدة الصارمة: لا يُلمس إلا إسطبل أنشأه حساب «manager» من حسابات التجربة (Harness.guard يوقف أي طلب لغيره).
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { nextMonth, type Row, type State as DomainState } from "../../functions/src/domain";
import { accountRevision, planPayment } from "../../functions/src/accounts";
import { normalizeRecord } from "../../functions/src/records";
import { bookingPolicy, bookingPrice, generateSlots } from "../../functions/src/services";
import { searchToken } from "../../functions/src/layer-text";
import { type Client, FatalError, Harness, NOTES_DIR, TrialError, loadTarget, type CallOptions, type Role, type TargetName, type TrialAccount } from "./client";
import { BOARDING_TERMS, VISIT_TERMS, logoPng, stablePlan } from "./data";
import { requestId as rid, stableOwner } from "./pure";
import { writeReport } from "./report";

// ---------- الإعداد ----------
const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, value = "1"] = arg.replace(/^--/, "").split("=", 2);
  return [key, value];
}));
const targetName = args.target as TargetName;
if (targetName !== "emulator" && targetName !== "live") { console.error("حدد الهدف صراحة: --target=emulator أو --target=live"); process.exit(1); }
const STAGES: Record<string, { stables: number; visitors: number }> = { "1": { stables: 1, visitors: 5 }, "2": { stables: 5, visitors: 40 }, "3": { stables: 50, visitors: 300 } };
if (targetName === "live" && !STAGES[args.stage]) { console.error("الهدف الحقيقي على مراحل: --stage=1 ثم 2 ثم 3"); process.exit(1); }
// الزائران ٢٩٩ و٣٠٠ حسابان مخصصان لفحص الحدود (bookingCaps و joinCap)، فلا يدخلان سلسلة الزوار العادية.
const size = targetName === "live" ? { ...STAGES[args.stage], visitors: Math.min(298, STAGES[args.stage].visitors) } : { stables: Math.min(50, Number(args.stables || 4)), visitors: Math.min(298, Number(args.visitors || 30)) };
const stageLabel = targetName === "live" ? `live-${args.stage}` : `emulator-${size.stables}x${size.visitors}`;
const target = loadTarget(targetName);
const dir = join(NOTES_DIR, targetName);
mkdirSync(dir, { recursive: true });
const stateFile = join(dir, "state.json"), logFile = join(dir, "calls.jsonl");
// المحاكي يبدأ بقاعدة فارغة في كل تشغيل، فتبدأ حالته من جديد (إلا مع --resume داخل تشغيل المحاكي نفسه).
if (targetName === "emulator" && !args.resume) for (const f of [stateFile, logFile]) rmSync(f, { force: true });

type StableState = {
  idx: number; id: string; name: string; managerN: number; staffN: number; ownerNs: number[];
  terms: { boarding: number; visit: number }; description: string; pageVersion: number; published: boolean;
  horses: string[]; bookings: string[]; consents: string[]; members: string[]; visitors: number[];
  rank: number; imminent: number; late: number; slotUse?: Record<string, number>;
};
type Attendance = { key: string; s: number; v: number; bookingId: string; date: string; time: string; plan: "attended" | "no_show" };
type TrialState = {
  target: string; createdAt: string; done: Record<string, any>; stables: Record<number, StableState>;
  visitors: Record<number, { stables: number[]; rank: number }>; attendance: Attendance[]; trackings: Record<string, string[]>;
};
const state: TrialState = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8"))
  : { target: targetName, createdAt: new Date().toISOString(), done: {}, stables: {}, visitors: {}, attendance: [], trackings: {} };
let dirty = false, lastSave = 0;
function save(force = false) {
  if (!dirty && !force) return;
  if (!force && Date.now() - lastSave < 2000) return;
  writeFileSync(stateFile + ".tmp", JSON.stringify(state));
  renameSync(stateFile + ".tmp", stateFile);
  dirty = false; lastSave = Date.now();
}
const touch = () => { dirty = true; save(); };
process.on("SIGINT", () => { save(true); process.exit(130); });
process.on("SIGTERM", () => { save(true); process.exit(143); });

const h = new Harness(target, logFile);
h.stage = stageLabel;
for (const s of Object.values(state.stables)) if (s.id) h.allowStable(s.id);

/** خطوة محفوظة: إن اكتملت في تشغيل سابق تُعاد نتيجتها بلا أي طلب. */
async function step<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (key in state.done) return state.done[key] as T;
  const value = await fn();
  state.done[key] = value === undefined ? null : value;
  touch();
  return value;
}
/** خطوة لا يتوقف ما بعدها على نجاحها: فشلها غير المتوقع مسجَّل، وتُعاد في التشغيل التالي. */
async function soft<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
  try { return await step(key, fn); }
  catch (e) { if (e instanceof TrialError) return undefined; throw e; }
}
const add = (list: string[], id: string) => { if (!list.includes(id)) { list.push(id); touch(); } };
async function pool<T>(items: T[], width: number, label: (x: T) => string, fn: (x: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await fn(item); }
      catch (e) {
        if (e instanceof FatalError) throw e;
        console.log(`  ⚠ توقفت سلسلة ${label(item)}: ${(e as Error).message.slice(0, 200)}`);
        if (!(e instanceof TrialError)) h.check("harness", `سلسلة ${label(item)}`, false, String((e as Error).stack || e).slice(0, 600));
      }
    }
  }));
}

// ---------- الوقت (الرياض +03:00 بلا توقيت صيفي) ----------
const HOUR = 3600_000;
const riyadhDay = (ms = Date.now()) => new Date(ms + 3 * HOUR).toISOString().slice(0, 10);
const riyadhTime = (ms: number) => new Date(ms + 3 * HOUR).toISOString().slice(11, 16);
const day = (offset: number, from = riyadhDay()) => { const [y, m, d] = from.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10); };
const lastMonth = () => { const [y, m] = riyadhDay().split("-").map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
const slotStart = (date: string, time: string) => Date.parse(`${date}T${time}:00+03:00`);
/** أول موعد على شبكة نصف الساعة يبدأ بعد notBefore (خدمة «زيارة الإسطبل» تعمل كل يوم 00:00–23:30، آخر موعد 23:00). */
function gridSlot(notBefore: number, skip = 0) {
  let t = Math.ceil(notBefore / (HOUR / 2)) * (HOUR / 2);
  for (let left = skip; ; t += HOUR / 2) {
    if (riyadhTime(t) === "23:30") continue;
    if (left-- <= 0) return { date: riyadhDay(t), time: riyadhTime(t) };
  }
}

// ---------- الحسابات ----------
const account = (role: Role, n: number): TrialAccount => {
  const found = target.accounts.find((a) => a.role === role && a.n === n);
  if (!found) throw new Error(`لا حساب ${role} ${n}`);
  return found;
};
const signIn = (role: Role, n: number) => h.signIn(account(role, n));
/** عميل للحساب مربوط بإسطبل (نسخة خفيفة: نفس الرمز، إسطبل مختلف). */
const as = async (role: Role, n: number, stableId: string) => (await signIn(role, n)).at(stableId);
const SAMPLE = "sample-1-";
// إسطبلي: معرّفات مجموعة العرض الجديدة، ومن ضمنها خيل الإسطبل.
const SAMPLE_HORSES = ["rayah", "najmah", "fares", "wadha", "muzna", "ghaith"].map((k) => `${SAMPLE}horse-${k}`);
const RIDING = `${SAMPLE}svc-riding`;
const NOT_MEMBER = /غير مسجل لدى الإسطبل/;
const STAFF_ONLY = /للإدارة والموظف فقط/;
const REJECT = new Set([2, 11, 23]), SUSPEND = 3, HIDE = 4, DRAFT_ONLY = 6;

const total = { stables: size.stables, visitors: size.visitors };
const stableIdxs = Array.from({ length: total.stables }, (_, i) => i);
const st = (idx: number) => state.stables[idx];
const manager = (idx: number) => as("manager", st(idx).managerN, st(idx).id);
function f(feature: string): { feature: string };
function f(feature: string, expect: RegExp): CallOptions;
function f(feature: string, expect?: RegExp) { return { feature, ...(expect ? { expect } : {}) }; }

// =====================================================================================================
// أ) الإسطبلات: الإنشاء، البيانات التجريبية، عمليات الإدارة، الشروط، الصفحة العامة
// =====================================================================================================
async function setupStable(idx: number) {
  const plan = stablePlan(idx), { manager: managerN, slot } = stableOwner(idx);
  const boss = await signIn("manager", managerN);
  const K = (k: string) => `s${idx}:${k}`;
  if (idx === 0) {
    // مدخلات خاطئة عند التسجيل: لا يُنشأ شيء.
    await soft(K("bad-map"), () => boss.call("createStable", { requestId: rid(boss.tag, "bad-map"), name: plan.name, city: plan.city, mapUrl: "https://example.com/maps" }, f("stables", /خرائط Google/)));
    await soft(K("bad-logo"), () => boss.call("createStable", { requestId: rid(boss.tag, "bad-logo"), name: plan.name, city: plan.city, logo: Buffer.from("<svg onload=alert(1)>").toString("base64") }, f("stables", /ليس صورة|تعذر قراءة الصورة/)));
    await soft(K("bad-name"), () => boss.call("createStable", { requestId: rid(boss.tag, "bad-name"), name: "x", city: plan.city }, f("stables", /اكتب اسم الإسطبل/)));
  }
  const created = await step(K("create"), () => boss.call("createStable", {
    requestId: rid(boss.tag, "stable", slot), name: plan.name, city: plan.city, district: plan.district,
    description: plan.description, mapUrl: plan.mapUrl, logo: logoPng(idx),
  }, f("stables")));
  if (!st(idx)) {
    state.stables[idx] = {
      idx, id: created.stableId, name: plan.name, managerN, staffN: idx % 2 === 1 ? ((idx >> 1) % 10) + 1 : 0,
      ownerNs: Array.from({ length: 1 + (idx % 3) }, (_, k) => ((idx * 3 + k) % 40) + 1),
      terms: { boarding: 0, visit: 0 }, description: plan.description, pageVersion: 0, published: false,
      horses: [], bookings: [], consents: [], members: [boss.uid], visitors: [], rank: 0, imminent: 0, late: 0,
    };
    touch();
  }
  const s = st(idx);
  h.allowStable(s.id);
  const mgr = await manager(idx);
  // إعادة الطلب نفسه تعيد الإسطبل نفسه.
  await soft(K("create-again"), async () => {
    const again = await boss.call("createStable", { requestId: rid(boss.tag, "stable", slot), name: "اسم آخر", city: plan.city }, f("stables"));
    h.check("stables", "إعادة إنشاء الإسطبل بنفس الطلب تعيد المعرّف نفسه", again.stableId === s.id && again.created === false, JSON.stringify(again), s.id);
  });
  await step(K("profile"), () => mgr.call("ensureProfile", {}, f("stables")));

  // «جرّب ببيانات تجريبية»: ٦ خيل و٤ ملاك وأعلاف ومصاريف وخدمات وحجوزات.
  await step(K("fill"), async () => {
    const filled = await mgr.call("sampleData", { action: "fill" }, f("sample"));
    return { created: filled.created };
  });
  for (const id of SAMPLE_HORSES) add(s.horses, id);
  const sampleBookings = (await mgr.query(`stables/${s.id}`, "bookings", {limit:100}, {feature:"sample"})) || [];
  for (const [month,count] of [6,8,10].entries()) {
    for(let k=0;k<count;k++) add(s.bookings,`${SAMPLE}visit-${month}-${k}`);
  }
  for(const booking of sampleBookings.filter(b=>b.id.startsWith(SAMPLE+"next-"))) add(s.bookings,booking.id);
  await soft(K("fill-twice"), () => mgr.call("sampleData", { action: "fill" }, f("sample", /البيانات التجريبية موجودة|خيل مسجلة/)));
  await soft(K("fill-status"), async () => {
    const status = await mgr.call("sampleData", { action: "status" }, f("sample"));
    h.check("sample", "حالة البيانات التجريبية فعّالة", status.active === true && status.created > 20, JSON.stringify(status), s.id);
  });

  // عمليات الإدارة الحقيقية (كما في scripts/seed.ts) فوق البيانات التجريبية.
  const O = f("operations");
  const ownerIds: string[] = [];
  for (const [k, name] of [["a", `سلطان العتيبي ${idx + 1}`], ["b", `هيفاء الدوسري ${idx + 1}`]] as const) {
    const id = rid(mgr.tag, s.idx, "owner", k);
    ownerIds.push(id);
    await step(K(`owner-${k}`), () => mgr.op("owner.save", id, { displayName: name, phoneNumber: `05610${String(10000 + idx * 2 + (k === "a" ? 0 : 1)).slice(-5)}`, notes: "مالك تجربة الحجم" }, O));
  }
  const mealId = rid(mgr.tag, s.idx, "meal-bran");
  await soft(K("meal"), () => mgr.op("meal.save", mealId, { name: "نخالة", unit: "كيس 30 كجم", minThreshold: 4, currentStock: 0 }, O));
  await soft(K("purchase"), () => mgr.op("stock.purchase", rid(mgr.tag, s.idx, "purchase-bran"), {
    amount: 20, total: 20 * 45, paidAt: day(-3), method: "cash", supplier: "مؤسسة أعلاف التجربة", invoiceNumber: `TRIAL-${idx + 1}-1`,
  }, O, mealId));
  await soft(K("purchase-2"), () => mgr.op("stock.purchase", rid(mgr.tag, s.idx, "purchase-barley"), {
    amount: 10, total: 10 * 66, paidAt: day(-1), method: "bank", supplier: "مؤسسة أعلاف التجربة", invoiceNumber: `TRIAL-${idx + 1}-2`,
  }, O, `${SAMPLE}feed-barley`));
  for (let n = 0; n < 1 + idx % 3; n++) {
    const id = rid(mgr.tag, s.idx, "horse", n), entry = day(-40 - n * 11);
    const ok = await soft(K(`horse-${n}`), () => mgr.op("horse.save", id, {
      name: ["الأدهم", "شقراء", "العنود"][n] + ` ${idx + 1}`, ownerId: ownerIds[n % 2], status: n === 1 ? "boarding_breeding" : "boarding", boardingFee: 1400 + n * 150,
      entryDate: entry, dueDate: nextMonth(entry), notes: "خيل تجربة الحجم",
      feeding: [{ mealTypeId: `${SAMPLE}feed-barley`, quantity: 3 }, { mealTypeId: `${SAMPLE}feed-alfalfa`, quantity: 0.3 }],
    }, O).then(() => true));
    if (ok) add(s.horses, id);
  }
  const rentId = rid(mgr.tag, s.idx, "expense-rent");
  await soft(K("expense"), () => mgr.op("expense.save", rentId, { name: "إيجار الأرض", cost: 1200, frequency: "monthly", startMonth: day(-120).slice(0, 7), expenseCategory: "other" }, O));
  await soft(K("expense-pay"), () => mgr.op("expense.pay", rid(mgr.tag, s.idx, "pay-rent"), { amount: 500, expectedRemaining: 1200, paidAt: day(-1), period: lastMonth() }, O, rentId));
  await soft(K("expense-once"), () => mgr.op("expense.save", rid(mgr.tag, s.idx, "expense-fence"), { name: "صيانة السور", cost: 350.5, frequency: "once", incurredAt: day(-2), chargedTo: "stable", expenseCategory: "other" }, O));

  // التحصيل: دورة كاملة لخيل، ودفعة جزئية لخيل آخر (بنفس ما يحسبه التطبيق: المبلغ المتوقع ونسخة كشف الحساب).
  await soft(K("collect"), async () => {
    // إسطبلي (الجولة ٣١): «income.collect» متوقف على الخادم، فالدورة الكاملة تُسدَّد بـ«income.pay» (متأخرات الشهر المستحق) بالمبلغ
    // الذي يحسبه التطبيق نفسه ونسخة كشف الحساب؛ ويبقى التحقق أن المبلغ موجب وأن العملية تنجح.
    const horse = await horseRow(mgr, rid(mgr.tag,s.idx,"horse",0)), basis = await financeBasis(mgr, horse.id);
    const paidAt = riyadhDay(), periods = [String(horse.dueDate).slice(0, 7)];
    const amount = planPayment(basis, horse, { paidAt, paymentType: "arrears", periods, amount: 0 }, paidAt).selectedBalance;
    if (!(amount > 0)) throw new TrialError("لا مبلغ مستحق للدورة الكاملة: " + horse.dueDate);
    await mgr.op("income.pay", rid(mgr.tag, s.idx, "collect-full"), { paidAt, method: "cash", paymentType: "arrears", periods, amount, expectedRevision: accountRevision(basis, horse) }, f("income"), horse.id);
  });
  await soft(K("pay-partial"), async () => {
    const horse = await horseRow(mgr, `${SAMPLE}horse-najmah`), basis = await financeBasis(mgr, horse.id);
    await mgr.op("income.pay", rid(mgr.tag, s.idx, "pay-partial"), {
      paidAt: riyadhDay(), method: "cash", paymentType: "partial", periods: [], amount: 500, expectedRevision: accountRevision(basis, horse),
    }, f("income"), horse.id);
  });
  await soft(K("pay-stale"), async () => {
    await mgr.op("income.pay", rid(mgr.tag, s.idx, "pay-stale"), { paidAt: riyadhDay(), method: "cash", paymentType: "partial", periods: [], amount: 100, expectedRevision: "نسخة-قديمة" },
      f("income", /تغير كشف الحساب/), `${SAMPLE}horse-wadha`);
  });

  // الخدمات: خدمة حجز «زيارة الإسطبل» (كل اليوم بنصف ساعة، سعة ٢) وخدمة خيل بالمرة وتسجيلها.
  const visitSvc = rid(mgr.tag, s.idx, "svc-visit"), groomSvc = rid(mgr.tag, s.idx, "svc-groom");
  await step(K("svc-visit"), () => mgr.op("service.save", visitSvc, {
    kind: "booking", name: "زيارة الإسطبل", description: "جولة قصيرة في الإسطبل والتعرف على الخيل", duration: 30, breakMinutes: 0,
    days: [0, 1, 2, 3, 4, 5, 6], from: "00:00", to: "23:30", capacity: 2, visitorPrice: 80, ownerFree: true, ownerPrice: 0,
    policy: { freeHours: 2, noShow: "percent", percent: 50 },
  }, f("services")));
  await soft(K("svc-groom"), () => mgr.op("service.save", groomSvc, { kind: "horse", name: "تنظيف وتجهيز", billing: "per_use", unit: "session", price: 40 }, f("services")));
  await soft(K("svc-record"), () => mgr.op("service.record", rid(mgr.tag, s.idx, "use-groom"), { serviceId: groomSvc, horseId: `${SAMPLE}horse-wadha`, date: riyadhDay(), quantity: 2, expectedUnitPrice: 40 }, f("services")));
  await soft(K("svc-dup"), () => mgr.op("service.save", rid(mgr.tag, s.idx, "svc-dup"), { kind: "horse", name: "تنظيف وتجهيز", billing: "per_use", unit: "session", price: 10 }, f("services", /توجد خدمة بنفس الاسم/)));
  await soft(K("settings"), () => mgr.op("settings.save", rid(mgr.tag, s.idx, "settings"), {
    stableName: plan.name, phone: plan.phone, address: `${plan.city}، ${plan.district}`, city: plan.city, district: plan.district, whatsapp: plan.phone,
  }, O));
  if (idx % 4 === 0) await soft(K("snapshot"), () => mgr.op("finance.snapshot", rid(mgr.tag, s.idx, "snapshot"), { month: lastMonth() }, f("income")));

  // الشروط والأحكام: الإيواء والزيارة.
  const T = f("terms");
  await soft(K("terms-short"), () => mgr.call("stableTerms", { action: "save", kind: "visit", text: "قصير" }, f("terms", /قصيرة/)));
  const boarding = await step(K("terms-boarding"), () => mgr.call("stableTerms", { action: "save", kind: "boarding", text: BOARDING_TERMS(plan.name) }, T));
  const visit = await step(K("terms-visit"), () => mgr.call("stableTerms", { action: "save", kind: "visit", text: VISIT_TERMS(plan.name) }, T));
  s.terms = { boarding: boarding.version, visit: visit.version }; touch();
  await soft(K("terms-same"), async () => {
    const again = await mgr.call("stableTerms", { action: "save", kind: "visit", text: VISIT_TERMS(plan.name) }, T);
    h.check("terms", "حفظ النص نفسه لا ينشئ نسخة جديدة", again.changed === false && again.version === visit.version, JSON.stringify(again), s.id);
  });

  // الصفحة العامة: غلاف، حفظ، ثم نشر مباشر (D-128). إسطبلات الرفض أخفاها مدير المنصة قبلها، فنسختها تذهب للمراجعة.
  const P = f("page");
  if (idx % 2 === 0) await soft(K("cover"), () => mgr.call("stableImage", { kind: "cover", image: logoPng(idx + 500, 96) }, P));
  await step(K("page-save"), () => mgr.call("stablePage", { action: "save", description: plan.description, publishWhatsapp: idx % 2 === 0, website: idx % 5 === 0 ? `https://example.com/trial-${idx + 1}` : "", mapUrl: plan.mapUrl }, P));
  if (idx === DRAFT_ONLY) return; // إسطبل يبقى مسودة: لا يظهر في الدليل ولا يُنضم إليه.
  if (REJECT.has(idx)) await step(K("pre-hide"), async () => (await signIn("platform", 1)).call("platformAdmin", { action: "hide", stableId: s.id, reason: "أضف تفاصيل الخدمات" }, f("platform")));
  const submitted = await step(K("page-submit"), () => mgr.call("stablePage", { action: "submit" }, P));
  if (!s.pageVersion) { s.pageVersion = submitted.version; touch(); }
}

async function horseRow(c: Client, id: string): Promise<Row> {
  const doc = await c.get(c.path(`horses/${id}`), { feature: "income" });
  if (!doc) throw new TrialError("تعذر قراءة الخيل");
  const { id: _id, ...data } = doc;
  return normalizeRecord("horses", id, data);
}
/** ما يلزم لحساب المبلغ المتوقع ونسخة كشف الحساب: المصروفات، وتحصيلات الخيل المطلوب. */
async function financeBasis(c: Client, horseId = ""): Promise<DomainState> {
  const expenses = (await c.query(c.path("").replace(/\/$/, ""), "expenses", { limit: 300 }, { feature: "income" })) || [];
  const income = horseId ? (await c.query(c.path("").replace(/\/$/, ""), "incomes", { where: [["horseId", "==", horseId]], limit: 300 }, { feature: "income" })) || [] : [];
  return {
    expenses: expenses.map(({ id, ...d }) => normalizeRecord("expenses", id, d)),
    income: income.map(({ id, ...d }) => normalizeRecord("income", id, d)),
  } as unknown as DomainState;
}
async function fourthStable(managerN: number) {
  const boss = await signIn("manager", managerN);
  await soft(`m${managerN}:fourth`, () => boss.call("createStable", { requestId: rid(boss.tag, "stable", 3), name: "إسطبل رابع — تجربة", city: "الرياض" }, f("stables", /ثلاثة إسطبلات/)));
}

// =====================================================================================================
// ب) مشرف المنصة: المراجعة والاعتماد والرفض والإخفاء والتعليق
// =====================================================================================================
async function approve(platform: Client, idx: number, key: string) {
  const s = st(idx), mgr = await manager(idx);
  await step(`s${idx}:${key}`, async () => {
    const page = (await mgr.call("stablePage", { action: "get" }, f("page"))).page;
    const version = page.request?.status === "pending" ? page.request.version : 0;
    // D-128: صفحة نُشرت مباشرة لا تنتظر قرارًا.
    if (!version && page.live) return { version: page.live.version };
    if (!version) throw new TrialError("لا نسخة بانتظار المراجعة");
    const review = await platform.call("platformAdmin", { action: "review", stableId: s.id }, f("platform"));
    h.check("platform", "نسخة المراجعة تطابق ما أرسله المدير", review.version === version && review.content.name === s.name && review.content.description === s.description && /^data:image\/png;base64,/.test(review.logo),
      JSON.stringify({ version, got: review.version, name: review.content.name }), s.id);
    await platform.call("platformAdmin", { action: "decide", stableId: s.id, version, approve: true }, f("platform"));
    return { version };
  });
  const version = state.done[`s${idx}:${key}`].version;
  s.pageVersion = version; s.published = true; touch();
}
async function resubmit(idx: number, key: string, note: string) {
  const s = st(idx), mgr = await manager(idx);
  await step(`s${idx}:${key}`, async () => {
    const description = `${stablePlan(idx).description} ${note}`;
    await mgr.call("stablePage", { action: "save", description, publishWhatsapp: idx % 2 === 0, website: "", mapUrl: stablePlan(idx).mapUrl }, f("page"));
    const submitted = await mgr.call("stablePage", { action: "submit" }, f("page"));
    return { description, version: submitted.version };
  });
  s.description = state.done[`s${idx}:${key}`].description; touch();
}
async function platformPhase() {
  const platform = await signIn("platform", 1);
  const P = f("platform");
  await platform.call("platformAdmin", { action: "whoami" }, P);
  const overview = await platform.call("platformAdmin", { action: "overview" }, P);
  h.check("platform", "عدادات الوارد أرقام", [overview.stables, overview.pages, overview.reports].every((n: unknown) => Number.isInteger(n)), JSON.stringify(overview));
  const inbox = await platform.call("platformAdmin", { action: "inbox" }, P);
  h.check("platform", "الوارد يعيد أحداثاً بأنواع معروفة", Array.isArray(inbox.items) && inbox.items.every((x: any) => ["stable", "page", "report"].includes(x.type)), "");
  const reviews = await platform.call("platformAdmin", { action: "reviews" }, P);
  const pendingNow = stableIdxs.filter((i) => st(i) && REJECT.has(i) && i !== DRAFT_ONLY && !st(i).published && !(`s${i}:approve` in state.done)).map((i) => st(i).id);
  h.check("platform", "قائمة المراجعة تضم إسطبلات التجربة المعلّقة (أول ٣٠)", pendingNow.length === 0 || reviews.items.length >= Math.min(30, pendingNow.length) && (reviews.items.length === 30 || pendingNow.every((id) => reviews.items.some((x: any) => x.stableId === id))),
    `المعلّق ${pendingNow.length}، في القائمة ${reviews.items.length}`);
  // غير المشرف لا يدخل لوحة المنصة.
  const outsider = await signIn("manager", 1);
  await soft("platform:not-admin", () => outsider.call("platformAdmin", { action: "stables" }, f("platform", /لإدارة المنصة فقط/)));
  await soft("platform:unknown", () => platform.call("platformAdmin", { action: "deleteEverything" }, f("platform", /إجراء غير معروف/)));

  await pool(stableIdxs.filter((i) => st(i) && i !== DRAFT_ONLY && `s${i}:page-submit` in state.done), 3, (i) => `مراجعة إسطبل ${i + 1}`, async (idx) => {
    const s = st(idx), mgr = await manager(idx), K = (k: string) => `s${idx}:${k}`;
    if (REJECT.has(idx)) {
      // رفض بسبب ← المدير يرى السبب ويعدّل ويرسل من جديد ← اعتماد. ونسخة قديمة لا تُعتمد.
      const first = await step(K("reject"), async () => {
        const version = (await mgr.call("stablePage", { action: "get" }, f("page"))).page.request.version;
        await platform.call("platformAdmin", { action: "decide", stableId: s.id, version, approve: false }, f("platform", /سبب الرفض/));
        await platform.call("platformAdmin", { action: "decide", stableId: s.id, version, approve: false, reason: "الوصف يحتاج تفاصيل أوضح عن الخدمات" }, P);
        return { version };
      });
      await soft(K("rejected-seen"), async () => {
        const page = (await mgr.call("stablePage", { action: "get" }, f("page"))).page;
        h.check("platform", "المدير يرى الرفض وسببه", page.request?.status === "rejected" && /تفاصيل أوضح/.test(page.request.reason || "") && !page.live, JSON.stringify(page.request), s.id);
        await h.anonymous().get(`publicStables/${s.id}`, { feature: "directory", expect: "missing" });
      });
      await resubmit(idx, "resubmit", "نقدّم الإيواء الشهري ودروس الركوب وجولات الزوار.");
      await soft(K("stale-decide"), () => platform.call("platformAdmin", { action: "decide", stableId: s.id, version: first.version, approve: true }, f("platform", /تغيّر هذا الطلب/)));
    }
    await approve(platform, idx, "approve");
    if (idx === HIDE) {
      await step(K("hide"), () => platform.call("platformAdmin", { action: "hide", stableId: s.id, reason: "صورة الغلاف لا تخص الإسطبل" }, P));
      s.published = false; touch();
      await soft(K("hidden-checks"), async () => {
        await h.anonymous().get(`publicStables/${s.id}`, { feature: "directory", expect: "missing" });
        const page = (await mgr.call("stablePage", { action: "get" }, f("page"))).page;
        h.check("platform", "المدير يرى الإخفاء وسببه", page.hidden?.by === "platform" && /الغلاف/.test(page.hidden.reason) && !page.live, JSON.stringify(page.hidden), s.id);
        const visitor = await signIn("visitor", 1);
        await visitor.call("joinAsVisitor", { stableId: s.id }, f("platform", /غير متاح للزيارة/));
      });
      await resubmit(idx, "unhide-submit", "تم تحديث الصور.");
      await approve(platform, idx, "approve-2");
    }
    if (idx === SUSPEND) {
      // دعوة مفتوحة قبل التعليق: لا تُقبل أثناءه، وتُقبل بعد الإرجاع.
      const guestN = s.ownerNs.includes(40) ? 39 : 40;
      const invite = await step(K("suspend-invite"), () => mgr.call("stableInvites", { action: "create", role: "viewer", label: "مشاهد التجربة" }, f("invites")));
      await step(K("suspend"), () => platform.call("platformAdmin", { action: "suspend", stableId: s.id, reason: "بلاغات متكررة قيد التحقق" }, P));
      s.published = false; touch();
      const viewer = await signIn("owner", guestN);
      await soft(K("suspended-checks"), async () => {
        const B = (pattern: RegExp) => f("suspended", pattern);
        await h.anonymous().get(`publicStables/${s.id}`, { feature: "suspended", expect: "missing" });
        await mgr.call("stablePage", { action: "submit" }, B(/موقوف مؤقتًا/));
        await mgr.call("stableInvites", { action: "create", role: "employee", label: "موظف" }, B(/موقوف مؤقتًا/));
        await (await signIn("visitor", 1)).call("joinAsVisitor", { stableId: s.id }, B(/غير متاح للزيارة/));
        const preview = await h.anonymous().call("invitePreview", { token: invite.token }, f("suspended"));
        h.check("suspended", "معاينة دعوة إسطبل موقوف غير صالحة", preview.valid === false, JSON.stringify(preview), s.id);
        await viewer.call("inviteAccept", { token: invite.token }, B(/موقوف مؤقتًا/));
        const info = await mgr.call("stablePage", { action: "get" }, f("suspended"));
        h.check("suspended", "المدير يرى التعليق وسببه", info.stable.suspended === true && /بلاغات/.test(info.stable.suspensionReason), JSON.stringify(info.stable), s.id);
        // العمل الداخلي مستمر أثناء التعليق.
        await mgr.op("owner.save", rid(mgr.tag, idx, "owner-during-suspension"), { displayName: "مالك أثناء التعليق", phoneNumber: "0561099999" }, f("suspended"));
        await platform.call("platformAdmin", { action: "decide", stableId: s.id, version: s.pageVersion, approve: true }, B(/تغيّر هذا الطلب|موقوف/));
      });
      await step(K("restore"), () => platform.call("platformAdmin", { action: "restore", stableId: s.id }, P));
      await soft(K("restored-invite"), async () => {
        const joined = await viewer.call("inviteAccept", { token: invite.token }, f("invites"));
        h.check("invites", "الدعوة تُقبل بعد إرجاع الإسطبل", joined.joined === true && joined.role === "viewer", JSON.stringify(joined), s.id);
        add(s.members, viewer.uid);
      });
      await resubmit(idx, "restore-submit", "عاد الإسطبل للعمل.");
      await approve(platform, idx, "approve-2");
    }
    if (idx === 0) {
      await soft(K("badges"), () => platform.call("platformAdmin", { action: "badges", stableId: s.id, badges: ["شريك التجربة"] }, P));
      await soft(K("mark-read"), () => platform.call("platformAdmin", { action: "markRead", eventId: `stable_${s.id}` }, P));
    }
  });
}

// =====================================================================================================
// ج) الأعضاء بروابط الدعوة: الموظف والملاك، وطلبات الإيواء
// =====================================================================================================
async function membersOf(idx: number) {
  const s = st(idx), mgr = await manager(idx), K = (k: string) => `s${idx}:${k}`;
  const I = f("invites");
  if (s.staffN) {
    const staff = await as("staff", s.staffN, s.id);
    const invite = await step(K("staff-invite"), () => mgr.call("stableInvites", { action: "create", role: "employee", label: staff.name }, I));
    await soft(K("staff-preview"), async () => {
      const preview = await h.anonymous().call("invitePreview", { token: invite.token }, I);
      h.check("invites", "معاينة دعوة الموظف بلا دخول", preview.valid === true && preview.role === "employee" && preview.stableName === s.name && !preview.terms, JSON.stringify(preview), s.id);
    });
    await step(K("staff-accept"), () => staff.call("inviteAccept", { token: invite.token }, I));
    add(s.members, staff.uid);
    await soft(K("staff-accept-again"), async () => {
      const again = await staff.call("inviteAccept", { token: invite.token }, I);
      h.check("invites", "إعادة قبول الدعوة بالحساب نفسه بلا تكرار", again.joined === false, JSON.stringify(again), s.id);
    });
    await soft(K("staff-token-reuse"), () => mgr.call("inviteAccept", { token: invite.token }, f("invites", /لم يعد صالحًا|مدير هذا الإسطبل/)));
    const F = f("staff");
    await soft(K("staff-profile"), () => staff.call("ensureProfile", {}, F));
    await soft(K("staff-owner"), () => staff.op("owner.save", rid(staff.tag, idx, "owner"), { displayName: `مالك أضافه الموظف ${idx + 1}`, phoneNumber: "0562000000" }, F));
    await soft(K("staff-guest"), async () => {
      const svc = await serviceRow(idx, RIDING);
      const id = rid(staff.tag, idx, "guest-booking");
      await book(staff, svc, "visitor", day(1), "16:00", id, { who: "visitor", visitorName: `ضيف الهاتف ${idx + 1}`, visitorPhone: `05630${String(10000 + idx).slice(-5)}` }, F);
      add(s.bookings, id);
    });
    await soft(K("staff-read"), async () => { await staff.count(`stables/${s.id}`, "horses", {}, F); });
    // ما لا يملكه الموظف.
    // D-128: بيانات الإسطبل والخدمات صارت للموظف؛ المحاسبة وتجهيز الإسطبل لا.
    await soft(K("staff-no-settings"), () => staff.op("settings.save", rid(staff.tag, idx, "no-settings"), { stableName: "اسم من الموظف", accountingStartDate: "2020-01-01" }, f("staff", /لمالك الإسطبل أو نائبه/)));
    await soft(K("staff-no-setup"), () => staff.op("stable.setup", rid(staff.tag, idx, "no-setup"), { boardingDueTiming: "end", boardingBasis: "full_month" }, f("staff", /لمالك الإسطبل فقط/)));
    await soft(K("staff-no-terms"), () => staff.call("stableTerms", { action: "save", kind: "visit", text: VISIT_TERMS("x") }, f("staff", /لمالك الإسطبل فقط/)));
    await soft(K("staff-no-invites"), () => staff.call("stableInvites", { action: "create", role: "employee" }, f("staff", /يدعو الموظف مالك خيل أو وكيله فقط/)));
    await soft(K("staff-no-page"), () => staff.call("stablePage", { action: "get" }, f("staff", /لمالك الإسطبل فقط/)));
    await soft(K("staff-no-sample"), () => staff.call("sampleData", { action: "status" }, f("staff", /لمالك الإسطبل ونائبه فقط/)));
    await soft(K("staff-no-members"), () => staff.call("manageMember", { action: "disable", id: mgr.uid }, f("staff", /لمالك الإسطبل فقط/)));
    await soft(K("staff-no-message"), () => staff.call("sendManagementMessage", { body: "رسالة من الموظف", requestId: rid(staff.tag, idx, "msg"), recipientIds: [mgr.uid] }, f("staff", /لمالك الإسطبل ونائبه فقط/)));
    if (idx % 4 === 1) {
      // تعطيل العضوية ثم إرجاعها.
      await soft(K("staff-disable"), async () => {
        await mgr.call("manageMember", { action: "disable", id: staff.uid }, f("members"));
        await staff.call("ensureProfile", {}, f("members", /معطل أو محذوف/));
        await staff.get(`stables/${s.id}`, { feature: "members", expect: "denied" });
        await mgr.call("manageMember", { action: "enable", id: staff.uid }, f("members"));
        await staff.call("ensureProfile", {}, f("members"));
      });
    }
    // الإضافة بالبريد مقفولة في المشروع الحقيقي (في المحاكي تبقى لبيانات العرض، فلا تُجرَّب هناك).
    if (target.name === "live")
      await soft(K("no-email-add"), () => mgr.call("manageMember", { action: "create", data: { email: "someone@istabli-test.invalid", displayName: "عضو", phoneNumber: "0500000000", role: "employee" } }, f("members", /برابط دعوة/)));
  }

  const linked = [`${SAMPLE}owner-fahad`, "", `${SAMPLE}owner-khalid`];
  for (let k = 0; k < s.ownerNs.length; k++) {
    const owner = await as("owner", s.ownerNs[k], s.id), ownerRecord = linked[k] || owner.uid;
    const invite = await step(K(`owner${k}-invite`), () => mgr.call("stableInvites", { action: "create", role: "owner", ...(linked[k] ? { ownerRecordId: linked[k] } : { label: owner.name }) }, I));
    await soft(K(`owner${k}-preview`), async () => {
      const preview = await h.anonymous().call("invitePreview", { token: invite.token }, I);
      h.check("invites", "معاينة دعوة المالك تعرض شروط الإيواء الحالية", preview.valid === true && preview.role === "owner" && preview.terms?.version === s.terms.boarding, JSON.stringify({ ...preview, terms: preview.terms?.version }), s.id);
    });
    await soft(K(`owner${k}-no-terms`), () => owner.call("inviteAccept", { token: invite.token }, f("invites", /اقرأ شروط الإسطبل/)));
    if (k === 0) await soft(K(`owner${k}-stale-terms`), () => owner.call("inviteAccept", { token: invite.token, termsVersion: s.terms.boarding + 5 }, f("invites", /حدّث الإسطبل شروطه/)));
    await step(K(`owner${k}-accept`), () => owner.call("inviteAccept", { token: invite.token, termsVersion: s.terms.boarding }, I));
    add(s.members, owner.uid);
    add(s.consents, `boarding_${String(invite.id).slice(0, 40)}`);

    const W = f("owners");
    await soft(K(`owner${k}-profile`), () => owner.call("ensureProfile", {}, W));
    await soft(K(`owner${k}-reads`), async () => {
      const base = `stables/${s.id}`;
      const mine = await owner.query(base, "horses", { where: [["ownerId", "==", ownerRecord]] }, W);
      const expected = linked[k] ? 2 : 0;
      h.check("owners", "المالك يقرأ خيله فقط بعددها الصحيح", mine?.length === expected && mine.every((x) => x.ownerId === ownerRecord), `قرأ ${mine?.length} والمتوقع ${expected}`, s.id);
      await owner.query(base, "horses", {}, { feature: "owners", expect: "denied" });
      await owner.get(`${base}/horses/${SAMPLE}horse-${k === 0 ? "wadha" : "rayah"}`, { feature: "owners", expect: "denied" });
      if (linked[k]) await owner.get(`${base}/horses/${mine?.[0]?.id}`, W);
      await owner.query(base, "owners", {}, { feature: "owners", expect: "denied" });
      await owner.query(base, "users", {}, { feature: "owners", expect: "denied" });
      await owner.query(base, "incomes", {}, { feature: "owners", expect: "denied" });
      await owner.query(base, "incomes", { where: [["ownerId", "==", ownerRecord]] }, W);
      await owner.query(base, "bookings", {}, { feature: "owners", expect: "denied" });
      await owner.get(`${base}/settings/main`, W);
      await owner.get(`users/${mgr.uid}/memberships/${s.id}`, { feature: "owners", expect: "denied" });
      // إسطبل آخر ليس المالك عضواً فيه: لا يقرأ منه شيئاً، ولا ينفّذ فيه أمراً.
      const elsewhere = stableIdxs.map(st).find((x) => x && x.id !== s.id && !x.members.includes(owner.uid) && !x.ownerNs.includes(s.ownerNs[k]));
      if (elsewhere) {
        await owner.get(`stables/${elsewhere.id}`, { feature: "isolation", expect: "denied" });
        await owner.query(`stables/${elsewhere.id}`, "horses", { where: [["ownerId", "==", ownerRecord]] }, { feature: "isolation", expect: "denied" });
        await owner.call("operate", { stableId: elsewhere.id, action: "request.create", requestId: rid(owner.tag, idx, "iso-request"), data: { horseName: "x", age: "1", requestType: "boarding" } }, f("isolation", NOT_MEMBER));
      }
      const index = await owner.get(`users/${owner.uid}/memberships/${s.id}`, W);
      h.check("owners", "فهرس عضوية المالك صحيح", index?.role === "owner" && index.stableName === s.name, JSON.stringify(index), s.id);
    });
    // ما لا يملكه المالك.
    await soft(K(`owner${k}-no-admin`), async () => {
      await owner.op("owner.save", rid(owner.tag, idx, "no-owner"), { displayName: "تزوير", phoneNumber: "0500000001" }, f("owners", STAFF_ONLY));
      // إسطبلي (الجولة ٣١): «income.collect» متوقف، فيُختبر منع مالك الخيل من التسجيل بأمر الدفعة الحالي «income.pay» بالرسالة نفسها.
      await owner.op("income.pay", rid(owner.tag, idx, "no-collect"), { paidAt: day(0), method: "cash", paymentType: "partial", periods: [], amount: 1, expectedRevision: "-" }, f("owners", STAFF_ONLY), `${SAMPLE}horse-rayah`);
      await owner.call("stableTerms", { action: "acceptances" }, f("owners", /لمالك الإسطبل فقط/));
    });

    // طلب إيواء جديد: يشترط الموافقة على شروط الإيواء الحالية.
    const R = f("requests"), requestId = rid(owner.tag, idx, "request");
    const data = { horseName: `مهرة ${owner.name}`, age: `${3 + k} سنوات`, requestType: k === 1 ? "boarding_breeding" : "boarding", notes: "طلب من تجربة الحجم" };
    await soft(K(`owner${k}-request-no-terms`), () => owner.op("request.create", requestId, data, f("requests", /اقرأ شروط الإسطبل/)));
    if (k !== 1) await soft(K(`owner${k}-request-stale`), () => owner.op("request.create", requestId, { ...data, termsVersion: s.terms.boarding + 3 }, f("requests", /حدّث الإسطبل شروطه/)));
    await step(K(`owner${k}-request`), () => owner.op("request.create", requestId, { ...data, termsVersion: s.terms.boarding }, R));
    add(s.consents, `boarding_${requestId}`);
    await soft(K(`owner${k}-request-read`), async () => {
      const mine = await owner.query(`stables/${s.id}`, "registrationRequests", { where: [["ownerId", "==", ownerRecord]] }, R);
      h.check("requests", "المالك يرى طلبه", !!mine?.some((x) => x.id === requestId && x.status === "pending"), `عدد ${mine?.length}`, s.id);
      await owner.op("request.accept", rid(owner.tag, idx, "accept-early"), {}, f("requests", /ليس بانتظار موافقتك/), requestId);
    });
    if (k === 2) {
      await soft(K(`owner${k}-reject`), () => mgr.op("request.review", rid(mgr.tag, idx, "review", k), { status: "rejected", supervisorNotes: "لا توجد أماكن شاغرة هذا الشهر" }, R, requestId));
      await soft(K(`owner${k}-accept-rejected`), () => owner.op("request.accept", rid(owner.tag, idx, "accept-rejected"), {}, f("requests", /ليس بانتظار موافقتك/), requestId));
      continue;
    }
    await soft(K(`owner${k}-review-nofee`), () => mgr.op("request.review", rid(mgr.tag, idx, "review-nofee", k), { status: "awaiting_owner_approval", boardingFee: "" }, f("requests", /رسوم الإيواء/), requestId));
    await step(K(`owner${k}-review`), () => mgr.op("request.review", rid(mgr.tag, idx, "review", k), { status: "awaiting_owner_approval", boardingFee: 1500 + k * 100, supervisorNotes: "مرحبًا بكم" }, R, requestId));
    const accepted = await soft(K(`owner${k}-request-accept`), () => owner.op("request.accept", rid(owner.tag, idx, "accept"), { expectedOffer: 1, expectedDay: day(0) }, R, requestId).then(() => true));
    if (accepted) {
      add(s.horses, `request_${requestId}`);
      await soft(K(`owner${k}-new-horse`), async () => {
        const horse = await owner.get(`stables/${s.id}/horses/request_${requestId}`, R);
        h.check("requests", "خيل الطلب المقبول باسم المالك وبرسومه", horse?.ownerId === ownerRecord && horse.boardingFee === 1500 + k * 100, JSON.stringify({ owner: horse?.ownerId, fee: horse?.boardingFee }), s.id);
      });
    }
    if (k === 0) {
      // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل لا ينشئ حجزًا (ينسّق مواعيده عبر واتساب)، فيرفض الخادم
      // طلبه؛ والمدير يحجز لخيل المالك (سعر المالك) فيُحفظ الحجز مؤكدًا. كان: المالك يحجز لخيله والمدير يؤكد.
      await soft(K("owner-booking"), async () => {
        const svc = await serviceRow(idx, RIDING), id = rid(mgr.tag, idx, "booking-for-owner");
        await book(owner, svc, "owner", day(5), "18:30", rid(owner.tag, idx, "booking"), { horseId: `${SAMPLE}horse-rayah` }, f("bookings", /واتساب/));
        await book(mgr, svc, "owner", day(5), "18:30", id, { who: "owner", horseId: `${SAMPLE}horse-rayah` }, f("bookings"));
        add(s.bookings, id);
      });
    }
  }
  // رسالة الإدارة للأعضاء.
  if (s.members.length > 1)
    await soft(K("message"), async () => {
      const sent = await mgr.call("sendManagementMessage", { body: `تنبيه من إدارة ${s.name}: تطعيمات الخيل يوم الخميس.`, requestId: rid(mgr.tag, idx, "message"), recipientIds: s.members.filter((uid) => uid !== mgr.uid) }, f("members"));
      h.check("members", "رسالة الإدارة وصلت لكل المستلمين", sent.ok === true && Number(sent.recipients) === s.members.length - 1, JSON.stringify(sent), s.id);
    });
  await soft(K("invites-list"), async () => {
    const list = await mgr.call("stableInvites", { action: "list" }, I);
    const used = (s.staffN ? 1 : 0) + s.ownerNs.length + (idx === SUSPEND ? 1 : 0);
    h.check("invites", "قائمة الدعوات: المستخدمة بعددها ولا مفتوحة", list.used.length === used && list.open.length === 0, `مستخدمة ${list.used.length}/${used}، مفتوحة ${list.open.length}`, s.id);
  });
}

// ---------- الحجز ----------
const serviceCache = new Map<string, Row>();
async function serviceRow(idx: number, id: string): Promise<Row> {
  const key = `${idx}/${id}`;
  if (!serviceCache.has(key)) {
    const mgr = await manager(idx);
    const doc = await mgr.get(`stables/${st(idx).id}/services/${id}`, { feature: "services" });
    if (!doc) throw new TrialError("تعذر قراءة الخدمة");
    serviceCache.set(key, doc as Row);
  }
  return serviceCache.get(key)!;
}
function book(c: Client, svc: Row, who: "visitor" | "owner", date: string, time: string, id: string, extra: Record<string, unknown>, o: CallOptions) {
  const price = bookingPrice(svc, who);
  return c.op("booking.create", id, { serviceId: svc.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, who).text, ...extra }, o);
}

// =====================================================================================================
// د) الزوار
// =====================================================================================================
const published = () => stableIdxs.filter((i) => st(i)?.published);
function assignVisitor(v: number) {
  if (state.visitors[v]) return state.visitors[v];
  const open = published();
  const count = Math.min(open.length, 1 + (v % 3));
  const chosen: number[] = [];
  for (let k = 0; chosen.length < count; k++) {
    const idx = open[(v * 7 + k * 13) % open.length];
    if (!chosen.includes(idx)) chosen.push(idx);
  }
  const first = st(chosen[0]);
  state.visitors[v] = { stables: chosen, rank: first.rank++ };
  touch();
  return state.visitors[v];
}
const visitSvcId = (idx: number) => rid(`manager${String(st(idx).managerN).padStart(3, "0")}`, idx, "svc-visit");

/** أقرب موعد في «زيارة الإسطبل» بعد notBefore لم تكتمل سعته (٢) بحجوزات هذا السكربت القريبة. */
function freeSlot(s: StableState, notBefore: number) {
  const use = (s.slotUse ||= {});
  let chosen = gridSlot(notBefore);
  for (let skip = 1; (use[`${chosen.date} ${chosen.time}`] || 0) >= 2; skip++) chosen = gridSlot(notBefore, skip);
  use[`${chosen.date} ${chosen.time}`] = (use[`${chosen.date} ${chosen.time}`] || 0) + 1;
  touch();
  return chosen;
}
async function visitorFlow(v: number) {
  const plan = assignVisitor(v), me = await signIn("visitor", v + 1), K = (k: string) => `v${v}:${k}`;
  const V = f("visitors"), B = f("bookings");
  for (const idx of plan.stables) {
    const s = st(idx);
    const joined = await step(K(`join-${idx}`), () => me.call("joinAsVisitor", { stableId: s.id }, V));
    add(s.members, me.uid);
    if (!s.visitors.includes(v)) { s.visitors.push(v); touch(); }
    if (v % 9 === 0 && idx === plan.stables[0])
      await soft(K("join-again"), async () => {
        const again = await me.call("joinAsVisitor", { stableId: s.id }, V);
        h.check("visitors", "الانضمام مرة ثانية لا يكرر العضوية", joined.role === "visitor" && again.joined === false && again.role === "visitor", JSON.stringify(again), s.id);
      });
  }
  if (v % 15 === 2) await soft(K("join-fake"), () => me.call("joinAsVisitor", { stableId: "st000000000000000000000000" }, f("visitors", /غير متاح للزيارة/)));
  if (v % 15 === 3 && st(DRAFT_ONLY)) await soft(K("join-draft"), () => me.call("joinAsVisitor", { stableId: st(DRAFT_ONLY).id }, f("visitors", /غير متاح للزيارة/)));

  const idx = plan.stables[0], s = st(idx), mgr = await manager(idx), base = `stables/${s.id}`;
  const c = me.at(s.id);
  // ما يقرؤه الزائر: الشروط العامة، الخدمات المعروضة له، حجوزاته هو.
  const services = await step(K("services"), async () => {
    await c.call("ensureProfile", {}, V);
    const terms = await c.get(`stableTerms/${s.id}`, V);
    h.check("visitors", "الزائر يقرأ شروط الزيارة الحالية", terms?.visit?.version === s.terms.visit && String(terms.visit.text).length > 20, JSON.stringify(terms?.visit?.version), s.id);
    const rows = (await c.query(base, "visitorServices", {}, V)) || [];
    h.check("visitors", "الزائر يرى خدمات الحجز فقط", rows.some((x) => x.id === RIDING) && rows.some((x) => x.id === visitSvcId(idx)) && rows.every((x) => x.kind === "booking" && !("ownerPrice" in x) && !("priceHistory" in x)), rows.map((x) => x.name).join("، "), s.id);
    return rows.filter((x) => x.kind === "booking");
  });
  const riding = services.find((x) => x.id === RIDING) as Row, visit = services.find((x) => x.id === visitSvcId(idx)) as Row;
  if (!riding || !visit) throw new TrialError("خدمات الحجز غير ظاهرة للزائر");
  const terms = { termsVersion: s.terms.visit };
  const ridingSlots = generateSlots(riding as any);
  const date = day(2 + (plan.rank % 26)), time = ridingSlots[plan.rank % ridingSlots.length];
  const profile = v % 6;

  // رفض بلا موافقة على الشروط، وبنسخة قديمة، ولموعد فات.
  await soft(K("no-consent"), () => book(c, riding, "visitor", date, time, rid(c.tag, "no-consent"), {}, f("bookings", /اقرأ شروط الإسطبل/)));
  if (v % 5 === 0) await soft(K("stale-consent"), () => book(c, riding, "visitor", date, time, rid(c.tag, "stale-consent"), { termsVersion: s.terms.visit + 4 }, f("bookings", /حدّث الإسطبل شروطه/)));
  if (v % 10 === 1) await soft(K("past-slot"), () => book(c, visit, "visitor", riyadhDay(), "00:00", rid(c.tag, "past-slot"), terms, f("bookings", /انتهى وقت هذا الموعد/)));
  if (v % 10 === 2) await soft(K("no-policy"), () => c.op("booking.create", rid(c.tag, "no-policy"), { serviceId: riding.id, date, time, acceptPolicy: false, expectedPrice: 150, expectedPolicy: "", ...terms }, f("bookings", /سياسة الحجز/)));
  if (v % 10 === 3) await soft(K("wrong-price"), () => c.op("booking.create", rid(c.tag, "wrong-price"), { serviceId: riding.id, date, time, acceptPolicy: true, expectedPrice: 1, expectedPolicy: bookingPolicy(riding, 150, "visitor").text, ...terms }, f("bookings", /تغيّر سعر الخدمة/)));
  if (v % 10 === 4) await soft(K("far-date"), () => book(c, riding, "visitor", day(45), time, rid(c.tag, "far-date"), terms, f("bookings", /خلال 30 يومًا/)));
  // موعد مكتمل: المدير يملأ موعداً بضيفين (السعة ٢) ثم يحاول الزائر الموعد نفسه.
  if (plan.rank === 0 && idx % 3 === 0)
    await soft(K("full-slot"), async () => {
      const full = { date: day(20), time: "10:00" };
      for (const n of [0, 1]) {
        const id = rid(mgr.tag, idx, "full-guest", n);
        await book(mgr, visit, "visitor", full.date, full.time, id, { who: "visitor", visitorName: `ضيف مكتمل ${n + 1}`, visitorPhone: `0564${String(100000 + idx * 2 + n).slice(-6)}` }, B);
        add(s.bookings, id);
      }
      await book(c, visit, "visitor", full.date, full.time, rid(c.tag, "full-slot"), terms, f("bookings", /اكتمل هذا الموعد/));
    });

  const review = (bookingId: string, decision: "confirm" | "reject", n = 0) =>
    mgr.op("booking.review", rid(mgr.tag, idx, "review", bookingId, n), { decision, ...(decision === "reject" ? { reason: "الموعد محجوز لصيانة الساحة" } : {}) }, B, bookingId);
  const mine = async (bookingId: string, status: string, label: string) => {
    const doc = await c.get(`${base}/bookings/${bookingId}`, B);
    h.check("bookings", label, doc?.status === status && doc.visitorId === me.uid, `الحالة ${doc?.status} والمتوقع ${status}`, s.id);
    return doc;
  };
  const created = async (bookingId: string) => { add(s.bookings, bookingId); add(s.consents, `visit_${bookingId}`); };

  if (profile === 0 || profile === 2) {
    // موعد قريب في «زيارة الإسطبل»: يؤكده المدير، ثم يُسجَّل الحضور أو عدمه بعد بداية الموعد (مرحلة الحضور).
    const id = rid(c.tag, "imminent");
    const slot = await step(K("imminent"), async () => {
      // أقرب موعد لم تكتمل سعته (٢) بحجوزات هذا السكربت القريبة.
      const chosen = freeSlot(s, Date.now() + 5 * 60_000);
      s.imminent++;
      await book(c, visit, "visitor", chosen.date, chosen.time, id, terms, B);
      return chosen;
    });
    await created(id);
    await step(K("imminent-confirm"), () => review(id, "confirm"));
    if (v % 12 === 0) await soft(K("attendance-early"), () => mgr.op("booking.attendance", rid(mgr.tag, idx, "early", id), { attended: true }, f("attendance", /لم يبدأ الموعد بعد|لم يحن موعد الحجز/), id));
    const key = K("attendance");
    if (!state.attendance.some((a) => a.key === key)) { state.attendance.push({ key, s: idx, v, bookingId: id, ...slot, plan: profile === 0 ? "attended" : "no_show" }); touch(); }
  } else if (profile === 1) {
    // حجز ← تأكيد ← الزائر يغيّر الموعد (يعود للمراجعة) ← تأكيد.
    const id = rid(c.tag, "move");
    await step(K("book"), () => book(c, riding, "visitor", date, time, id, terms, B));
    await created(id);
    await soft(K("dup-slot"), () => book(c, riding, "visitor", date, time, rid(c.tag, "dup-slot"), terms, f("bookings", /لديك حجز في هذا الموعد/)));
    await step(K("confirm"), () => review(id, "confirm"));
    await soft(K("review-twice"), () => mgr.op("booking.review", rid(mgr.tag, idx, "review-twice", id), { decision: "reject" }, f("bookings", /تمت مراجعة الحجز سابقًا/), id));
    const other = ridingSlots[(plan.rank + 2) % ridingSlots.length];
    await soft(K("move-same"), () => c.op("booking.move", rid(c.tag, "move-same"), { date, time }, f("bookings", /اختر موعدًا مختلفًا/), id));
    await step(K("move"), () => c.op("booking.move", rid(c.tag, "move-1"), { date: day(1, date), time: other }, B, id));
    await soft(K("move-read"), async () => {
      const doc = await mine(id, "pending", "تغيير الموعد يعيد الحجز للمراجعة بموعده الجديد");
      h.check("bookings", "الموعد الجديد محفوظ", doc?.date === day(1, date) && doc.time === other && doc.moves === 1, JSON.stringify({ d: doc?.date, t: doc?.time }), s.id);
    });
    await soft(K("confirm-2"), () => review(id, "confirm", 2));
  } else if (profile === 3) {
    // إلغاء متأخر: موعد خلال أقل من ساعتين، مؤكد، يلغيه الزائر فتُحتسب ٥٠٪، ثم يسددها عند الإدارة.
    const id = rid(c.tag, "late");
    await step(K("late-book"), async () => {
      const chosen = freeSlot(s, Date.now() + 45 * 60_000);
      s.late++;
      await book(c, visit, "visitor", chosen.date, chosen.time, id, terms, B);
      return chosen;
    });
    await created(id);
    await step(K("late-confirm"), () => review(id, "confirm"));
    // الإلغاء متأخر فقط إن بقي على الموعد أقل من مهلة الإلغاء المجاني (ساعتان). في إسطبل كثير الزوار قد يكون أقرب
    // موعد متاح أبعد من ذلك (السعة ٢)، فيصير الإلغاء مجانياً بحق: يُفحص كذلك بدل فحص الرسوم.
    const booked = await c.get(`${base}/bookings/${id}`, B);
    // (حجز أُلغي متأخراً في تشغيل سابق يكمل مساره المحفوظ.)
    const late = booked?.status === "late_cancelled" || (booked?.status === "confirmed" && slotStart(booked.date, booked.time) - Date.now() < 2 * HOUR - 60_000);
    if (!late) {
      if (booked?.status === "confirmed")
        await soft(K("late-not-late"), () => c.op("booking.cancel", rid(c.tag, "late-not-late"), { expectedFee: 0 }, B, id));
      h.check("bookings", "إلغاء قبل مهلة الساعتين مجاني", (await c.get(`${base}/bookings/${id}`, B))?.status === "cancelled", "", s.id);
    } else {
    await soft(K("late-wrong-fee"), () => c.op("booking.cancel", rid(c.tag, "late-wrong-fee"), { expectedFee: 0 }, f("bookings", /تغيّرت رسوم الإلغاء/), id));
    await step(K("late-cancel"), () => c.op("booking.cancel", rid(c.tag, "late-cancel"), { expectedFee: 40 }, B, id));
    await soft(K("late-read"), async () => {
      await mine(id, "late_cancelled", "الإلغاء المتأخر مسجَّل برسومه");
      const acc = await c.get(`${base}/visitorAccounts/${me.uid}`, f("payments"));
      h.check("payments", "رسوم الإلغاء المتأخر على حساب الزائر", acc?.charges?.length === 1 && acc.charges[0].amount === 40 && acc.charges[0].kind === "late_cancel", JSON.stringify(acc?.charges), s.id);
    });
    await soft(K("late-blocked"), () => book(c, riding, "visitor", date, time, rid(c.tag, "blocked"), terms, f("payments", /رسوم عدم حضور أو إلغاء متأخر غير مسددة/)));
    await soft(K("late-overpay"), () => mgr.op("visitor.payment", rid(mgr.tag, idx, "overpay", c.tag), { amount: 400, method: "cash" }, f("payments", /يتجاوز المستحق/), me.uid));
    await soft(K("late-pay"), () => mgr.op("visitor.payment", rid(mgr.tag, idx, "pay", c.tag), { amount: 40, method: "transfer", notes: "تحويل بنكي" }, f("payments"), me.uid));
    await soft(K("late-rebook"), async () => {
      const again = rid(c.tag, "after-pay");
      await book(c, riding, "visitor", date, time, again, terms, B);
      await created(again);
    });
    }
  } else if (profile === 4) {
    // حجز يرفضه المدير.
    const id = rid(c.tag, "rejected");
    await step(K("book"), () => book(c, riding, "visitor", date, time, id, terms, B));
    await created(id);
    await step(K("reject"), () => review(id, "reject"));
    await soft(K("reject-read"), () => mine(id, "rejected", "الزائر يرى رفض حجزه"));
    await soft(K("cancel-rejected"), () => c.op("booking.cancel", rid(c.tag, "cancel-rejected"), { expectedFee: 0 }, f("bookings", /لا يمكن إلغاء هذا الحجز/), id));
  } else {
    // حجز يلغيه الزائر وهو بانتظار التأكيد: بلا رسوم.
    const id = rid(c.tag, "free-cancel");
    await step(K("book"), () => book(c, riding, "visitor", date, time, id, terms, B));
    await created(id);
    await step(K("cancel"), () => c.op("booking.cancel", rid(c.tag, "cancel"), { expectedFee: 0, reason: "تغيّر برنامجي" }, B, id));
    await soft(K("cancel-read"), () => mine(id, "cancelled", "الإلغاء قبل التأكيد مجاني"));
  }

  // حجز زائر آخر لا يُقرأ ولا يُلغى.
  const neighbour = s.visitors.find((x) => x !== v && state.visitors[x]?.stables[0] === idx && state.done[`v${x}:book`] !== undefined);
  if (v % 7 === 1 && neighbour !== undefined)
    await soft(K("neighbour"), async () => {
      const profileOf = neighbour % 6, other = rid(`visitor${String(neighbour + 1).padStart(3, "0")}`, profileOf === 1 ? "move" : profileOf === 4 ? "rejected" : "free-cancel");
      await c.get(`${base}/bookings/${other}`, { feature: "isolation", expect: "denied" });
      await c.op("booking.cancel", rid(c.tag, "cancel-other"), { expectedFee: 0 }, f("isolation", /يمكنك إلغاء حجوزاتك فقط|لا يمكن إلغاء هذا الحجز/), other);
      await c.query(base, "bookings", {}, { feature: "isolation", expect: "denied" });
      const own = await c.query(base, "bookings", { where: [["who", "==", "visitor"], ["visitorId", "==", me.uid]] }, B);
      h.check("isolation", "الزائر يستعرض حجوزاته هو فقط", !!own && own.length >= 1 && own.every((x) => x.visitorId === me.uid), `عدد ${own?.length}`, s.id);
    });

  // «بلّغ عن مشكلة» من بعض الزوار.
  if (v % 20 === 1)
    await soft(K("report"), async () => {
      const sent = await me.call("reportProblem", { stableId: s.id, kind: "problem", destination:"stable", requestId: rid(me.tag, "report"), text: `تجربة الحجم: زر الحجز تأخر عندي في صفحة ${s.name}.`, path: "/stables" }, f("reports"));
      const again = await me.call("reportProblem", { stableId: s.id, kind: "problem", destination:"stable", requestId: rid(me.tag, "report"), text: "نص آخر بنفس المعرّف", path: "/stables" }, f("reports"));
      h.check("reports", "إعادة البلاغ نفسه تعيد رقم المتابعة نفسه", /^[A-Z2-9]{8}$/.test(sent.tracking) && again.tracking === sent.tracking, JSON.stringify([sent, again]));
      const inbox = await mgr.query(base, "appFeedback", { where: [["tracking", "==", sent.tracking]] }, f("reports"));
      h.check("reports", "صندوق الإدارة يحتوي بلاغ العضو مرة واحدة", inbox.length === 1 && inbox[0].destination === "stable" && inbox[0].createdBy === me.uid, "", s.id);
      (state.trackings[stageLabel] ||= []).push(sent.tracking); touch();
    });

  // طلب إيواء من زائر (من صفحة الإسطبل) ← عرض المدير ← موافقة الزائر فيصير مالك خيل في ذلك الإسطبل.
  if (v % 10 === 7) {
    const tIdx = plan.stables[plan.stables.length - 1], t = st(tIdx), tm = await manager(tIdx), R = f("requests");
    const vc = me.at(t.id);
    const requestId = rid(me.tag, tIdx, "request");
    const data = { horseName: `فرس ${me.name}`, age: "5 سنوات", requestType: "boarding", notes: "طلب إيواء من زائر (تجربة الحجم)" };
    await soft(K("request-no-terms"), () => vc.op("request.create", requestId, data, f("requests", /اقرأ شروط الإسطبل/)));
    const made = await soft(K("request"), () => vc.op("request.create", requestId, { ...data, termsVersion: t.terms.boarding }, R).then(() => true));
    if (made) {
      add(t.consents, `boarding_${requestId}`);
      await soft(K("request-review"), () => tm.op("request.review", rid(tm.tag, tIdx, "review-visitor", me.tag), { status: "awaiting_owner_approval", boardingFee: 1650 }, R, requestId));
      const ok = await soft(K("request-accept"), () => vc.op("request.accept", rid(me.tag, tIdx, "accept"), { expectedOffer: 1, expectedDay: day(0) }, R, requestId).then(() => true));
      if (ok) {
        add(t.horses, `request_${requestId}`);
        await soft(K("promoted"), async () => {
          const index = await vc.get(`users/${me.uid}/memberships/${t.id}`, R);
          const horses = await vc.query(`stables/${t.id}`, "horses", { where: [["ownerId", "==", me.uid]] }, R);
          h.check("requests", "الزائر المقبول طلبه صار مالكاً ويقرأ خيله", index?.role === "owner" && horses?.length === 1, JSON.stringify({ role: index?.role, horses: horses?.length }), t.id);
        });
      }
    }
  }
}

/** حدود حجز الزائر: حجزان في اليوم الواحد، خمسة قائمة، وعشرة تُنشأ في اليوم. حساب مخصص (الزائر ٣٠٠). */
async function bookingCaps() {
  const v = 299, open = published();
  if (!open.length) return;
  const idx = open[0], s = st(idx), me = await as("visitor", v + 1, s.id), K = (k: string) => `caps:${k}`, B = f("caps");
  await step(K("join"), () => me.call("joinAsVisitor", { stableId: s.id }, B));
  add(s.members, me.uid);
  const visit = await serviceRow(idx, visitSvcId(idx)), terms = { termsVersion: s.terms.visit };
  const make = async (n: number, offset: number, time: string, expect?: RegExp) => {
    const id = rid(me.tag, "cap", n);
    await book(me, visit, "visitor", day(offset), time, id, terms, expect ? f("caps", expect) : B);
    if (!expect) { add(s.bookings, id); add(s.consents, `visit_${id}`); }
    return id;
  };
  await step(K("sequence"), async () => {
    const ids: string[] = [];
    ids.push(await make(1, 9, "08:00"), await make(2, 9, "09:00"));
    await make(90, 9, "11:00", /لديك حجزان قائمان في هذا اليوم/);
    await make(91, 9, "09:00", /لديك حجز في هذا الموعد|لديك حجزان قائمان/);
    ids.push(await make(3, 10, "08:00"), await make(4, 10, "09:00"), await make(5, 11, "08:00"));
    await make(92, 12, "08:00", /5 حجوزات قائمة/);
    for (const [n, id] of ids.entries()) await me.op("booking.cancel", rid(me.tag, "cap-cancel", n), { expectedFee: 0 }, B, id);
    const second: string[] = [];
    for (let n = 6; n <= 10; n++) second.push(await make(n, 12 + Math.floor((n - 6) / 2), n % 2 ? "09:00" : "08:00"));
    await me.op("booking.cancel", rid(me.tag, "cap-cancel", 9), { expectedFee: 0 }, B, second[0]);
    await make(93, 16, "08:00", /حد الحجوزات اليومي/);
    return true;
  });
}
/** حد عشرة إسطبلات كزائر للحساب الواحد (الزائر ٢٩٩)، ويحتاج ١١ إسطبلاً منشوراً. */
async function joinCap() {
  const open = published();
  if (open.length < 11) return;
  const me = await signIn("visitor", 299);
  await step("joincap", async () => {
    for (const idx of open.slice(-11, -1)) { await me.call("joinAsVisitor", { stableId: st(idx).id }, f("caps")); add(st(idx).members, me.uid); }
    await me.call("joinAsVisitor", { stableId: st(open[open.length - 1]).id }, f("caps", /عشرة إسطبلات كزائر/));
    const index = await me.query(`users/${me.uid}`, "memberships", {}, f("caps"));
    h.check("caps", "فهرس عضويات الزائر عشرة", index?.length === 10 && index.every((x) => x.role === "visitor"), `عدد ${index?.length}`);
    return true;
  });
}

// =====================================================================================================
// هـ) الحضور وعدمه بعد بداية الموعد، ودفعات الزوار
// =====================================================================================================
async function attendancePhase() {
  // --attendance-wait=<دقائق>: لا ينتظر مواعيد تبدأ بعد هذه المدة (تبقى للتشغيل التالي، وتُذكر في التقرير).
  const limit = Date.now() + Number(args["attendance-wait"] ?? 600) * 60_000;
  const pending = state.attendance.filter((a) => !(a.key in state.done));
  const waiting = pending.filter((a) => slotStart(a.date, a.time) <= limit);
  if (pending.length > waiting.length) h.check("attendance", `مواعيد قريبة لم يُنتظر بدايتها في هذا التشغيل: ${pending.length - waiting.length}`, true);
  if (!waiting.length) return;
  const latest = Math.max(...waiting.map((a) => slotStart(a.date, a.time))) + 20_000;
  if (latest > Date.now()) console.log(`━━ انتظار بداية ${waiting.length} موعداً قريباً (حتى ${riyadhTime(latest)} بتوقيت الرياض، ${Math.ceil((latest - Date.now()) / 60_000)} دقيقة)`);
  await pool(waiting, 6, (a) => `حضور ${a.bookingId}`, async (a) => {
    const wait = slotStart(a.date, a.time) + 15_000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const s = st(a.s), mgr = await manager(a.s), me = await as("visitor", a.v + 1, s.id), base = `stables/${s.id}`, A = f("attendance"), P = f("payments");
    await step(a.key, () => mgr.op("booking.attendance", rid(mgr.tag, a.s, "attendance", a.bookingId), { attended: a.plan === "attended" }, A, a.bookingId));
    const due = a.plan === "attended" ? 80 : 40;
    await soft(a.key + ":account", async () => {
      const doc = await me.get(`${base}/bookings/${a.bookingId}`, A);
      const acc = await me.get(`${base}/visitorAccounts/${me.uid}`, P);
      h.check("attendance", a.plan === "attended" ? "الحضور مسجَّل ورسوم الجلسة على حساب الزائر" : "عدم الحضور مسجَّل برسومه (٥٠٪)", doc?.status === a.plan && acc?.charges?.length === 1 && acc.charges[0].amount === due,
        JSON.stringify({ status: doc?.status, charges: acc?.charges?.map((x: Row) => x.amount) }), s.id);
    });
    await soft(a.key + ":twice", () => mgr.op("booking.attendance", rid(mgr.tag, a.s, "attendance-twice", a.bookingId), { attended: true }, f("attendance", /للحجوزات المؤكدة فقط/), a.bookingId));
    if (a.plan === "no_show") {
      const riding = await serviceRow(a.s, RIDING), plan = state.visitors[a.v], id = rid(me.tag, "after-noshow");
      const slots=generateSlots(riding as any);
      const date = day(2 + (plan.rank % 26)), time = slots[plan.rank % slots.length];
      await soft(a.key + ":blocked", () => book(me, riding, "visitor", date, time, id, { termsVersion: s.terms.visit }, f("payments", /رسوم عدم حضور أو إلغاء متأخر غير مسددة/)));
      await soft(a.key + ":pay", () => mgr.op("visitor.payment", rid(mgr.tag, a.s, "pay", me.tag), { amount: due, method: "cash" }, P, me.uid));
      await soft(a.key + ":rebook", async () => { await book(me, riding, "visitor", date, time, id, { termsVersion: s.terms.visit }, f("bookings")); add(s.bookings, id); add(s.consents, `visit_${id}`); });
    } else {
      await soft(a.key + ":pay-part", () => mgr.op("visitor.payment", rid(mgr.tag, a.s, "pay-part", me.tag), { amount: 30, method: "cash" }, P, me.uid));
      await soft(a.key + ":pay-rest", () => mgr.op("visitor.payment", rid(mgr.tag, a.s, "pay-rest", me.tag), { amount: 50, method: "transfer" }, P, me.uid));
      await soft(a.key + ":balance", async () => {
        const acc = await mgr.get(`${base}/visitorAccounts/${me.uid}`, P);
        const paid = (acc?.payments || []).reduce((n: number, p: Row) => n + Number(p.amount), 0);
        h.check("payments", "دفعتا الزائر تسددان الجلسة كاملة", paid === 80, `المدفوع ${paid}`, s.id);
      });
    }
  });
}

// =====================================================================================================
// و) بلاغات المديرين، وقائمة البلاغات عند مشرف المنصة
// =====================================================================================================
async function reportsPhase() {
  const platform = await signIn("platform", 1), R = f("reports");
  const texts: string[] = [];
  for (const idx of stableIdxs.filter((i) => st(i) && i % 6 === 0)) {
    const s = st(idx), mgr = await manager(idx), id = rid(mgr.tag, idx, "feedback").replace(/-/g, "_"), text = `تجربة الحجم ${idx + 1}: تقرير الشهر يتأخر في الفتح عندما تكثر الخيل.`;
    const done = await soft(`s${idx}:feedback`, async () => {
      await mgr.call("appFeedback", { action: "create", id, text, version: "0.3.2", files: [] }, R);
      const sent = await mgr.call("appFeedback", { action: "submit", id }, R);
      h.check("reports", "بلاغ المدير أُرسل", sent.queued === true, JSON.stringify(sent), s.id);
      const own = await mgr.get(`stables/${s.id}/appFeedback/${id}`, R);
      h.check("reports", "المدير يقرأ بلاغه", own?.syncState === "queued" && own.text === text, JSON.stringify(own?.syncState), s.id);
      return true;
    });
    if (done && !(`s${idx}:feedback-listed` in state.done)) texts.push(text);
  }
  const list = await platform.call("platformAdmin", { action: "reports" }, R);
  const mineTrackings = state.trackings[stageLabel] || [];
  // إسطبلي: بلاغات الزائر المنضم تقتصر على إسطبله.
  h.check("reports", "وارد المنصة معزول عن بلاغات الأعضاء", !list.items.some((x: any) => mineTrackings.includes(x.tracking)), "");
  for (const text of texts) {
    const found = list.items.find((x: any) => String(x.text).includes(text));
    // إسطبلي: يتطابق عنوان البلاغ مع تسمية إدارة الإسطبل.
    h.check("reports", "بلاغ المالك يظهر عند مشرف المنصة", !!found && /^\[بلاغ من إدارة الإسطبل/.test(found.text), text.slice(0, 40));
  }
  for (const idx of stableIdxs.filter((i) => st(i) && i % 6 === 0)) if (`s${idx}:feedback` in state.done) { state.done[`s${idx}:feedback-listed`] = true; touch(); }
  // حل بلاغ واحد من بلاغات التجربة.
  const target = list.items.find((x: any) => texts.some(text => String(x.text).includes(text)) && x.status === "new");
  if (target) await soft(`reports:${stageLabel}:resolve`, async () => {
    await platform.call("platformAdmin", { action: "resolveReport", reportId: target.id, resolution: "بلاغ تجربة الحجم؛ أُغلق." }, R);
    const after = await platform.call("platformAdmin", { action: "reports" }, R);
    h.check("reports", "البلاغ المحلول يظهر محلولاً", after.items.find((x: any) => x.id === target.id)?.status === "resolved", "");
  });
}

// =====================================================================================================
// ز) العزل والرفض: حساب خارجي، زائر، مالك، بلا دخول، ومعرّف إسطبل معطوب
// =====================================================================================================
async function isolationOf(idx: number) {
  const s = st(idx), K = (k: string) => `iso${idx}:${k}`, base = `stables/${s.id}`, mgr = await manager(idx);
  const N = (pattern: RegExp = NOT_MEMBER) => f("isolation", pattern);
  // مدير إسطبل آخر (حساب موثّق ليس عضواً هنا)، وزائر لم ينضم.
  const outsiderN = (s.managerN % 17) + 1;
  const outsiders: Client[] = [await signIn("manager", outsiderN)];
  const stranger = Array.from({ length: 298 }, (_, i) => i).find((v) => v < total.visitors && !s.visitors.includes(v));
  if (stranger !== undefined) outsiders.push(await signIn("visitor", stranger + 1));
  for (const [n, out] of outsiders.entries())
    await soft(K(`outsider-${n}`), async () => {
      await out.call("ensureProfile", { stableId: s.id }, N());
      await out.call("operate", { stableId: s.id, action: "horse.save", requestId: rid(out.tag, "iso", idx), data: { name: "مخترق", ownerId: `${SAMPLE}owner-fahad`, status: "boarding", boardingFee: 1, entryDate: day(0), feeding: [] } }, N());
      await out.call("operate", { stableId: s.id, action: "horse.checkout", requestId: rid(out.tag, "iso-checkout", idx), id: `${SAMPLE}horse-rayah`, data: { exitDate: day(0) } }, N());
      await out.call("operate", { stableId: s.id, action: "settings.save", requestId: rid(out.tag, "iso-settings", idx), data: { stableName: "مخترق" } }, N());
      await out.call("operate", { stableId: s.id, action: "booking.create", requestId: rid(out.tag, "iso-booking", idx), data: { serviceId: RIDING, date: day(3), time: "17:00", acceptPolicy: true } }, N());
      await out.call("manageMember", { stableId: s.id, action: "disable", id: mgr.uid }, N());
      await out.call("sendManagementMessage", { stableId: s.id, body: "تزوير", requestId: rid(out.tag, "iso-msg", idx), recipientIds: [mgr.uid] }, N());
      await out.call("appFeedback", { stableId: s.id, action: "create", id: rid(out.tag, "iso_note", idx).replace(/-/g, "_"), text: "تزوير", version: "0.3.2", files: [] }, N());
      await out.call("stableInvites", { stableId: s.id, action: "list" }, N());
      await out.call("stableInvites", { stableId: s.id, action: "create", role: "employee" }, N());
      await out.call("stablePage", { stableId: s.id, action: "get" }, N());
      await out.call("stablePage", { stableId: s.id, action: "withdraw" }, N());
      await out.call("stableTerms", { stableId: s.id, action: "acceptances" }, N());
      await out.call("stableTerms", { stableId: s.id, action: "save", kind: "visit", text: VISIT_TERMS("مخترق") }, N());
      await out.call("sampleData", { stableId: s.id, action: "clear" }, N());
      await out.call("stableImage", { stableId: s.id, kind: "logo", image: logoPng(1) }, N());
      for (const path of [base, `${base}/settings/main`, `${base}/horses/${SAMPLE}horse-rayah`, `${base}/users/${mgr.uid}`, `${base}/files/logo`, `${base}/page/state`, `users/${mgr.uid}/memberships/${s.id}`])
        await out.get(path, { feature: "isolation", expect: "denied" });
      for (const name of ["horses", "users", "owners", "incomes", "services", "bookings", "settings", "registrationRequests", "visitorAccounts", "termsAcceptances", "activities"])
        await out.query(base, name, { limit: 5 }, { feature: "isolation", expect: "denied" });
    });
  // نفس الرفض لإسطبل غير موجود (لا يُعرف من الرد هل الإسطبل موجود)، ورفض المعرّف المعطوب بصيغته.
  await soft(K("fake"), async () => {
    const out = outsiders[0];
    await out.call("ensureProfile", { stableId: "st000000000000000000000000" }, N());
    await out.call("operate", { stableId: "stffffffffffffffffffffffff", action: "owner.save", requestId: rid(out.tag, "iso-fake", idx), data: { displayName: "x" } }, N());
    await out.call("stablePage", { stableId: "st000000000000000000000000", action: "get" }, N());
    for (const bad of ["x", "../../etc", "stables/" + s.id, "", 12345, null, "a".repeat(80)])
      await out.call("operate", { stableId: bad, action: "owner.save", requestId: rid(out.tag, "iso-bad", idx, String(bad).length), data: {} }, f("isolation", /معرف الإسطبل غير صحيح|عملية غير معروفة/));
    await out.call("joinAsVisitor", { stableId: "bad id" }, f("isolation", /معرف الإسطبل غير صحيح/));
    await out.call("operate", { stableId: s.id, action: "drop.everything", requestId: rid(out.tag, "iso-unknown", idx), data: {} }, f("isolation", /عملية غير معروفة/));
    await mgr.call("operate", { action: "horse.save", requestId: "x", data: {} }, f("isolation", /عملية غير معروفة/));
    await mgr.call("operate", { action: "horse.checkout", requestId: rid(mgr.tag, "iso-path", idx), id: "../users/x", data: {} }, f("isolation", /معرف السجل غير صحيح/));
  });
  // مدير إسطبل آخر داخل إسطبله هو لا يصل لسجلات هذا الإسطبل بمعرّفاتها.
  const otherIdx = stableIdxs.find((i) => st(i) && st(i).managerN !== s.managerN);
  if (otherIdx !== undefined)
    await soft(K("cross"), async () => {
      const other = await manager(otherIdx);
      const unique = s.bookings.find((x) => !x.startsWith(SAMPLE));
      if (unique) await other.op("booking.review", rid(other.tag, "iso-cross", idx), { decision: "reject" }, f("isolation", /السجل غير موجود/), unique);
      await other.call("manageMember", { action: "disable", id: mgr.uid }, f("isolation", /العضو غير موجود/));
      await other.call("stableInvites", { action: "revoke", inviteId: "0".repeat(64) }, f("isolation", /الدعوة غير موجودة/));
    });
  // بلا دخول، وبرمز معطوب.
  await soft(K("no-auth"), async () => {
    const nobody = h.anonymous(), broken = h.anonymous("not-a-real-token");
    const U = f("auth", /UNAUTHENTICATED|سجل الدخول أولًا/);
    for (const [name, data] of [["ensureProfile", { stableId: s.id }], ["operate", { stableId: s.id, action: "owner.save", requestId: "noauth-000001", data: {} }], ["createStable", { requestId: "noauth-000002", name: "بلا دخول", city: "الرياض" }],
      ["joinAsVisitor", { stableId: s.id }], ["platformAdmin", { action: "stables" }], ["stablePage", { stableId: s.id, action: "get" }], ["stableTerms", { stableId: s.id, action: "acceptances" }],
      ["reportProblem", { requestId: "noauth-000003", text: "بلا دخول بلا دخول" }], ["inviteAccept", { token: "A".repeat(43) }], ["sampleData", { stableId: s.id, action: "status" }]] as const)
      await nobody.call(name, data, U);
    await broken.call("ensureProfile", { stableId: s.id }, U);
    await broken.call("operate", { stableId: s.id, action: "owner.save", requestId: "badtoken-000001", data: {} }, U);
    for (const path of [base, `${base}/horses/${SAMPLE}horse-rayah`, `${base}/settings/main`, `invites/${"0".repeat(64)}`, "platformInbox/x", "platformReports/x", `platformReviews/${s.id}`])
      await nobody.get(path, { feature: "auth", expect: "denied" });
    await nobody.query(base, "horses", { limit: 5 }, { feature: "auth", expect: "denied" });
    await nobody.query("", "stables", { limit: 5 }, { feature: "auth", expect: "denied" });
    await nobody.query("", "invites", { limit: 5 }, { feature: "auth", expect: "denied" });
    // حساب بريد وكلمة مرور لم يؤكَّد بريده (على المحاكي فقط: لا تُنشأ حسابات جديدة في المشروع الحقيقي).
    if (target.name === "emulator" && idx === 0) {
      const raw = await h.signIn({ role: "visitor", n: 999, email: "unverified999@istabli-test.invalid", name: "حساب غير مؤكَّد" }, { unverified: true });
      const E = f("auth", /أكّد بريدك الإلكتروني/);
      await raw.call("ensureProfile", { stableId: s.id }, E);
      await raw.call("createStable", { requestId: rid(raw.tag, "stable"), name: "إسطبل غير مؤكَّد", city: "الرياض" }, E);
      await raw.call("joinAsVisitor", { stableId: s.id }, E);
      await raw.call("reportProblem", { requestId: rid(raw.tag, "report"), text: "بلاغ من حساب غير مؤكَّد" }, E);
      await raw.get(`users/${raw.uid}/memberships/${s.id}`, { feature: "auth", expect: "denied" });
      await raw.get(base, { feature: "auth", expect: "denied" });
    }
    const preview = await nobody.call("invitePreview", { token: "A".repeat(43) }, f("auth"));
    h.check("auth", "معاينة رمز دعوة مختلَق غير صالحة", preview.valid === false, JSON.stringify(preview));
  });
  // زائر منضم لهذا الإسطبل: أوامر الإدارة وقراءات غيره مرفوضة.
  const visitorN = s.visitors.find((v) => v % 10 !== 7);
  if (visitorN !== undefined)
    await soft(K("visitor"), async () => {
      const c = await as("visitor", visitorN + 1, s.id);
      await c.op("owner.save", rid(c.tag, "iso-owner", idx), { displayName: "تزوير", phoneNumber: "0500000002" }, f("isolation", STAFF_ONLY));
      await c.op("settings.save", rid(c.tag, "iso-settings", idx), { stableName: "اسم من زائر" }, f("isolation", STAFF_ONLY));
      await c.op("booking.review", rid(c.tag, "iso-review", idx), { decision: "confirm" }, f("isolation", STAFF_ONLY), `${SAMPLE}visit-2-9`);
      await c.op("visitor.payment", rid(c.tag, "iso-payment", idx), { amount: 10, method: "cash" }, f("isolation", STAFF_ONLY), c.uid);
      await c.op("booking.attendance", rid(c.tag, "iso-attend", idx), { attended: true }, f("isolation", STAFF_ONLY), `${SAMPLE}visit-2-9`);
      await c.op("booking.cancel", rid(c.tag, "iso-cancel", idx), { expectedFee: 0 }, f("isolation", /يمكنك إلغاء حجوزاتك فقط/), `${SAMPLE}visit-2-7`);
      await c.call("stableTerms", { action: "save", kind: "visit", text: VISIT_TERMS("زائر") }, f("isolation", /لمالك الإسطبل فقط/));
      await c.call("stableTerms", { action: "acceptances" }, f("isolation", /لمالك الإسطبل فقط/));
      await c.call("stableInvites", { action: "create", role: "employee" }, f("isolation", /لإدارة الإسطبل والموظف فقط/));
      await c.call("stablePage", { action: "save", description: "من زائر" }, f("isolation", /لمالك الإسطبل فقط/));
      await c.call("stableImage", { kind: "logo", image: logoPng(2) }, f("isolation", /لإدارة الإسطبل والموظف فقط/));
      await c.call("sampleData", { action: "clear" }, f("isolation", /لمالك الإسطبل ونائبه فقط/));
      await c.call("manageMember", { action: "disable", id: mgr.uid }, f("isolation", /لمالك الإسطبل فقط/));
      await c.call("sendManagementMessage", { body: "من زائر", requestId: rid(c.tag, "iso-msg", idx), recipientIds: [mgr.uid] }, f("isolation", /لمالك الإسطبل ونائبه فقط/));
      await c.call("appFeedback", { action: "create", id: rid(c.tag, "iso_note", idx).replace(/-/g, "_"), text: "من زائر", version: "0.3.2", files: [] }, f("isolation", /لمالك الإسطبل ونائبه فقط/));
      await c.call("platformAdmin", { action: "overview" }, f("isolation", /لإدارة المنصة فقط/));
      for (const path of [`${base}/settings/main`, `${base}/horses/${SAMPLE}horse-rayah`, `${base}/owners/${SAMPLE}owner-fahad`, `${base}/users/${mgr.uid}`, `${base}/files/cover`, `${base}/services/${SAMPLE}svc-walker`])
        await c.get(path, { feature: "isolation", expect: "denied" });
      for (const name of ["horses", "owners", "users", "incomes", "expenses", "services", "registrationRequests", "visitorAccounts", "activities"])
        await c.query(base, name, { limit: 5 }, { feature: "isolation", expect: "denied" });
      const stable = await c.get(base, f("isolation"));
      h.check("isolation", "الزائر يقرأ وثيقة إسطبله بلا سبب تعليق ولا بيانات داخلية", stable?.name === s.name && !("suspensionReason" in (stable || {})), Object.keys(stable || {}).join(","), s.id);
      await c.get(`${base}/files/logo`, f("isolation"));
    });
}

// =====================================================================================================
// ح) الدليل العام (بلا دخول) وفحوص الاتساق
// =====================================================================================================
async function directoryPhase() {
  const anon = h.anonymous(), D = f("directory");
  const all: Record<string, any>[] = [];
  let after: (string | number)[] | undefined;
  for (let page = 0; page < 30; page++) {
    const rows = await anon.query("", "publicStables", { orderBy: ["cityKey", "nameKey"], limit: 20, ...(after ? { startAfter: after } : {}) }, D);
    if (!rows?.length) break;
    all.push(...rows);
    after = [rows[rows.length - 1].cityKey, rows[rows.length - 1].nameKey];
    if (rows.length < 20) break;
  }
  const trial = new Map(stableIdxs.filter((i) => st(i)).map((i) => [st(i).id, st(i)]));
  const listed = new Set(all.map((x) => x.id));
  const shouldShow = [...trial.values()].filter((s) => s.published), shouldHide = [...trial.values()].filter((s) => !s.published);
  h.check("directory", "كل إسطبلات التجربة المنشورة في الدليل", shouldShow.every((s) => listed.has(s.id)), `ناقص: ${shouldShow.filter((s) => !listed.has(s.id)).map((s) => s.idx + 1).join(",")}`);
  h.check("directory", "لا إسطبل غير منشور من التجربة في الدليل", shouldHide.every((s) => !listed.has(s.id)), `ظاهر: ${shouldHide.filter((s) => listed.has(s.id)).map((s) => s.idx + 1).join(",")}`);
  const foreign = all.filter((x) => !trial.has(x.id));
  console.log(`  الدليل العام: ${all.length} صفحة، منها ${all.length - foreign.length} من هذه المرحلة و${foreign.length} ليست منها (لم تُلمس)`);
  h.check("directory", `إحصاء الدليل: ${all.length} منشورة، ${foreign.length} ليست من إسطبلات هذه المرحلة`, true);
  await anon.query("", "publicStables", { orderBy: ["cityKey", "nameKey"] }, { feature: "directory", expect: "denied" });
  await anon.query("", "publicStables", { orderBy: ["cityKey", "nameKey"], limit: 50 }, { feature: "directory", expect: "denied" });
  await pool(shouldShow, 4, (s) => `صفحة ${s.idx + 1}`, async (s) => {
    const plan = stablePlan(s.idx);
    const doc = await anon.get(`publicStables/${s.id}`, D);
    // إسطبلي: حالة الاستقبال وتاريخها هما الحقلان الجديدان المعتمدان للدليل العام.
    const allowed = ["boardingPrice","reception","receptionDate","id", "name", "city", "district", "description", "whatsapp", "website", "logo", "cover", "badges", "services", "version", "cityKey", "nameKey", "keywords", "publishedAt", "mapUrl"];
    h.check("consistency", "الصفحة المنشورة تطابق النسخة المعتمدة", !!doc && doc.name === s.name && doc.city === plan.city && doc.district === plan.district && doc.description === s.description
      && doc.version === s.pageVersion && doc.mapUrl === plan.mapUrl && doc.logo === s.pageVersion && Object.keys(doc).every((k) => allowed.includes(k)),
      JSON.stringify({ v: doc?.version, want: s.pageVersion, d: doc?.description === s.description, keys: Object.keys(doc || {}).filter((k) => !allowed.includes(k)) }), s.id);
    h.check("consistency", "خدمات الحجز المعروضة للعامة", Array.isArray(doc?.services) && doc.services.some((x: Row) => x.name === "زيارة الإسطبل" && x.visitorPrice === 80) && doc.services.length === 2, JSON.stringify(doc?.services), s.id);
    if (s.idx === 0) h.check("consistency", "الشارة ظاهرة في الصفحة المنشورة", Array.isArray(doc?.badges) && doc.badges.includes("شريك التجربة"), JSON.stringify(doc?.badges), s.id);
    if (s.idx % 5 === 0) {
      const logo = await anon.get(`publicStables/${s.id}/images/logo`, D);
      h.check("directory", "شعار الصفحة العامة صورة PNG", logo?.contentType === "image/png" && !!logo.data?.bytes, String(logo?.contentType), s.id);
      await anon.query(`publicStables/${s.id}`, "images", { limit: 5 }, { feature: "directory", expect: "denied" });
      const terms = await anon.get(`stableTerms/${s.id}`, D);
      h.check("directory", "شروط الإسطبل مقروءة للعامة بنسختها", terms?.boarding?.version === s.terms.boarding && terms?.visit?.version === s.terms.visit, JSON.stringify([terms?.boarding?.version, terms?.visit?.version]), s.id);
      // البحث بكلمة من الاسم (كما يفعل التطبيق: أطول كلمة غير عامة، ببدايتها).
      const token = searchToken(plan.word);
      const found = await anon.query("", "publicStables", { where: [["keywords", "array-contains", token]], orderBy: ["cityKey", "nameKey"], limit: 13 }, D);
      h.check("directory", `البحث بكلمة «${plan.word}» يجد الإسطبل`, !!found?.some((x) => x.id === s.id) && found.every((x) => (x.keywords || []).includes(token)), `نتائج ${found?.length}`, s.id);
    }
  });
  if (shouldShow.length) {
    const city = searchToken(stablePlan(shouldShow[0].idx).city);
    const found = await anon.query("", "publicStables", { where: [["keywords", "array-contains", city]], orderBy: ["cityKey", "nameKey"], limit: 13 }, D);
    h.check("directory", "البحث باسم المدينة يعيد إسطبلاتها", !!found?.length && found.every((x) => (x.keywords || []).includes(city)), `نتائج ${found?.length}`);
    const none = await anon.query("", "publicStables", { where: [["keywords", "array-contains", "زززززز"]], orderBy: ["cityKey", "nameKey"], limit: 13 }, D);
    h.check("directory", "بحث بلا نتائج يعيد قائمة فارغة", none?.length === 0, `نتائج ${none?.length}`);
  }
}

async function consistencyPhase() {
  const platform = await signIn("platform", 1), C = f("consistency");
  // قائمة الإسطبلات عند مشرف المنصة: أعداد الخيل والأعضاء لكل إسطبل من التجربة.
  const listed = new Map<string, any>();
  let before = "", foreign = 0;
  for (let page = 0; page < 12; page++) {
    const r = await platform.call("platformAdmin", { action: "stables", ...(before ? { before } : {}) }, C);
    for (const item of r.items) listed.set(item.id, item);
    before = r.before;
    if (!r.more) break;
  }
  const trialIds = new Set(stableIdxs.filter((i) => st(i)).map((i) => st(i).id));
  for (const id of listed.keys()) if (!trialIds.has(id)) foreign++;
  h.check("consistency", `قائمة المنصة: ${listed.size} إسطبلاً، منها ${foreign} ليست من إسطبلات هذه المرحلة (لم تُلمس)`, true);
  await pool(stableIdxs.filter((i) => st(i)), 4, (i) => `اتساق إسطبل ${i + 1}`, async (idx) => {
    const s = st(idx), mgr = await manager(idx), base = `stables/${s.id}`;
    const row = listed.get(s.id);
    h.check("consistency", "الإسطبل في قائمة المنصة بخيله وأعضائه", !!row && row.horses === s.horses.length && row.members === s.members.length && row.name === s.name && row.page === (s.published ? "published" : row.page) && row.suspended === false,
      JSON.stringify({ horses: [row?.horses, s.horses.length], members: [row?.members, s.members.length], page: row?.page }), s.id);
    const horses = await mgr.count(base, "horses", {}, C), bookings = await mgr.count(base, "bookings", {}, C);
    h.check("consistency", "عدد الخيل يطابق ما أُنشئ", horses === s.horses.length, `في القاعدة ${horses} والمتوقع ${s.horses.length}`, s.id);
    h.check("consistency", "عدد الحجوزات يطابق ما أُنشئ", bookings === s.bookings.length, `في القاعدة ${bookings} والمتوقع ${s.bookings.length}`, s.id);
    const users = await mgr.count(base, "users", {}, C);
    h.check("consistency", "عدد الأعضاء يطابق من انضم", users === s.members.length, `في القاعدة ${users} والمتوقع ${s.members.length}`, s.id);
    const log = await mgr.call("stableTerms", { action: "acceptances" }, C);
    const got = new Set<string>(log.items.map((x: any) => x.id));
    const ok = s.consents.length <= 100 ? got.size === s.consents.length && s.consents.every((id) => got.has(id)) : got.size === 100 && [...got].every((id) => s.consents.includes(id));
    h.check("consistency", "سجل الموافقات على الشروط يضم كل موافقة مع طلبها", ok, `في السجل ${got.size} والمتوقع ${s.consents.length}؛ ناقص: ${s.consents.filter((id) => !got.has(id)).slice(0, 3).join(",")}`, s.id);
    const page = (await mgr.call("stablePage", { action: "get" }, C)).page;
    h.check("consistency", "حالة الصفحة عند المدير تطابق المتوقع", s.published ? page.live?.version === s.pageVersion && !page.hidden : !page.live, JSON.stringify({ live: page.live, request: page.request }), s.id);
    // عدادات المواعيد لا تتجاوز السعة.
    const slots = await mgr.query(base, "bookingSlots", { limit: 200 }, C);
    const over = (slots || []).filter((d) => Object.values(d.counts || {}).some((n) => Number(n) > 3 || Number(n) < 0));
    h.check("consistency", "عدادات المواعيد ضمن السعة", over.length === 0, over.map((d) => d.id).join(","), s.id);
  });
}

// =====================================================================================================
// التشغيل
// =====================================================================================================
async function phase(title: string, fn: () => Promise<void>) {
  const started = Date.now(), before = h.records.length;
  console.log(`━━ ${title}`);
  await fn();
  save(true);
  const calls = h.records.length - before, bad = h.unexpected();
  console.log(`   ${calls} طلباً وفحصاً في ${Math.round((Date.now() - started) / 1000)} ث؛ غير المتوقع حتى الآن: ${bad} من ${h.records.length}`);
  if (bad > 25 && bad > h.records.length * 0.03) throw new FatalError(`الفشل غير المتوقع تجاوز ٣٪ (${bad} من ${h.records.length})؛ أُوقفت التجربة`);
}

const startedAt = new Date();
let exitCode = 0;
try {
  console.log(`تجربة الحجم — الهدف ${targetName}، المرحلة ${stageLabel}: ${total.stables} إسطبلاً و${total.visitors} زائراً`);
  // إسطبلي: افحص دخول المشرف قبل تجهيز عشرات الإسطبلات. بيانات العرض قد تكون سجلته مسبقاً بمزوّد آخر.
  if (targetName === "emulator") {
    try {
      await signIn("platform", 1);
      h.check("platform", "دخول مشرف تجربة الحجم", true);
    } catch (error) {
      h.check("platform", "دخول مشرف تجربة الحجم", false, "شغّل تجربة الحجم على محاكي فارغ مستقل عن سكربت بيانات العرض");
      throw error;
    }
  }
  await phase("أ) الإسطبلات: الإنشاء والبيانات والعمليات والشروط والصفحة", async () => {
    await pool(stableIdxs, 4, (i) => `إسطبل ${i + 1}`, setupStable);
    for (let m = 1; m <= 17; m++) if (stableIdxs.filter((i) => stableOwner(i).manager === m && st(i)).length === 3) await fourthStable(m);
  });
  await phase("ب) مشرف المنصة: المراجعة والاعتماد والرفض والإخفاء والتعليق", platformPhase);
  await phase("ج) الأعضاء بروابط الدعوة وطلبات الإيواء", () => pool(stableIdxs.filter((i) => st(i)), 4, (i) => `أعضاء إسطبل ${i + 1}`, membersOf));
  await phase("د) الزوار: الانضمام والحجز والإلغاء وتغيير الموعد", async () => {
    if (!published().length) throw new FatalError("لا إسطبل منشور؛ لا يكمل الزوار");
    for (let v = 0; v < total.visitors; v++) assignVisitor(v);
    await pool(Array.from({ length: total.visitors }, (_, v) => v), 6, (v) => `زائر ${v + 1}`, visitorFlow);
    await bookingCaps().catch((e) => { if (e instanceof FatalError) throw e; console.log("  ⚠ حدود الحجز: " + (e as Error).message); });
    await joinCap().catch((e) => { if (e instanceof FatalError) throw e; console.log("  ⚠ حد الانضمام: " + (e as Error).message); });
  });
  await phase("و) البلاغات", reportsPhase);
  await phase("ز) العزل والرفض", () => pool(stableIdxs.filter((i) => st(i) && (i < 2 || i % 10 === 0)), 2, (i) => `عزل إسطبل ${i + 1}`, isolationOf));
  // --skip-attendance (للتجربة السريعة على المحاكي): لا ينتظر بداية المواعيد القريبة.
  if (!args["skip-attendance"]) await phase("هـ) الحضور وعدمه ودفعات الزوار", attendancePhase);
  await phase("ح) الدليل العام", directoryPhase);
  await phase("ط) فحوص الاتساق", consistencyPhase);
} catch (e) {
  exitCode = e instanceof FatalError ? 3 : 1;
  console.error(`\n✗ توقفت التجربة: ${(e as Error).message}`);
  if (!(e instanceof FatalError) && !(e instanceof TrialError)) console.error((e as Error).stack);
}
save(true);
const report = writeReport({
  dir: NOTES_DIR, target: targetName, stage: stageLabel, logFile, startedAt, aborted: exitCode ? (h.fatal || "توقفت قبل اكتمال المراحل") : "",
  stables: stableIdxs.filter((i) => st(i)).map((i) => ({ n: i + 1, id: st(i).id, name: st(i).name, manager: `manager${String(st(i).managerN).padStart(3, "0")}`, published: st(i).published,
    horses: st(i).horses.length, bookings: st(i).bookings.length, members: st(i).members.length })),
});
console.log(`\n${report.line}\nالتقرير: ${report.summaryFile}`);
if (!exitCode && (args.strict ? h.unexpected() > 0 : report.unexpectedRate > 0.03)) exitCode = 2;
process.exit(exitCode);
