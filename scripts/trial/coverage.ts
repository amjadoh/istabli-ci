// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// تجربة الأوامر التي لم تغطّها تجربة الحجم، على الخادم الحقيقي وفي إسطبلات التجربة فقط:
// التصحيحات والإلغاءات، حركات المخزون، تخطي الوجبة، خروج الخيل وإرجاعه، إدارة الأعضاء، إلغاء الدعوة، مغادرة الإسطبل.
//
//   ALLOW_LIVE_TRIAL=1 npx tsx scripts/trial/coverage.ts --target=live   (أو --target=emulator بعد run.ts على المحاكي)
//
// تقرأ حالة تجربة الحجم (state.json) لتعرف إسطبلات التجربة، ولا تلمس غيرها (Harness.guard).
// كل خطوة محفوظة في coverage-state.json، فإعادة التشغيل تكمل ولا تكرر.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Row, type State as DomainState } from "../../functions/src/domain";
import { accountRevision } from "../../functions/src/accounts";
import { normalizeRecord } from "../../functions/src/records";
import { type Client, FatalError, Harness, NOTES_DIR, TrialError, loadTarget, type Role, type TargetName } from "./client";
import { requestId as rid } from "./pure";
import { logoPng } from "./data";
import { createHash } from "node:crypto";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const targetName = args.target as TargetName;
if (targetName !== "emulator" && targetName !== "live") { console.error("حدد الهدف: --target=emulator أو --target=live"); process.exit(1); }
if (targetName === "live" && process.env.ALLOW_LIVE_TRIAL !== "1") { console.error("الحقيقي يحتاج ALLOW_LIVE_TRIAL=1"); process.exit(1); }
const target = loadTarget(targetName);
const dir = join(NOTES_DIR, targetName);
const trial = JSON.parse(readFileSync(join(dir, "state.json"), "utf8"));
const stateFile = join(dir, "coverage-state.json");
const done: Record<string, any> = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const save = () => { writeFileSync(stateFile + ".tmp", JSON.stringify(done)); renameSync(stateFile + ".tmp", stateFile); };

const h = new Harness(target, join(dir, "coverage-calls.jsonl"));
h.stage = "coverage";
for (const s of Object.values<any>(trial.stables)) if (s.id) h.allowStable(s.id);

async function step<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
  if (key in done) return done[key];
  try {
    const v = await fn();
    done[key] = v === undefined ? null : v; save();
    return v;
  } catch (e) {
    if (e instanceof TrialError) { console.log(`  ✗ ${key}: ${e.message.slice(0, 200)}`); return undefined; }
    throw e;
  }
}
const HOUR = 3600_000;
const today = () => new Date(Date.now() + 3 * HOUR).toISOString().slice(0, 10);
const account = (role: Role, n: number) => {
  const a = target.accounts.find((x) => x.role === role && x.n === n);
  if (!a) throw new Error(`لا حساب ${role} ${n}`);
  return a;
};
const as = async (role: Role, n: number, stableId: string) => (await h.signIn(account(role, n))).at(stableId);
const f = (feature: string, expect?: RegExp) => ({ feature, ...(expect ? { expect } : {}) });
const SAMPLE = "sample-1-";
const base = (c: Client) => `stables/${c.stableId}`;
async function rows(c: Client, coll: string, q: any = { limit: 300 }) {
  return ((await c.query(base(c), coll, q, { feature: "coverage" })) || []).map(({ id, ...d }) => normalizeRecord(coll === "incomes" ? "income" : coll as any, id, d));
}
async function doc(c: Client, sub: string) {
  const d = await c.get(`${base(c)}/${sub}`, { feature: "coverage" });
  if (!d) throw new TrialError(`تعذر قراءة ${sub}`);
  const { id, ...data } = d;
  return normalizeRecord(sub.split("/")[0] as any, id, data);
}
async function revision(c: Client, horseId: string) {
  const horse = await doc(c, `horses/${horseId}`);
  const basis = { expenses: await rows(c, "expenses"), income: await rows(c, "incomes", { where: [["horseId", "==", horseId]], limit: 300 }) } as unknown as DomainState;
  return { horse, rev: accountRevision(basis, horse) };
}

