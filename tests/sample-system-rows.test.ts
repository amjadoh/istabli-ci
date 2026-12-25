// إسطبلي: إسطبل أُنشئ من الواجهة فيه سجلات نظام قبل أي سجل للمستخدم (الإعدادات، وفترة الشهر الجاري التي
// تفتحها صيانة فتح التطبيق finance.rollover، وسند تلك الصيانة). التعبئة التجريبية كانت ترفضه برسالة
// «توجد سجلات سابقة تتداخل مع فترة العرض»، لأنها تكتب فوق فترة الشهر الجاري. هنا: التعبئة تنجح بمرحلتيها
// وتطابق تعبئة إسطبل جديد تماماً، والمسح يعيد سجلات النظام كما كانت حرفياً ولا يحذف شيئاً منها.
import { monthState } from "../functions/src/month-state";
import { horseAccount } from "../functions/src/accounts";
import test from "node:test";
import assert from "node:assert/strict";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { applyCommand, collections, emptyState, type Actor, type State } from "../functions/src/domain";
import { normalizeRecord, storageCollection } from "../functions/src/records";
import { operationalFollowUp } from "../functions/src/follow-up";
import { blankPeriod, editedSampleKeys, sampleDataFunction } from "../functions/src/sample-data";
import { fillState } from "../functions/src/sample-journal";
import { requiresStartupMaintenance } from "../src/startup-data";
import { memoryStore } from "./sample-transaction-store";

const base = "stables/stable-ui/";
const member = { uid: "boss", role: "admin", primary: true, disabled: false, membershipApproved: true, email: "boss@example.invalid", displayName: "Boss", createdAt: "2026-10-15T08:00:00.000Z" };
const actor = { ...member } as Actor;
const stamp = (iso: string) => Timestamp.fromDate(new Date(iso));

type Store = ReturnType<typeof memoryStore>;
/** حالة الإسطبل كما يقرؤها الخادم من الوثائق المخزَّنة. */
function stateOf(db: Store): State {
  const state = emptyState();
  for (const [path, data] of db.rows) {
    if (!path.startsWith(base)) continue;
    const [folder, id, more] = path.slice(base.length).split("/");
    const name = collections.find((c) => storageCollection(c) === folder);
    if (name && id && !more) state[name].push(normalizeRecord(name, id, data));
  }
  return state;
}
/** أمر من التطبيق كما يحفظه operate: الصفوف المتغيرة تُكتب بطوابع زمنية، والسجلات التجريبية التي غيّرها تُعلَّم. */
function operate(db: Store, action: string, requestId: string, data: Record<string, unknown>, instant: string, id?: string, by: Actor = actor) {
  const before = stateOf(db), after = applyCommand(structuredClone(before), by, { action, requestId, data, ...(id ? { id } : {}) } as any, instant);
  const changed: string[] = [];
  for (const name of collections) {
    const old = new Map(before[name].map((row) => [row.id, row]));
    for (const row of after[name]) {
      if (JSON.stringify(old.get(row.id)) === JSON.stringify(row)) continue;
      const { id, ...value } = row;
      for (const field of ["createdAt", "updatedAt", "collectedAt"]) if (typeof value[field] === "string") value[field] = stamp(value[field]);
      db.rows.set(base + storageCollection(name) + "/" + id, value);
      changed.push(name + "/" + id);
    }
  }
  // المهام المجدولة تكتب مباشرة بلا operate، فلا تعلّم شيئاً؛ أوامر التطبيق تمر بـeditedSampleKeys مع اسم الأمر.
  const record = db.rows.get(base + "sampleData/state");
  if (record && by === actor) record.edited = [...(record.edited || []), ...editedSampleKeys(record, requestId, changed, action)];
  return changed;
}
/** مهمة إغلاق الشهر المجدولة (closeMonthlyReports): تحفظ تقرير الشهر السابق باسمها هي. */
const monthlyScheduler = { uid: "monthly-scheduler", role: "admin", displayName: "إغلاق الشهر" } as Actor;
const untracked = (db: Store, keys: string[]) => {
  const created = new Set((db.rows.get(base + "sampleData/state")!.created as { c: string; id: string }[]).map((row) => row.c + "/" + row.id));
  return keys.filter((key) => !created.has(key)).sort();
};
/** إسطبل كما تتركه الواجهة: createStable (الإعدادات والعضوية والشعار ومسودة الصفحة) ثم صيانة فتح التطبيق. */
function uiStable(createdAt: string, opened: string[]) {
  const db = memoryStore();
  db.rows.set(base + "users/boss", member);
  db.rows.set(base + "settings/main", { stableName: "إسطبل التجربة", city: "بريدة", district: "", updatedAt: stamp(createdAt) });
  db.rows.set(base + "files/logo", { contentType: "image/png", size: 3, version: 1, updatedBy: "boss", updatedAt: createdAt });
  db.rows.set(base + "page/state", { options: { description: "إيواء وتدريب", mapUrl: "" } });
  opened.forEach((instant, i) => operate(db, "finance.rollover", "startup-" + i + "-0000", {}, instant));
  const identity = { email: member.email, emailVerified: true, linkedProviders: ["google.com"], signInProvider: "google.com" };
  const handler = sampleDataFunction(db as unknown as Firestore, {}, async () => ({ identity }));
  const call = (action: string, generation?: number) => handler.run({ data: { action, stableId: "stable-ui", generation }, auth: { uid: "boss" } } as any) as Promise<any>;
  return { db, call };
}
/** نسخة عميقة تحفظ الطوابع الزمنية كما هي (لا تتغير)، للمقارنة الحرفية بعد المسح. */
const copy = (value: any): any => value instanceof Timestamp ? value
  : Array.isArray(value) ? value.map(copy)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)])) : value;
