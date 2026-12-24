// إسطبلي (D-134، الحكم 6، البند 6): شهر مفتوح للتعديل يُعدّ مع «أشهر سابقة» مثل المقفل: غير المسدد فيه يبقى في توقع النقد، ولا يُطلب إكمال سجله.
// كان فتح نوفمبر وحده ينقص «مصروفات غير مسددة» من 1,600 إلى 800 ويقول إن نوفمبر ناقص.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { operationalFollowUp } from "../functions/src/follow-up";
import { monthlyOverview } from "../functions/src/monthly-overview";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", TODAY = "2026-12-10";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "osm_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
/** كهرباء 800 كل شهر من نوفمبر بلا سداد، ونوفمبر مقفل. */
function closed() {
  let s = applyCommand(emptyState(), admin, { action: "horse.save", requestId: "barq_horse", data: { name: "برق", status: "private", entryDate: "2026-11-01", feeding: [] } }, "2026-11-01T06:00:00Z");
  s = run(s, "expense.save", { name: "كهرباء", cost: 800, frequency: "monthly", startMonth: NOV, expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [] }, "2026-11-02");
  return run(s, "finance.rollover", {}, "2026-12-01");
}
const reopen = (s: State) => run(s, "finance.reopen", { month: NOV, reason: "فاتورة" }, "2026-12-05");
const forecast = (s: State) => { const f = operationalFollowUp(s, TODAY); return { total: f.forecast.payables.total, prior: f.forecast.payables.priorPeriods, movement: f.forecast.projectedMovement, missing: f.forecast.missingHistoricalPeriods,
  complete: f.forecast.payablesComplete, asks: f.observations.some((x) => x.code === "payable_history_incomplete") }; };

test("البند 6: توقع النقد ونوفمبر مقفل أو مفتوح للتعديل: غير مسدد 1,600 منها 800 عن نوفمبر، ولا نقص في السجل", () => {
  const s = closed(), expected = { total: 1600, prior: 800, movement: -1600, missing: [], complete: true, asks: false };
  assert.deepEqual([forecast(s), forecast(reopen(s))], [expected, expected]);
});
test("البند 6: مصروف متكرر حُذف بعد إقفال نوفمبر يبقى غير مسدد عن نوفمبر، مقفلًا أو مفتوحًا", () => {
  const s = run(closed(), "expense.delete", {}, "2026-12-03", closedExpense()), prior = (x: State) => [forecast(x).prior, forecast(x).total, monthlyOverview(x, DEC, TODAY).oldUnpaid, monthlyOverview(x, DEC, TODAY).currentUnpaid];
  assert.deepEqual([prior(s), prior(reopen(s))], [[800, 800, 800, 0], [800, 800, 800, 0]]);
});
const closedExpense = () => "osm_" + String(seq - 1).padStart(5, "0");
test("البند 6: كشف التشغيل للموظف: شهر مفتوح للتعديل ليس سجلًا ناقصًا، ومعرّفه مع الأشهر المفتوحة وحدها", async (t) => {
  process.env.GCLOUD_PROJECT = "demo-stables"; process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  const { ensureProfile } = await import("../functions/src/index");
  const db = getFirestore(), email = "employee@example.test", uid = "staff", period = { closed: false, reopened: true };
  const doc = (id: string, data: any) => ({ id, data: () => data, get: (key: string) => data[key] });
  const docs: Record<string, any[]> = { expenses: [doc("power", { name: "كهرباء", cost: 800, frequency: "monthly", startMonth: NOV, expenseKind: "operating", horseIds: [] })], financialPeriods: [doc(NOV, period)] };
  const collection = (path: string) => { const at = { path }; return { limit: () => at, select: () => at, orderBy: () => ({ startAfter: () => ({ select: () => at }) }) }; };
  t.mock.method(getAuth(), "getUser", async () => ({ uid, email, emailVerified: true, providerData: [{ providerId: "google.com" }] }));
  t.mock.method(db, "doc", (path: string) => ({ path, collection: (child: string) => collection(path + "/" + child) }));
  t.mock.method(db, "collection", collection);
  t.mock.method(db, "runTransaction", async (fn: any) => fn({ get: async (ref: { path: string }) => ref.path.endsWith("/users/" + uid) ? { exists: true, data: () => ({ email, role: "employee", disabled: false, membershipApproved: true }) }
    : { size: 0, docs: docs[ref.path.split("/").at(-1)!] || [] } }));
  const costs = () => ensureProfile.run({ auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000), email_verified: true, firebase: { sign_in_provider: "google.com" } } }, data: { stableId: "stable-a", view: "employeeLedger", part: "costs" } } as any) as any;
  assert.deepEqual([(await costs()).historyReview, (await costs()).closedMonths, (await costs()).openMonths], [{ month: DEC, needed: false }, [], [NOV]]);
  period.reopened = false;
  assert.equal((await costs()).historyReview.needed, true, "شهر لم يُقفل بعد: ينتظر حفظه");
});