async function stable(idx: number, deleteStaff: boolean) {
  const s = trial.stables[idx];
  if (!s?.id) { console.log(`لا إسطبل تجربة برقم ${idx}`); return; }
  const mgr = await as("manager", s.managerN, s.id);
  const K = (k: string) => `${idx}:${k}`;
  const R = (...p: (string | number)[]) => rid(mgr.tag, idx, "cov", ...p);
  const O = f("coverage");
  console.log(`— ${s.name} (${idx})`);

  // المخزون: إضافة وصرف، جرد، تصحيح شراء، صنف جديد يُحذف.
  const barley = `${SAMPLE}feed-barley`;
  await step(K("move-add"), () => mgr.op("stock.move", R("move-add"), { type: "add", amount: 2, reason: "هدية من مورد", costMode: "price", unitPrice: 60 }, O, barley));
  await step(K("move-remove"), () => mgr.op("stock.move", R("move-remove"), { type: "remove", amount: 1, reason: "تالف" }, O, barley));
  await step(K("move-too-much"), () => mgr.op("stock.move", R("move-too-much"), { type: "remove", amount: 999999, reason: "تجربة" }, f("coverage", /تتجاوز الرصيد/), barley));
  await step(K("reconcile"), async () => {
    const meal = await doc(mgr, `mealTypes/${SAMPLE}feed-pellets`);
    const actual = Math.max(0, Math.round((Number(meal.currentStock) - 1) * 100) / 100);
    await mgr.op("stock.reconcile", R("reconcile"), { actualQuantity: actual, reason: "جرد آخر الشهر", activate: true }, O, meal.id);
    const after = await doc(mgr, `mealTypes/${meal.id}`);
    h.check("coverage", "الجرد يضبط الرصيد على الكمية الفعلية", Number(after.currentStock) === actual, `${after.currentStock} ≠ ${actual}`, s.id);
  });
  await step(K("purchase-correct"), async () => {
    const id = rid(mgr.tag, idx, "purchase-bran");
    const p = await doc(mgr, `inventoryTransactions/${id}`);
    await mgr.op("stock.purchase.correct", R("purchase-correct"), { expectedCorrectionId: p.latestCorrectionId || p.id, amount: 20, total: 20 * 44, reason: "خطأ في سعر الفاتورة" }, O, id);
  });
  await step(K("purchase-stale"), () => mgr.op("stock.purchase.correct", R("purchase-stale"), { expectedCorrectionId: "قديم", amount: 20, total: 880, reason: "تجربة" },
    f("coverage", /تغيرت عملية الشراء/), rid(mgr.tag, idx, "purchase-bran")));
  await step(K("stock-value"), async () => {
    const meals = await rows(mgr, "mealTypes");
    const meal = meals.find((m) => (m.feedBatches || []).some((b: Row) => b.unvalued && b.remaining > 0));
    const batch = meal?.feedBatches.find((b: Row) => b.unvalued && b.remaining > 0);
    if (!meal) return "لا رصيد غير مسعَّر";
    await mgr.op("stock.value", R("stock-value"), { batchId: batch.id, expectedQuantity: batch.remaining, total: 100, reason: "قيمة افتتاحية" }, O, meal.id);
  });
  const temp = R("meal-temp");
  await step(K("meal-temp"), () => mgr.op("meal.save", temp, { name: "صنف مؤقت للحذف", unit: "كيس", minThreshold: 0, currentStock: 0 }, O));
  await step(K("meal-delete"), () => mgr.op("meal.delete", R("meal-delete"), {}, O, temp));
  await step(K("meal-delete-linked"), () => mgr.op("meal.delete", R("meal-delete-linked"), {}, f("coverage", /مرتبط بتغذية خيل|تصفير رصيد/), barley));

  // التغذية: تخطي وجبة اليوم، ومرة ثانية تُرفض.
  await step(K("skip"), () => mgr.op("feeding.skip", R("skip"), { date: today(), mealTypeId: barley, reason: "الخيل صائم للبيطري" }, O, `${SAMPLE}horse-rayah`));
  await step(K("skip-again"), () => mgr.op("feeding.skip", R("skip-again"), { date: today(), mealTypeId: barley, reason: "مرة ثانية" }, f("coverage", /تم تخطي هذه الوجبة/), `${SAMPLE}horse-rayah`));

  // خروج الخيل وإرجاعه.
  const leaving = `${SAMPLE}horse-ghaith`;
  await step(K("checkout"), () => mgr.op("horse.checkout", R("checkout"), { exitDate: today(), exitReason: "customer_request" }, O, leaving));
  await step(K("checkout-check"), async () => {
    const horse = await doc(mgr, `horses/${leaving}`);
    h.check("coverage", "الخيل يُؤرشف بعد الخروج", horse.status === "archived", horse.status, s.id);
  });
  await step(K("restore"), () => mgr.op("horse.restore", R("restore"), { entryDate: today() }, O, leaving));
  await step(K("restore-check"), async () => {
    const horse = await doc(mgr, `horses/${leaving}`);
    h.check("coverage", "الخيل يرجع لحالته بعد الإرجاع", horse.status === "boarding" && !horse.exitDate, `${horse.status} ${horse.exitDate}`, s.id);
  });
  await step(K("restore-again"), () => mgr.op("horse.restore", R("restore-again"), {}, f("coverage", /غير مؤرشف/), leaving));

  // المصروفات: إلغاء سداد، وحذف مصروف لمرة واحدة.
  await step(K("expense-void"), async () => {
    const pays = await rows(mgr, "expensePayments");
    const p = pays.find((x) => !x.stockTransactionId && x.status !== "void" && String(x.paidAt).slice(0, 7) === today().slice(0, 7));
    if (!p) return "لا سداد مفتوح هذا الشهر";
    await mgr.op("expense.payment.void", R("expense-void"), { reason: "سُجّل بالخطأ" }, O, p.id);
    await mgr.op("expense.payment.void", R("expense-void-again"), { reason: "مرة ثانية" }, f("coverage", /تم إلغاء السداد سابقًا/), p.id);
    return p.id;
  });
  const once = R("expense-once");
  await step(K("expense-once"), () => mgr.op("expense.save", once, { name: "مصروف للحذف", cost: 75, frequency: "once", incurredAt: today(), chargedTo: "stable", expenseCategory: "other" }, O));
  await step(K("expense-delete"), () => mgr.op("expense.delete", R("expense-delete"), {}, O, once));

  // التحصيل: تصحيح دفعة، ودفعة جديدة تُلغى.
  await step(K("income-correct"), async () => {
    const receipt = rid(mgr.tag, idx, "pay-partial");
    // إسطبلي: تصحيح الدفعة على نفس الخيل المسجّل في تجربة السداد الجزئي.
    const { rev } = await revision(mgr, `${SAMPLE}horse-najmah`);
    await mgr.op("income.correct", R("income-correct"), { amount: 450, paymentType: "partial", paidAt: today(), method: "cash", periods: [], expectedRevision: rev, reason: "المبلغ الصحيح 450" }, O, receipt);
  });
  await step(K("income-void"), async () => {
    const horseId = `${SAMPLE}horse-najmah`;
    let { rev } = await revision(mgr, horseId);
    await mgr.op("income.pay", R("pay-to-void"), { amount: 100, paymentType: "partial", paidAt: today(), method: "bank", periods: [], expectedRevision: rev }, O, horseId);
    ({ rev } = await revision(mgr, horseId));
    await mgr.op("income.void", R("income-void"), { expectedRevision: rev, reason: "دفعة مكررة" }, O, R("pay-to-void"));
    const incomes = await rows(mgr, "incomes", { where: [["horseId", "==", horseId]], limit: 300 });
    const voided = incomes.find((x) => x.id === R("pay-to-void"));
    h.check("coverage", "الدفعة الملغاة لا تُحسب سندًا", !!voided && (voided.status === "void" || voided.voidedAt || voided.voided === true), JSON.stringify(voided || {}).slice(0, 300), s.id);
  });

  // الخدمات: إلغاء خدمة مسجلة.
  await step(K("service-cancel"), async () => {
    const horse = await doc(mgr, `horses/${SAMPLE}horse-wadha`);
    const charge = (horse.serviceCharges || []).find((c: Row) => !c.cancelled);
    if (!charge) return "لا خدمة مسجلة";
    await mgr.op("service.record.cancel", R("service-cancel"), { chargeId: charge.id, reason: "لم تُنفذ" }, O, horse.id);
    await mgr.op("service.record.cancel", R("service-cancel-again"), { chargeId: charge.id, reason: "مرة ثانية" }, f("coverage", /ملغاة سابقًا/), horse.id);
    return charge.id;
  });

  // دفعات الزوار: إلغاء دفعة.
  await step(K("visitor-void"), async () => {
    const accounts = await rows(mgr, "visitorAccounts", { limit: 100 });
    const acc = accounts.find((a) => (a.payments || []).some((p: Row) => !p.void));
    if (!acc) return "لا دفعات زوار";
    const p = acc.payments.find((x: Row) => !x.void);
    await mgr.op("visitor.payment.void", R("visitor-void"), { paymentId: p.id, reason: "دفعة بالخطأ" }, O, acc.id);
    return p.id;
  });

  // الموظف لا يصحح ولا يلغي.
  if (s.staffN) {
    const staff = await as("staff", s.staffN, s.id);
    await step(K("staff-no-correct"), () => staff.op("income.void", R("staff-void"), { expectedRevision: "x", reason: "x" }, f("coverage", /لمالك الإسطبل فقط|للإدارة/), R("pay-to-void")));
    await step(K("staff-no-expense-void"), () => staff.op("expense.payment.void", R("staff-expense-void"), { reason: "x" }, f("coverage", /لمالك الإسطبل فقط|للإدارة/), "x"));
    // تعديل بيانات الموظف من المدير.
    await step(K("member-update"), () => mgr.call("manageMember", { action: "update", id: staff.uid, data: { role: "employee", displayName: `${staff.name} (معدّل)`, phoneNumber: "0551234567" } }, O));
    if (deleteStaff) {
      await step(K("member-delete"), () => mgr.call("manageMember", { action: "delete", id: staff.uid }, O));
      await step(K("member-delete-check"), async () => {
        await staff.get(`${base(staff)}/horses/${SAMPLE}horse-rayah`, { feature: "coverage", expect: "denied" });
      });
    }
  }
  // إسطبلي: منع المدير من تعديل عضويته يذكر صفته.
  await step(K("primary-protected"), () => mgr.call("manageMember", { action: "delete", id: mgr.uid }, f("coverage", /مالك الإسطبل|لا يمكنك تغيير صفتك/)));

  // الدعوات: إنشاء، إلغاء، والرابط الملغى لا يُقبل.
  await step(K("invite-revoke"), async () => {
    const invite = await mgr.call("stableInvites", { action: "create", role: "viewer", label: "دعوة للإلغاء" }, O);
    await mgr.call("stableInvites", { action: "revoke", inviteId: invite.id }, O);
    const list = await mgr.call("stableInvites", { action: "list" }, O);
    h.check("coverage", "الدعوة الملغاة لا تظهر مفتوحة", !list.open.some((r: Row) => r.id === invite.id), "", s.id);
    const preview = await h.anonymous().call("invitePreview", { token: invite.token }, O);
    h.check("coverage", "معاينة الدعوة الملغاة تقول إنها غير صالحة", preview?.valid === false, JSON.stringify(preview), s.id);
  });

  // زائر يغادر الإسطبل.
  await step(K("leave"), async () => {
    let v = 0, visitor: Client | undefined;
    for (const n of s.visitors || []) {
      const c = await as("visitor", n + 1, s.id); // s.visitors يبدأ من صفر (visitorFlow يدخل بالحساب v + 1)
      const mine = (await c.query(`users/${c.uid}`, "memberships", { limit: 20 }, { feature: "coverage" })) || [];
      if (mine.some((m) => m.id === s.id)) { v = n; visitor = c; break; }
    }
    if (!visitor) return "لا زائر عضو حاليًا";
    await visitor.call("manageMember", { action: "leave" }, O);
    await visitor.op("booking.create", R("after-leave", v), {}, f("coverage", /غير مسجل|انضم|عضو|معطل أو محذوف/));
    return v;
  });
}