const snapshot = (db: Store) => new Map<string, any>([...db.rows].map(([path, data]) => [path, copy(data)]));
const same = (db: Store, expected: Map<string, any>) => { for (const [path, value] of expected) assert.deepStrictEqual(db.rows.get(path), value, path); };

const now = "2026-11-30T09:00:00Z";
for (const [title, createdAt, opened, systemPeriods] of [
  ["أُنشئ اليوم وفُتح التطبيق", now, [now], ["2026-11"]],
  ["أُنشئ الشهر الماضي وفُتح كل شهر", "2026-10-15T08:00:00Z", ["2026-10-15T08:00:00Z", "2026-11-02T08:00:00Z", now], ["2026-10", "2026-11"]],
] as const) {
  test("إسطبلي: إسطبل من الواجهة بسجلات النظام وحدها يُعبأ ثم يعود كما كان · " + title, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
    const { db, call } = uiStable(createdAt, [...opened]);
    const before = snapshot(db);
    // سجلات النظام التي تصطدم بها التعبئة: فترات فارغة فتحتها الصيانة (والمغلق منها أغلقته الصيانة أيضاً).
    assert.deepEqual([...before.keys()].filter((path) => path.startsWith(base + "financialPeriods/")).map((path) => path.split("/").at(-1)).sort(), systemPeriods);
    assert.ok(stateOf(db).financialPeriods.every(blankPeriod));
    assert.ok(before.get(base + "financialPeriods/2026-11").createdAt instanceof Timestamp);
    assert.equal("sampleData" in before.get(base + "settings/main"), false);

    // تعبئة توقفت بعد مرحلتها الأولى ثم مُسحت: سجلات النظام كما هي حرفياً، ومنها الإعدادات بلا حقل علامة الشريط.
    await call("prepare");
    same(db, before);
    await call("clear");
    same(db, before);
    assert.equal([...db.rows.keys()].some((path) => path.startsWith(base + "inventoryTransactions/")), false);

    const ready = await call("prepare");
    assert.equal(ready.pending, true);
    const first = db.counts.at(-1)!;
    // المرحلة الأولى لا تلمس سجلات النظام: حركات التغذية ووثيقة الحالة فقط.
    same(db, before);
    const filled = await call("finish", ready.generation);
    const second = db.counts.at(-1)!;
    assert.equal(filled.active, true);
    assert.ok(first > 1 && first <= 350 && second > 1 && second <= 350, first + "+" + second);
    assert.equal(filled.writes, first + second);

    // النتيجة هي نفسها تعبئة إسطبل جديد تماماً: الفترات الثلاث وأساسها، ولا ملاحظة «بيانات تحتاج مراجعة» لتكلفة الخيل.
    const state = stateOf(db), day = now.slice(0, 10);
    const pristine = fillState(emptyState(), actor, ready.generation, now, "stable-ui", "ar");
    assert.deepEqual(state.financialPeriods.map((p) => p.id).sort(), ["2026-09", "2026-10", "2026-11"]);
    const json = (value: unknown) => JSON.parse(JSON.stringify(value));
    for (const period of pristine.financialPeriods)
      assert.deepEqual(json(state.financialPeriods.find((p) => p.id === period.id)), json(period), period.id);
    assert.equal(state.horses.length, 6);
    assert.deepEqual(operationalFollowUp(state, day).observations.filter((o) => o.code === "horse_cost_incomplete"), []);
    assert.deepEqual(operationalFollowUp(state, day).observations, []);
    assert.equal(db.rows.get(base + "settings/main")!.sampleData, true);
    // ما كُتب فوقه محفوظ بأصله في وثيقة الحالة (للخادم وحده).
    assert.deepEqual(db.rows.get(base + "sampleData/state")!.replaced.map((r: { id: string }) => r.id).sort(), systemPeriods);

    // بعد التعبئة لا يحتاج فتح التطبيق في اليوم نفسه صيانة جديدة، فلا يُرسل أمر يعلّم سجلاً كأن المستخدم عدّله.
    assert.equal(requiresStartupMaintenance(state, day), false);

    const cleared = await call("clear");
    assert.deepEqual([cleared.removed, cleared.kept], [filled.created, 0]);
    // سجلات النظام عادت كما كانت حرفياً (الطوابع الزمنية بنوعها، والإعدادات بلا حقل علامة الشريط)، ولم يُحذف منها شيء.
    same(db, before);
    // الجديد وثيقتان للخادم: حالة البيانات التجريبية، وعلامة تحديث الدفاتر (تتقدم عمداً لتعيد الشاشات المفتوحة القراءة).
    assert.deepEqual([...db.rows.keys()].filter((path) => !before.has(path)).sort(), [base + "operationUpdates/ledger", base + "sampleData/state"]);
    assert.deepEqual(db.rows.get(base + "sampleData/state")!.created, []);
    assert.equal(db.rows.get(base + "sampleData/state")!.replaced, undefined);
    // والإسطبل يقبل تعبئة ثانية ومسحاً ثانياً بالنتيجة نفسها.
    assert.equal((await call("fill")).active, true);
    assert.equal((await call("clear")).kept, 0);
    same(db, before);
  });
}

