// إسطبلي (G-02، قرار أمجد ٢١ ديسمبر): شهر فُتح للتصحيح ونُسي «يتقفل لحاله آخر الشهر الجاي مع تنبيه» (تنبيه قبلها بيومين).
// مثال: أكتوبر فُتح 3 نوفمبر = يبقى مفتوحًا حتى 31 ديسمبر، التنبيه من 29 ديسمبر، والإقفال التلقائي أول يناير.
import test from "node:test";
import assert from "node:assert/strict";
import { applyCommand, collections, emptyState, MONTH_AUTO_RECLOSE_EARLY, MONTHLY_SCHEDULER, type Actor, type State } from "../functions/src/domain";
import { expiredReopened, reopenDeadline } from "../functions/src/periods";
import { reopenedCloseAlerts, eligibleAlertRecipient, allowedAlertKinds } from "../functions/src/alerts";
import { pushRecipients } from "../functions/src/push-events";
import { financialSummary } from "../functions/src/finance";
import { serverMessageKey } from "../functions/src/server-messages";
import { notificationFunctions } from "../functions/src/notification-server";

const admin: Actor = { uid: "admin", role: "admin", displayName: "سعد" };
const scheduler: Actor = { uid: MONTHLY_SCHEDULER, role: "admin", displayName: "إقفال تلقائي" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, unknown>, at: string, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: "g02req_" + ++seq }, at.length === 10 ? at + "T09:00:00Z" : at);
const period = (s: State, m: string) => s.financialPeriods.find((p) => p.id === m)!;

/** أكتوبر مقفل تلقائيًا، ثم فتحه مالك الإسطبل 3 نوفمبر وسجّل فاتورة منسية 1,200 بتاريخ 20 أكتوبر، ونسي إقفاله. */
function forgotten(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s.settings = [{ id: "main" }];
  s = run(s, admin, "horse.save", { name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] }, "2026-10-01");
  const bill = (st: State, day: string, incurredAt: string) => run(st, admin, "expense.save", { name: "صيانة مضخة", cost: 1200, frequency: "once",
    allocationScope: "all_active", expenseKind: "operating", chargedTo: "stable", incurredAt }, day);
  s = bill(s, "2026-11-02", "2026-11-02");
  s = run(s, admin, "finance.reopen", { month: "2026-10", reason: "فاتورة منسية" }, "2026-11-03");
  return bill(s, "2026-11-04", "2026-10-20");
}

test("G-02: المهلة حتى نهاية الشهر الذي يلي شهر الفتح، بتوقيت الرياض", () => {
  const s = forgotten();
  assert.equal(reopenDeadline(period(s, "2026-10")), "2026-12-31");
  // فُتح 31 ديسمبر 23:30 بتوقيت الرياض = شهر الفتح ديسمبر، والمهلة 31 يناير.
  assert.equal(reopenDeadline({ id: "2026-10", closed: false, reopened: true, reopenedAt: "2026-12-31T20:30:00.000Z" }), "2027-01-31");
  // وبعد منتصف الليل = شهر الفتح يناير، والمهلة 28 فبراير.
  assert.equal(reopenDeadline({ id: "2026-10", closed: false, reopened: true, reopenedAt: "2026-12-31T21:30:00.000Z" }), "2027-02-28");
  assert.equal(reopenDeadline({ id: "2026-10", closed: true }), "");
  assert.deepEqual(expiredReopened(s.financialPeriods, "2026-12-31"), []);
  assert.deepEqual(expiredReopened(s.financialPeriods, "2027-01-01"), ["2026-10"]);
});

