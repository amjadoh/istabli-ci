// إسطبلي (D-134، الحكم 7، البند 8، وD-021): المالك السابق الذي بقي عليه مبلغ يدخل في إشعار «تحصيل مستحقات الملاك اليوم» وفي تذكير المتأخر مثل المالك الحالي.
// كانت الرئيسية تقول 3,000 مستحق اليوم على فهد، ولا إشعار في المساء ولا تذكير بعد التأخر.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collections, emptyState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision } from "../functions/src/accounts";
import { collectionDueAlerts } from "../functions/src/alerts";
import { operationalFollowUp } from "../functions/src/follow-up";
import { notificationFunctions } from "../functions/src/notification-server";
import { storageCollection } from "../functions/src/records";

const H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "opo_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
/** «برق» 3,100 يدفع آخر الشهر، انتقل من فهد إلى سعد 11 ديسمبر و«يبقى» ما قبله على فهد. */
function moved(billingPolicy: string) {
  const terms = { name: "برق", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 3100, billingPolicy, paymentTiming: "end", feeding: [] };
  const s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] } as State, admin, { action: "horse.save", requestId: H, data: { ...terms, ownerId: "fahd" } }, "2026-12-01T06:00:00Z");
  return run(s, "horse.save", { ...terms, ownerId: "saad", ownerTransfer: "keep" }, "2026-12-11", H);
}
const bare = (x: string) => x.replace(/[\u2066-\u2069]/g, "");
const due = (s: State, day: string) => collectionDueAlerts(s, day).map((x) => [x.key, x.ownerKey, x.amount, bare(x.body), bare(x.english!.body)]);

test("البند 8: يوم الاستحقاق إشعار لكل مالك بمبلغه واسمه ومفتاحه، ومجموعها «مستحق اليوم» في مهام اليوم", () => {
  const s = moved("per_day"), day = "2026-12-31";
  assert.deepEqual(due(s, day), [
    [`due_${H}_${day}`, undefined, 2100, "برق · مستحق اليوم 2,100.00 ر.س", "برق · Due today 2,100.00 SAR"],
    [`due_${H}_${day}_fahd`, "fahd", 1000, "برق · المالك السابق فهد · مستحق اليوم 1,000.00 ر.س", "برق · Previous owner فهد · Due today 1,000.00 SAR"]]);
  assert.equal(operationalFollowUp(s, day).collectionTotals.dueToday, 3100);
  // «الشهر كاملًا»: شهر النقل كله على فهد (D-119)، فالإشعار باسمه وحده.
  assert.deepEqual(due(moved("full_month"), day).map((x) => x.slice(1, 3)), [["fahd", 3100]]);
  const paid = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 1000, paidAt: day, method: "cash", payerId: "fahd", expectedRevision: accountRevision(s, s.horses[0]) }, day, H);
  assert.deepEqual(due(paid, day).map((x) => x.slice(1, 3)), [[undefined, 2100]], "سدّد فهد فسقط إشعاره وحده");
});

/** قاعدة صغيرة في الذاكرة للمهمة المجدولة نفسها. */
function stable(s: State) {
  const base = "stables/one", rows = new Map<string, any>([[base, {}]]);
  for (const name of collections) for (const { id, ...row } of s[name]) rows.set(`${base}/${storageCollection(name)}/${id}`, row);
  rows.set(base + "/users/boss", { role: "admin", disabled: false, membershipApproved: true, language: "ar" });
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => ({ exists: rows.has(path), data: () => rows.get(path), ref: ref(path) }) });
  const collection = (path: string, where?: [string, string, any]) => { const q: any = { orderBy: () => q, limit: () => q, startAfter: () => q, where: (...x: [string, string, any]) => collection(path, x), get: async () => {
    const docs = [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === path && (!where || (where[1] === ">" ? rows.get(p)[where[0]] > where[2] : where[1] === "==" ? rows.get(p)[where[0]] === where[2] : rows.get(p)[where[0]] < where[2])))
      .map((p) => ({ ...ref(p), ref: ref(p), data: () => rows.get(p) }));
    return { docs, size: docs.length, empty: !docs.length };
  } }; return q; };
  const db: any = { doc: ref, collection, runTransaction: async (fn: any) => fn({ get: (r: any) => r.get(), delete: (r: any) => rows.delete(r.path), set: (r: any, v: any) => rows.set(r.path, v), create: (r: any, v: any) => { assert.ok(!rows.has(r.path)); rows.set(r.path, v); } }) };
  const task = notificationFunctions(db, "(default)", { region: "us-central1", maxInstances: 1 }, async () => ({})).remindCollections;
  return async (day: string) => {
    mock.timers.enable({ apis: ["Date"], now: new Date(day + "T21:00:00+03:00") });
    try { await task.run({ scheduleTime: new Date().toISOString() } as any); } finally { mock.timers.reset(); }
    return { alerts: [...rows].filter(([p]) => p.includes("/users/boss/staffAlerts/")).map(([, x]) => [x.ownerKey, x.amount]), reminded: [...rows.values()].filter((x) => x.event?.kind === "arrears").map((x) => x.event.ownerId) };
  };
}
test("البند 8: مهمة 9 مساءً: إشعار المستحق 31 ديسمبر لكل مالك مرة واحدة، وتذكير المتأخر بعده لفهد وسعد، ولا تكرار في الأسبوع نفسه", async () => {
  const night = stable(moved("per_day"));
  const first = { alerts: [[undefined, 2100], ["fahd", 1000]], reminded: [] as string[] };
  assert.deepEqual(await night("2026-12-31"), first);
  assert.deepEqual(await night("2026-12-31"), first, "إعادة المهمة لا تكرر");
  const next = await night("2027-01-01");
  assert.deepEqual([next.alerts, [...next.reminded].sort()], [first.alerts, ["fahd", "saad"]]);
  assert.equal((await night("2027-01-05")).reminded.length, 2);
});
test("البند 8: إشعار المالك السابق يفتح كشفه هو", () => {
  assert.match(readFileSync("src/App.tsx", "utf8"), /collect\(horse,\{owner:target\.ownerKey\}\)/);
  assert.match(readFileSync("src/notifications.tsx", "utf8"), /ownerKey: alert\.ownerKey,/);
});