// إسطبلي: صيانة الفتح التلقائية (finance.rollover) والمهام المجدولة تغيّر السجلات التجريبية في الأيام التالية للتعبئة
// (خدمات مجدولة على الخيل، استهلاك التغذية، إغلاق شهر وفتح شهر، تقرير الشهر). ليست تعديلاً من المستخدم: المسح بعدها
// يحذف كل ما أنشأته التعبئة وما بُني عليه، ويعيد سجلات النظام كما كانت قبل التعبئة.
for (const [title, start, next] of [
  ["يوم تالٍ في الشهر نفسه", "2026-11-14T09:00:00Z", "2026-11-15T09:00:00Z"],
  ["انقلاب الشهر", "2026-11-30T09:00:00Z", "2026-12-01T09:00:00Z"],
] as const) {
  test("إسطبلي: تعبئة ثم صيانة تلقائية بعد " + title + " ثم مسح: لا يبقى سجل تجريبي وتعود سجلات النظام", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date(start) });
    const { db, call } = uiStable(start, [start]);
    const before = snapshot(db), month = start.slice(0, 7), turned = next.slice(0, 7) !== month;
    const filled = await call("fill");
    t.mock.timers.tick(Date.parse(next) - Date.parse(start));
    // فتح التطبيق في اليوم التالي يرسل finance.rollover: يغيّر خيلاً وتغذية وفترة الشهر، ويفتح شهراً جديداً عند انقلابه.
    const changed = operate(db, "finance.rollover", "startup-next-day", {}, next);
    assert.ok(changed.some((key) => key.startsWith("horses/sample-")) && changed.includes("financialPeriods/" + month), changed.join(" "));
    assert.deepEqual(db.rows.get(base + "sampleData/state")!.edited, [], "الصيانة لا تعلّم سجلاً كأن المستخدم عدّله");
    const extra = untracked(db, changed);
    assert.equal(extra.includes("financialPeriods/" + next.slice(0, 7)), turned);
    assert.ok(extra.some((key) => key.startsWith("inventoryTransactions/feeding_")));
    // وعند انقلاب الشهر تحفظ المهمة المجدولة تقرير الشهر السابق من البيانات التجريبية.
    if (turned) assert.deepEqual(untracked(db, operate(db, "finance.snapshot", "close-month-" + month, { month }, next, undefined, monthlyScheduler)),
      ["activities/close-month-" + month, "financialPeriods/" + next.slice(0, 7), "financialReports/" + month]);
    const cleared = await call("clear");
    assert.equal(cleared.kept, 0);
    assert.equal(cleared.removed, filled.created + extra.filter((key) => !key.startsWith("activities/")).length + (turned ? 1 : 0));
    // سجلات النظام كما كانت قبل التعبئة حرفياً، ولا يبقى غير سندات الصيانة ووثيقتي الخادم.
    same(db, before);
    assert.deepEqual([...db.rows.keys()].filter((path) => !before.has(path)).sort(), [
      ...(turned ? [base + "activities/close-month-" + month] : []), base + "activities/startup-next-day",
      base + "operationUpdates/ledger", base + "sampleData/state"]);
    assert.equal(JSON.stringify([...db.rows]).includes("sample-1-"), false, "لا أثر لسجل تجريبي");
    // الفتح التالي للتطبيق يكمل صيانته على إسطبل فارغ، ثم يقبل الإسطبل تعبئة جديدة.
    operate(db, "finance.rollover", "startup-after-clear", {}, next);
    assert.ok(stateOf(db).financialPeriods.every(blankPeriod));
    assert.deepEqual(stateOf(db).financialPeriods.filter((period) => !period.closed).map((period) => period.id), [next.slice(0, 7)]);
    assert.equal((await call("fill")).active, true);
  });
}