test("G-02: الإقفال التلقائي لا يسبق المهلة، وللمهمة المجدولة وحدها، ويحفظ الأرقام بعد التصحيح ويُسجَّل", () => {
  const s = forgotten();
  const before = period(s, "2026-10").edits[0].before.total;
  assert.throws(() => run(s, scheduler, "finance.reclose", { month: "2026-10", auto: true }, "2026-12-31T20:59:00.000Z"), new RegExp(MONTH_AUTO_RECLOSE_EARLY));
  assert.throws(() => run(s, admin, "finance.reclose", { month: "2026-10", auto: true }, "2027-01-01"), new RegExp(MONTH_AUTO_RECLOSE_EARLY));
  assert.ok(serverMessageKey(MONTH_AUTO_RECLOSE_EARLY));
  // منتصف ليل 1 يناير بتوقيت الرياض.
  const closed = run(s, scheduler, "finance.reclose", { month: "2026-10", auto: true }, "2026-12-31T21:00:00.000Z");
  const p = period(closed, "2026-10");
  assert.equal(p.closed, true);
  assert.equal(p.reopened, false);
  assert.equal(Math.round((p.summary.total - before) * 100), 120000, "الإقفال التلقائي فيه الفاتورة المنسية 1,200");
  assert.equal(financialSummary(closed, "2026-10").total, p.summary.total);
  const edit = p.edits.at(-1);
  assert.deepEqual([edit.kind, edit.auto, edit.by], ["reclose", true, MONTHLY_SCHEDULER]);
  assert.equal(Math.round((edit.after.total - edit.before.total) * 100), 120000);
  // مالك الإسطبل يقفل بيده قبل المهلة كما كان، بدون علامة التلقائي.
  const manual = run(s, admin, "finance.reclose", { month: "2026-10" }, "2026-11-05");
  assert.equal(period(manual, "2026-10").edits.at(-1).auto, undefined);
  assert.deepEqual(expiredReopened(manual.financialPeriods, "2027-01-01"), []);
});

test("G-02: التنبيه قبل الإقفال بيومين، مرة واحدة لكل مهلة، لمالك الإسطبل ونائبه فقط", () => {
  const s = forgotten();
  assert.deepEqual(reopenedCloseAlerts(s.financialPeriods, "2026-12-28"), []);
  const [alert, ...rest] = reopenedCloseAlerts(s.financialPeriods, "2026-12-29");
  assert.equal(rest.length, 0);
  assert.equal(alert.kind, "month_reclose");
  assert.equal(alert.key, "reopen_close_2026-10_2026-12-31");
  assert.match(alert.body, /شهر أكتوبر/);
  assert.match(alert.body, /2026-12-31/);
  assert.match(alert.english!.body, /October 2026/);
  // المفتاح نفسه حتى آخر يوم، فلا يتكرر التنبيه. وبعد المهلة لا تنبيه.
  assert.equal(reopenedCloseAlerts(s.financialPeriods, "2026-12-31")[0].key, alert.key);
  assert.deepEqual(reopenedCloseAlerts(s.financialPeriods, "2027-01-01"), []);
  const member = (role: string) => ({ id: role, role, disabled: false, membershipApproved: true });
  assert.equal(eligibleAlertRecipient(alert, member("admin")), true);
  assert.equal(eligibleAlertRecipient(alert, member("employee")), false);
  assert.equal(eligibleAlertRecipient(alert, member("owner")), false);
  assert.ok(allowedAlertKinds(member("admin")).includes("month_reclose"));
  assert.ok(!allowedAlertKinds(member("employee")).includes("month_reclose"));
  assert.deepEqual(pushRecipients({ kind: "month_reclose", stableId: "s", recipientId: "admin" }, [member("admin"), member("employee")]), ["admin"]);
  assert.deepEqual(pushRecipients({ kind: "month_reclose", stableId: "s", recipientId: "employee" }, [member("admin"), member("employee")]), []);
});