/** بلاغ تقني بمرفقين (صورة، وملف نصي على ثلاثة أجزاء): إنشاء، رفع الأجزاء، إرسال، تنزيل ومطابقة، ثم إغلاقه بحل. */
async function feedbackWithFiles(idx: number) {
  const s = trial.stables[idx];
  const mgr = await as("manager", s.managerN, s.id), R = f("coverage");
  const id = rid(mgr.tag, idx, "cov-feedback-files").replace(/-/g, "_");
  const png = Buffer.from(logoPng(idx + 900, 160), "base64");
  const txt = Buffer.from(Array.from({ length: 30000 }, (_, i) => `سطر تجربة ${i}\n`).join(""), "utf8");
  const CHUNK = 384 * 1024;
  const files = [{ name: "لقطة-الشاشة.png", mime: "image/png", bytes: png }, { name: "سجل-التطبيق.txt", mime: "text/plain", bytes: txt }];
  const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
  await step(`fb:${idx}:create`, () => mgr.call("appFeedback", { action: "create", id, text: "تجربة: بلاغ بمرفقين (صورة وسجل)", version: "0.3.2",
    files: files.map((x) => ({ name: x.name, mime: x.mime, size: x.bytes.length, sha256: sha(x.bytes) })) }, R));
  await step(`fb:${idx}:upload`, async () => {
    for (const [i, x] of files.entries())
      for (let c = 0; c * CHUNK < x.bytes.length; c++)
        await mgr.call("appFeedback", { action: "upload", id, file: i, chunk: c, base64: x.bytes.subarray(c * CHUNK, (c + 1) * CHUNK).toString("base64") }, R);
    return files.map((x) => Math.ceil(x.bytes.length / CHUNK));
  });
  await step(`fb:${idx}:submit`, () => mgr.call("appFeedback", { action: "submit", id }, R));
  await step(`fb:${idx}:late-upload`, () => mgr.call("appFeedback", { action: "upload", id, file: 0, chunk: 0, base64: png.subarray(0, CHUNK).toString("base64") }, f("coverage", /المرسلة|مرسلة/)));
  await step(`fb:${idx}:download`, async () => {
    for (const [i, x] of files.entries()) {
      const got = await mgr.call("appFeedback", { action: "download", id, file: i }, R);
      h.check("coverage", `المرفق ${x.name} ينزل كما رُفع`, sha(Buffer.from(got.base64, "base64")) === sha(x.bytes) && got.name === x.name, `${got.name}`, s.id);
    }
  });
  await step(`fb:${idx}:bad-type`, () => mgr.call("appFeedback", { action: "create", id: id + "_x", text: "ملف تنفيذي", version: "0.3.2",
    files: [{ name: "برنامج.exe", mime: "application/octet-stream", size: 10, sha256: "a".repeat(64) }] }, f("coverage", /نوع المرفق غير مدعوم/)));
  await step(`fb:${idx}:resolve`, () => mgr.call("appFeedback", { action: "status", id, status: "resolved", resolution: "تجربة: تم الحل" }, R));
  await step(`fb:${idx}:platform`, async () => {
    const platform = await h.signIn(account("platform", 1));
    const list = await platform.call("platformAdmin", { action: "reports" }, R);
    h.check("coverage", "البلاغ بمرفقاته يظهر عند مشرف المنصة", list.items.some((x: any) => String(x.text).includes("بلاغ بمرفقين") && String(x.text).includes("مرفقات: 2")), "", s.id);
  });
}

const started = Date.now();
try {
  for (const [idx, del] of [[42, false], [43, false], [45, false], [47, true]] as const) await stable(idx, del);
  await feedbackWithFiles(43);
} catch (e) {
  if (e instanceof FatalError) console.error("توقف:", e.message); else throw e;
} finally {
  save();
  const recs = h.records;
  const bad = recs.filter((r) => r.outcome !== "ok" && r.outcome !== "expected-refusal");
  const lines = [`# تجربة الأوامر الباقية (${targetName}) — ${new Date().toISOString()}`, "",
    `- الطلبات والفحوص: ${recs.length}، غير متوقع: ${bad.length}، المدة ${Math.round((Date.now() - started) / 1000)} ث`, "",
    ...bad.map((r) => `- ✗ ${r.callable} ${r.action} [${r.outcome}] ${r.message?.slice(0, 200) || ""}`),
    "", "## الخطوات", ...Object.entries(done).map(([k, v]) => `- ${k}: ${v === null ? "تم" : JSON.stringify(v).slice(0, 80)}`)];
  writeFileSync(join(dir, `coverage-report.md`), lines.join("\n"));
  console.log(lines.slice(0, 6 + bad.length).join("\n"));
}