test("إسطبلي: تعبئة ثم تعديل المستخدم لخيل ثم صيانة تلقائية بعد انقلاب الشهر ثم مسح: يبقى الخيل المعدَّل وما يعتمد عليه فقط", async (t) => {
  const next = "2026-12-01T09:00:00Z";
  t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const { db, call } = uiStable(now, [now]);
  await call("fill");
  const horse = stateOf(db).horses.find((row) => row.id.endsWith("-horse-ghaith"))!;
  operate(db, "horse.save", "user-edit-ghaith", { name: "غيث الحقيقي", ownerId: horse.ownerId, status: horse.status, boardingFee: 1400,
    entryDate: horse.entryDate, dueDate: horse.dueDate, feeding: horse.feeding, notes: "" }, now, horse.id);
  const flagged = [...db.rows.get(base + "sampleData/state")!.edited];
  assert.ok(flagged.includes("horses/" + horse.id), flagged.join(" "));
  t.mock.timers.tick(Date.parse(next) - Date.parse(now));
  const changed = operate(db, "finance.rollover", "startup-next-day", {}, next);
  // الصيانة غيّرت خيلاً أخرى أيضاً (خدمة مجدولة)، ولم تعلّم شيئاً جديداً: المعلَّم هو ما عدّله المستخدم وحده.
  assert.ok(changed.includes("horses/sample-1-horse-wadha"), changed.join(" "));
  assert.deepEqual(db.rows.get(base + "sampleData/state")!.edited, flagged);
  const cleared = await call("clear");
  assert.ok(cleared.kept >= 1, JSON.stringify(cleared));
  const kept = stateOf(db), stays = kept.horses.find((row) => row.id === horse.id)!;
  assert.deepEqual(kept.horses.map((row) => row.id), [horse.id]);
  assert.equal(stays.name, "غيث الحقيقي");
  assert.deepEqual(kept.owners.map((row) => row.id), [stays.ownerId]);
  assert.deepEqual(kept.mealTypes.map((row) => row.id).sort(), stays.feeding.map((f: { mealTypeId: string }) => f.mealTypeId).sort());
  assert.deepEqual(kept.services.map((row) => row.id), ["sample-1-svc-exercise"]);
  assert.equal(kept.bookings.length, 0);
  // فترة الشهر الجديد فيها الخيل الباقي، فلا تُمس.
  assert.ok(kept.financialPeriods.some((period) => period.id === "2026-12" && period.basis.horses.some((row: { id: string }) => row.id === horse.id)));
});