function server(state: State) {
  const sid = "test-stable", base = "stables/" + sid, rows = new Map<string, any>();
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => ({ exists: rows.has(path), data: () => rows.get(path), ref: ref(path) }) });
  function collection(path: string, condition?: { key: string; op: string; value: any }): any {
    const q: any = { orderBy: () => q, limit: () => q, startAfter: () => q, where: (key: string, op: string, value: any) => collection(path, { key, op, value }), get: async () => {
      const match = (row: any) => !condition || (condition.op === "==" ? row[condition.key] === condition.value : condition.op === ">" ? row[condition.key] > condition.value : row[condition.key] < condition.value);
      const docs = [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === path && match(rows.get(p))).map((p) => ({ ...ref(p), ref: ref(p), data: () => rows.get(p) }));
      return { docs, size: docs.length };
    } };
    return q;
  }
  const db: any = { doc: ref, collection, runTransaction: async (fn: any) => {
    const pending = new Map<string, any>(), removed = new Set<string>();
    const result = await fn({ get: (r: any) => r.get(), set: (r: any, v: any) => { pending.set(r.path, v); },
      create: (r: any, v: any) => { assert.ok(!rows.has(r.path) && !pending.has(r.path)); pending.set(r.path, v); }, delete: (r: any) => { removed.add(r.path); } });
    for (const [path, value] of pending) rows.set(path, value);
    for (const path of removed) rows.delete(path);
    return result;
  } };
  rows.set(base, {});
  for (const name of collections) for (const row of state[name] || []) {
    const { id, ...data } = row;
    rows.set(`${base}/${name === "income" ? "incomes" : name}/${id}`, data);
  }
  rows.set(base + "/users/admin", { role: "admin", primary: true, disabled: false, membershipApproved: true, language: "ar" });
  rows.set(base + "/users/deputy", { role: "admin", disabled: false, membershipApproved: true, language: "en" });
  rows.set(base + "/users/staff", { role: "employee", disabled: false, membershipApproved: true, language: "ar" });
  const functions = notificationFunctions(db, "(default)", { region: "us-central1", maxInstances: 1 }, async () => ({}));
  const at = async (now: string, task: any) => {
    const clock = test.mock.timers;
    clock.enable({ apis: ["Date"], now: new Date(now) });
    try { await task.run({ scheduleTime: now }); } finally { clock.reset(); }
  };
  return { rows, base, night: (day: string) => at(new Date(day + "T21:00:00+03:00").toISOString(), functions.remindCollections),
    monthStart: (now: string) => at(now, functions.closeMonthlyReports),
    alerts: (uid: string) => [...rows.keys()].filter((p) => p.startsWith(`${base}/users/${uid}/staffAlerts/`)).map((p) => rows.get(p)).filter((a) => a.kind === "month_reclose") };
}

test("G-02 على الخادم: مهمة المساء تنبّه مرة واحدة قبل يومين، ومهمة أول الشهر تقفل الشهر المنسي", async () => {
  const f = server(forgotten());
  await f.night("2026-12-28");
  assert.equal(f.alerts("admin").length, 0);
  await f.night("2026-12-29");
  await f.night("2026-12-30");
  assert.equal(f.alerts("admin").length, 1, "تنبيه واحد لمالك الإسطبل");
  assert.equal(f.alerts("deputy").length, 1, "وتنبيه واحد لنائبه");
  assert.equal(f.alerts("staff").length, 0, "ولا تنبيه للموظف");
  assert.match(f.alerts("admin")[0].body, /سيُقفل تلقائيًا في نهاية يوم/);
  assert.match(f.alerts("deputy")[0].body, /will close automatically/);
  assert.equal(f.rows.get(f.base + "/financialPeriods/2026-10").closed, false, "لا إقفال قبل نهاية المهلة");
  await f.monthStart("2026-12-31T21:00:00.000Z"); // منتصف ليل 1 يناير بتوقيت الرياض
  const p = f.rows.get(f.base + "/financialPeriods/2026-10");
  assert.equal(p.closed, true);
  assert.equal(p.reopened, false);
  assert.equal(p.edits.at(-1).auto, true);
  // D-141: الإقفال يجدد كشف الموظف في المعاملة نفسها.
  assert.ok(f.rows.get(f.base + "/operationUpdates/ledger")?.costsRevision, "إشارة كشف الموظف");
  const once = JSON.stringify(p);
  await f.monthStart("2026-12-31T21:00:00.000Z");
  assert.equal(JSON.stringify(f.rows.get(f.base + "/financialPeriods/2026-10")), once, "إعادة المهمة لا تغيّر شيئًا");
});

test("G-02 على الخادم: لو فاتت مهمة أول الشهر، مهمة المساء تقفل الشهر المنسي", async () => {
  const f = server(forgotten());
  await f.night("2027-01-02");
  assert.equal(f.rows.get(f.base + "/financialPeriods/2026-10").closed, true);
  assert.equal(f.alerts("admin").length, 0, "لا تنبيه بعد انتهاء المهلة");
  assert.ok(f.rows.get(f.base + "/operationUpdates/ledger")?.costsRevision);
});