test("إسطبلي: فترة غيّرها أمر من المستخدم بعد التعبئة (عدّل خيلاً تجريبياً) لا تُحذف ولا يُستبدل بها الأصل عند المسح", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const { db, call } = uiStable(now, [now]);
  await call("fill");
  const horse = stateOf(db).horses.find((row) => row.id.endsWith("-horse-ghaith"))!;
  const changed = operate(db, "horse.save", "user-edit-ghaith", { name: "غيث الحقيقي", ownerId: horse.ownerId, status: horse.status, boardingFee: 1400,
    entryDate: horse.entryDate, dueDate: horse.dueDate, feeding: horse.feeding, notes: "" }, now, horse.id);
  assert.ok(changed.includes("horses/" + horse.id) && changed.includes("financialPeriods/2026-11"), changed.join(" "));
  const path = base + "financialPeriods/2026-11", touched = copy(db.rows.get(path));
  const cleared = await call("clear");
  assert.ok(cleared.kept > 1, JSON.stringify(cleared));
  // وسجل خدمات الخيل الممسوح ينتقل إلى اللقطة الباقية (D-140)؛ وما عداه كما هو.
  const after = copy(db.rows.get(path));
  assert.ok(after.basis.horses.some((h: { serviceCharges?: unknown[] }) => h.serviceCharges?.length));
  for (const h of after.basis.horses) delete h.serviceCharges;
  assert.deepStrictEqual(after, touched);
  assert.equal(db.rows.get(base + "horses/" + horse.id)!.name, "غيث الحقيقي");
  assert.deepEqual([...db.rows.keys()].filter((key) => key.startsWith(base + "horses/")), [base + "horses/" + horse.id]);
});

test("إسطبلي: فترة فيها سجل للمستخدم ليست سجل نظام؛ التعبئة تُرفض بالرسالة نفسها ولا يُكتب شيء", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const { db, call } = uiStable(now, [now]);
  // مصروف حقيقي سجّله مالك الإسطبل قبل التعبئة: يدخل أساس فترة الشهر الجاري.
  operate(db, "expense.save", "real-expense-1", { name: "إيجار", cost: 900, frequency: "monthly", startMonth: "2026-11" }, now);
  assert.equal(stateOf(db).financialPeriods.some(blankPeriod), false);
  const before = snapshot(db);
  await assert.rejects(call("prepare"), /توجد سجلات سابقة تتداخل مع فترة العرض؛ اختر إسطبلًا فارغًا/);
  await assert.rejects(call("fill"), /توجد سجلات سابقة تتداخل مع فترة العرض/);
  assert.deepEqual([...db.rows.keys()], [...before.keys()]);
  same(db, before);
  // والحارس القديم باقٍ: إسطبل فيه خيل لا يُعبأ.
  db.rows.set(base + "horses/real", { name: "حقيقي" });
  await assert.rejects(call("prepare"), /في الإسطبل خيل مسجلة/);
});

test("إسطبلي (D-140): مصروف حقيقي في شهر أُقفل على البيانات التجريبية، ثم المسح: أرقام الشهر المقفل كما كانت", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const { db, call } = uiStable(now, [now]), ready = await call("prepare");
  await call("finish", ready.generation);
  const daily = (from: number, to: number) => { for (let d = from; d <= to; d++) operate(db, "finance.rollover", "startup-day-" + d, {}, `2026-12-${String(d).padStart(2, "0")}T09:00:00Z`); };
  daily(1, 5);
  operate(db, "expense.save", "real-expense-0001", { name: "كهرباء", cost: 50, frequency: "once", allocationScope: "all_active", horseIds: [], expenseKind: "operating", chargedTo: "stable", incurredAt: "2026-12-05" }, "2026-12-05T09:00:00Z");
  daily(6, 31);
  operate(db, "finance.rollover", "startup-january", {}, "2027-01-01T09:00:00Z");
  const december = () => { const s = stateOf(db), m = monthState(s, "2026-12"); return m.horses.map((h) => [h.id, (h.serviceCharges || []).length, horseAccount(m, h, "2026-12-31").outstanding]); };
  const before = december();
  assert.ok(before.some(([, n]) => Number(n) > 0), "في الشهر المقفل خيل تجريبي بسجل خدمات");
  await call("clear");
  assert.equal(stateOf(db).horses.length, 0);
  assert.deepEqual(december(), before);
});
