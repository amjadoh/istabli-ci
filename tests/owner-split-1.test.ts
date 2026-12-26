// إسطبلي (T-153، الدفعة 1، P-008 وP-090 وP-013): سبعة أعطال في خصوصية المالك السابق وحقه. كل اختبار يطيح على الكود قبل الإصلاح.
// المثال: خيل «نجمة» لفهد، انتقل إلى سعد يوم 15 ديسمبر الساعة 12 ظهرًا بتوقيت الرياض (09:00Z)، وبعده إلى ناصر في بعض الحالات.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { bookingEvent, bookingTransition, pushRecipients } from "../functions/src/push-events";
import { pushFunctions, queueAppointment } from "../functions/src/push-server";
import { memberOwnerLink } from "../functions/src/owners";
import { transferredAccountId } from "../functions/src/owner-transfer";
import { ownerLinkOptions } from "../src/stable-fields";
import { bookingPolicy } from "../functions/src/services";
import { PEOPLE, SID, permissionServer } from "./permission-server";

const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const eye = (id: string, role: "owner" | "viewer" = "owner"): Actor => ({ uid: "u_" + id, role, displayName: id, ownerRecordId: id });
const people = ["fahd:فهد", "saad:سعد", "nasser:ناصر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] }));
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) =>
  applyCommand(s, who, { action, id, requestId: `split1_req_${++n}`, data }, now.length === 10 ? now + "T09:00:00Z" : now);
const form = (ownerId: string, extra: object = {}) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0,
  billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra });
const base = (extra: object = {}): State => applyCommand({ ...emptyState(), owners: people as any } as State, admin,
  { action: "horse.save", requestId: H, data: form("fahd", extra) }, "2026-12-01T06:00:00Z");
const move = (s: State, ownerId: string, now: string, ownerTransfer?: string) =>
  run(s, "horse.save", { ...form(ownerId, { billingPolicy: s.horses[0].billingPolicy, boardingFee: s.horses[0].boardingFee, dueDate: s.horses[0].dueDate }), ...(ownerTransfer ? { ownerTransfer } : {}) }, now, H);
const pay = (s: State, amount: number, day: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, day, H);
const owed = (s: State, day: string) => Object.fromEntries(people.map((o) => [o.id, horseAccount(s, s.horses[0], day, undefined, o.id).items.reduce((sum, x) => sum + Math.round(x.amount * 100), 0) / 100]));
const last = (s: State): Row => s.activities.filter((x) => String(x.id).startsWith("split1_req_")).at(-1)!;
const log = (s: State, who: string) => visibleState(s, eye(who)).activities.filter((x) => x.action !== "horse.transfer.account");

/* ---------- 1: إشعار حجز السابق ---------- */
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "16:00", to: "19:00", capacity: 3, policy: { freeHours: 12, noShow: "full", percent: 0 } };
const members = people.flatMap((o) => (["owner", "viewer"] as const).map((role) => ({ id: `${role}_${o.id}`, role, ownerRecordId: o.id, disabled: false, membershipApproved: true }))) as any[];
/** ركوب 200.00 لفهد يوم 5 ديسمبر، وسُجّل «حضر» أو «لم يحضر». */
function ridden(attended: boolean) {
  let s = run(base(), "service.save", RIDE, "2026-12-02", "ride_service");
  const policy = bookingPolicy(s.services[0], 200, "owner").text;
  s = run(s, "booking.create", { who: "owner", horseId: H, serviceId: s.services[0].id, date: "2026-12-05", time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: policy }, "2026-12-03");
  const id = String(s.bookings[0].id);
  return { s: run(s, "booking.attendance", { attended }, "2026-12-05T17:00:00Z", id), id };
}
test("1: إلغاء رسوم «لم يحضر» لفهد بعد نقل «يبقى» يصل فهد ووكيله، لا سعد ولا وكيله", async () => {
  const { s, id } = ridden(false), moved = move(s, "saad", "2026-12-15", "keep");
  assert.equal(moved.bookings[0].ownerId, "fahd");
  const after = run(moved, "booking.fee.waive", { reason: "ظرف فهد الصحي" }, "2026-12-16", id), kind = bookingTransition(moved.bookings[0], after.bookings[0])!;
  assert.equal(kind, "fee_waived");
  assert.deepEqual(pushRecipients(bookingEvent(kind, "st", id, after.bookings[0]), members), ["owner_fahd", "viewer_fahd"]);
  // المشغّل نفسه: خيل الحجز باسم سعد الآن، والصندوق المكتوب لفهد ووكيله وحدهما.
  const rows = new Map<string, any>([[`stables/st/horses/${H}`, after.horses[0]], [`stables/st/bookings/${id}`, after.bookings[0]], ...members.map((m) => [`stables/st/users/${m.id}`, m] as [string, any])]);
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => ({ id: path.split("/").at(-1), ref: ref(path), exists: rows.has(path), data: () => rows.get(path), get: (k: string) => rows.get(path)?.[k] }) });
  const collection = (path: string): any => ({ doc: (key: string) => ref(path + "/" + key), where: (f: string, _op: string, v: any) => ({ get: async () => ({
    docs: await Promise.all([...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === path && rows.get(p)[f] === v).map((p) => ref(p).get())) }) }) });
  const db: any = { doc: ref, collection, runTransaction: (fn: any) => fn({ get: (r: any) => r.get(), create: (r: any, v: any) => rows.set(r.path, v), update: (r: any, v: any) => rows.set(r.path, { ...rows.get(r.path), ...v }) }) };
  const push = pushFunctions(db, { region: "us-central1", maxInstances: 1 }, "(default)", async () => ({}), async () => {});
  await (push.bookingPush as any).run({ id: "ev", time: new Date().toISOString(), params: { sid: "st", id }, data: { before: { data: () => moved.bookings[0] }, after: { data: () => after.bookings[0], ref: ref(`stables/st/bookings/${id}`) } } });
  assert.deepEqual([...rows.keys()].filter((p) => p.includes("/staffAlerts/")).map((p) => p.split("/")[3]).sort(), ["owner_fahd", "viewer_fahd"]);
});
test("1: رسوم حجز فهد صارت على سعد («ينتقل»): إلغاؤها بلا إشعار لفهد ولا سعد، والحجز باسم فهد", () => {
  const { s, id } = ridden(false), moved = move(s, "saad", "2026-12-15", "move");
  const after = run(moved, "booking.fee.waive", { reason: "ظرف" }, "2026-12-16", id);
  assert.deepEqual([after.bookings[0].ownerId, bookingTransition(moved.bookings[0], after.bookings[0])], ["fahd", undefined]);
});
test("1: تذكير حُفظ وقت فهد ثم انتقل الحجز لسعد قبل الإرسال: يصل جهاز سعد ووكيله، لا فهد", async () => {
  const start = new Date(Date.now() + 3600000 + 3 * 3600000).toISOString(), b = { who: "owner", ownerId: "fahd", horseId: H, horseName: "نجمة", serviceName: "ركوب", status: "confirmed", date: start.slice(0, 10), time: start.slice(11, 16) };
  const rows = new Map<string, any>([["stables/st/bookings/b", b], ...members.flatMap((m) => [[`stables/st/users/${m.id}`, m], [`pushDevices/${m.id}`, { userId: m.id, token: "device_" + m.id, lastSeenAt: Date.now(), expiresAt: Date.now() + 86400000 }]] as [string, any][])]);
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), update: async (v: any) => void rows.set(path, { ...rows.get(path), ...v }), get: async () => ({ id: path.split("/").at(-1), ref: ref(path), exists: rows.has(path), data: () => rows.get(path), get: (k: string) => rows.get(path)?.[k] }) });
  const collection = (path: string): any => ({ doc: (key: string) => ref(path + "/" + key), where: (f: string, _op: string, v: any) => ({ get: async () => ({
    docs: await Promise.all([...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === path && rows.get(p)[f] === v).map((p) => ref(p).get())) }) }) });
  const db: any = { doc: ref, collection, runTransaction: (fn: any) => fn({ get: (r: any) => r.get(), create: (r: any, v: any) => rows.set(r.path, v), update: (r: any, v: any) => r.update(v), delete: (r: any) => rows.delete(r.path) }) };
  const sent: string[] = [], push = pushFunctions(db, { region: "us-central1", maxInstances: 1 }, "(default)", async () => ({}), async (token) => void sent.push(token));
  await queueAppointment(db, "st", ref("stables/st/bookings/b"));
  const reminder = [...rows.keys()].find((k) => k.includes("/pushReminders/"))!;
  rows.set("stables/st/bookings/b", { ...b, ownerId: "saad", ownerChangedAt: new Date().toISOString() });
  await (push.reminderPush as any).run({ params: { sid: "st", id: "r" }, data: await ref(reminder).get() });
  assert.deepEqual(sent.sort(), ["device_owner_saad", "device_viewer_saad"]);
});

/* ---------- 2: زائر مربوط بسجل مالك ---------- */
test("2: «زائر» يفك الربط دائمًا، والقائمة لا تعرض له سجلات", () => {
  assert.deepEqual(memberOwnerLink({ role: "owner", ownerRecordId: "fahd" }, "visitor", undefined), { ownerId: "", clear: true });
  assert.deepEqual(memberOwnerLink({ role: "visitor", ownerRecordId: "fahd" }, "visitor", "fahd"), { ownerId: "", clear: true }, "زائر بقي مربوطًا من قبل: أي حفظ يفكه");
  assert.deepEqual(memberOwnerLink({ role: "visitor" }, "owner", "saad"), { ownerId: "saad", clear: false });
  assert.deepEqual(ownerLinkOptions(people, "visitor", "u").map(([id]) => id), [""]);
  assert.deepEqual(ownerLinkOptions(people, "owner", "u").map(([id]) => id), ["", "fahd", "saad", "nasser"]);
  // إشعار عرض الإيواء لصاحب السجل ووكيله، لا لزائر بقي مربوطًا به؛ وطلب الزائر بحسابه يصله كما كان.
  const guest = { id: "guest", role: "visitor", ownerRecordId: "fahd", disabled: false, membershipApproved: true } as any, offer = (ownerId: string) => ({ kind: "boarding_offer", stableId: "st", ownerId }) as const;
  assert.deepEqual([pushRecipients(offer("fahd"), [...members, guest]), pushRecipients(offer("guest"), [...members, guest])], [["owner_fahd", "viewer_fahd"], ["guest"]]);
});
test("2: الخادم: مالك صار زائرًا ينفك سجله، وربط زائر بسجل يُرفض، وزائر مربوط من قبل لا يعمل بسجل المالك", async (t) => {
  const s = await permissionServer(t as any), state = base();
  state.owners = [{ id: "o1", displayName: "فهد", linkedUserId: "owner" }, { id: "o2", displayName: "سعد" }] as any; state.horses = [];
  state.registrationRequests = [{ id: "old_request", ownerId: "o1", horseName: "ريم", status: "pending", requestType: "boarding", createdAt: "2026-12-01T09:00:00Z" }] as any;
  s.load(state);
  const member = (id: string) => s.rows.get(`stables/${SID}/users/${id}`)!, update = (id: string, data: object) => s.call("primary", "manageMember", { action: "update", id, data });
  await update("owner", { role: "visitor", displayName: "فهد", ownerRecordId: "o1" });
  assert.deepEqual([member("owner").role, member("owner").ownerRecordId, s.rows.get(`stables/${SID}/owners/o1`)!.linkedUserId], ["visitor", undefined, ""]);
  await assert.rejects(update("visitor", { role: "visitor", displayName: PEOPLE.visitor.name, ownerRecordId: "o1" }), /حساب الزائر لا يُربط بسجل مالك/);
  assert.equal(member("visitor").ownerRecordId, undefined);
  member("visitor").ownerRecordId = "o1";                             // ربط بقي من نسخة سابقة
  await assert.rejects(s.operate("visitor", "request.withdraw", {}, "old_request"), "لا يسحب طلب فهد");
  assert.equal(s.read().registrationRequests[0].status, "pending");
});
test("2 و7: القواعد: طلبات الزائر بحسابه، و«meals» و«feedingLogs» للإدارة والموظف", () => {
  const rules = readFileSync("firestore.rules", "utf8"), block = (name: string) => rules.slice(rules.indexOf(`match /${name}/{`)).split("allow write")[0];
  const requests = block("registrationRequests");
  assert.equal((requests.match(/isVisitor\(sid\) && resource\.data\.ownerId == request\.auth\.uid/g) || []).length, 2);
  assert.equal((requests.match(/\(isOwner\(sid\) \|\| isViewer\(sid\)\) && resource\.data\.ownerId == ownerRecordId\(sid\)/g) || []).length, 2);
  assert.doesNotMatch(requests, /isSignedIn/);
  for (const name of ["horses/{horseId}/meals", "feedingLogs"]) assert.match(block(name), /allow read: if isEmployee\(sid\);\s*$/, name);
  // التطبيق يستعلم للزائر بحسابه، فلا ترفضه القاعدة ولو بقي على وثيقته ربط قديم.
  assert.match(readFileSync("src/service.ts", "utf8"), /ownerRecordId: profile\.role === "visitor" \? undefined : profile\.ownerRecordId,/);
});

/* ---------- 3: سطر السجل لصاحب المبلغ ---------- */
const HOOF = { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 115 };
function shod(day = "2026-12-05") {
  const s = run(base(), "service.save", HOOF, "2026-12-02", "hoof_service"), id = String(s.services[0].id);
  return run(s, "service.record", { serviceId: id, horseId: H, date: day, quantity: 1, expectedUnitPrice: 115 }, day);
}
const cancel = (s: State, day: string) => run(s, "service.record.cancel", { chargeId: s.horses[0].serviceCharges.find((c: Row) => c.source === "record").id, reason: "سبب" }, day, H);
test("3: إلغاء خدمة على فهد 115.00 بعد النقل يُكتب في سجله، لا في سجل سعد", () => {
  const kept = move(shod(), "saad", "2026-12-15", "keep"), paid = move(pay(shod(), 115, "2026-12-10"), "saad", "2026-12-15", "keep"), paidMoved = move(pay(shod(), 115, "2026-12-10"), "saad", "2026-12-15", "move");
  for (const s of [kept, paid, paidMoved]) {
    assert.deepEqual(owed(s, "2026-12-15"), { fahd: 115, saad: 0, nasser: 0 });
    const after = cancel(s, "2026-12-20");
    assert.deepEqual([last(after).ownerId, last(after).amount], ["fahd", 115]);
    assert.deepEqual(log(after, "saad").filter((x) => x.action === "service.record.cancel"), []);
    assert.equal(log(after, "fahd").filter((x) => x.action === "service.record.cancel").length, 1);
  }
  const moved = cancel(move(shod(), "saad", "2026-12-15", "move"), "2026-12-20");
  assert.deepEqual([last(moved).ownerId, last(moved).amount], ["saad", 115], "المبلغ انتقل إليه، فالسطر له");
  const plain = cancel(shod(), "2026-12-20");
  assert.deepEqual([last(plain).ownerId, last(plain).amount], ["fahd", 115], "خيل لم ينتقل: كما كان");
});
test("3: مبلغ مقسوم: باسم المالك الحالي بلا مبلغ؛ ومقسوم بين سابقين: للإدارة وحدها", () => {
  // دفع فهد 50.00 من 115.00 ثم «ينتقل»: 50.00 له و65.00 على سعد.
  const s = move(pay(shod(), 50, "2026-12-10"), "saad", "2026-12-15", "move");
  assert.deepEqual(owed(s, "2026-12-15"), { fahd: 50, saad: 65, nasser: 0 });
  const after = cancel(s, "2026-12-20");
  assert.deepEqual([last(after).ownerId, "amount" in last(after), last(after).serviceName], ["saad", false, "حدوة"]);
  const second = move(pay(s, 65, "2026-12-16"), "nasser", "2026-12-18", "move");
  assert.deepEqual(owed(second, "2026-12-18"), { fahd: 50, saad: 65, nasser: 0 });
  const line = last(cancel(second, "2026-12-20"));
  assert.deepEqual(["ownerId" in line, "amount" in line], [false, false]);
});
/** جلسة سباحة مجدولة 90.00 يوم 14 ديسمبر تنتظر التأكيد وقت النقل. */
function waiting(choice?: string) {
  const s = base();
  s.horses[0].serviceCharges = [{ id: "schedule_swim_2026-12-14", source: "scheduled", serviceId: "swim", name: "سباحة", unit: "time", billing: "per_use", date: "2026-12-14", scheduledFor: "2026-12-14", time: "10:00", mode: "confirm",
    pending: true, quantity: 1, unitPrice: 90, amount: 0, version: 0, createdAt: "2026-12-14T07:00:00Z" }];
  if (choice === "move") s.expenses = [{ id: "vet_1", name: "علاج", frequency: "once", allocations: { [H]: 10 }, incurredAt: "2026-12-10", createdAt: "2026-12-10T09:00:00Z" }] as any;
  return move(s, "saad", "2026-12-15", choice);
}
test("3: تأكيد موعد من أيام فهد 90.00 بعد النقل: لفهد؛ وفي «ينتقل» لسعد؛ وتصحيحه إلى «لم تتم» لصاحبه", () => {
  const decide = (s: State, decision: string, version: number, day: string) => run(s, "service.performance", { chargeId: "schedule_swim_2026-12-14", version, decision, quantity: 1, reason: "مراجعة" }, day, H);
  const done = decide(waiting(), "done", 0, "2026-12-16");
  assert.equal(owed(done, "2026-12-16").fahd, 90);
  assert.deepEqual([last(done).ownerId, last(done).amount], ["fahd", 90]);
  assert.equal(last(decide(done, "skip", 1, "2026-12-17")).ownerId, "fahd");
  const moved = decide(waiting("move"), "done", 0, "2026-12-16");
  assert.equal(owed(moved, "2026-12-16").saad, 100);
  assert.deepEqual([last(moved).ownerId, last(moved).amount], ["saad", 90]);
});

/* ---------- 4: علاج يوم النقل ---------- */
const vet = (name: string, day: string, extra: object = {}) => ({ name, cost: 230, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ...extra });
const care = (s: State) => (s.horses[0].careLog || []).map((x: Row) => x.name).sort();
test("4: علاج سجّله الإسطبل لفهد صباح يوم النقل لا يظهر لسعد، وعلاج مسائه يظهر له؛ والإدارة ترى الاثنين", () => {
  for (const choice of ["keep", "move"]) {
    let s = run(base(), "expense.save", vet("علاج فهد", "2026-12-15"), "2026-12-15T06:00:00Z");
    s = move(s, "saad", "2026-12-15T09:00:00Z", choice);
    assert.deepEqual(care(s), [], choice);
    s = run(s, "expense.save", vet("علاج سعد", "2026-12-15"), "2026-12-15T12:00:00Z");
    assert.deepEqual(care(s), ["علاج سعد"], choice);
    // رجع لفهد: يرى صباحه، لا مساء سعد.
    s = move(s, "fahd", "2026-12-20", choice);
    assert.deepEqual(care(s), ["علاج فهد"], choice);
  }
});
test("4: مصروف بتاريخ قادم سجّله وقت فهد لا يظهر لسعد، ومنسي من أيام فهد سُجّل بعد النقل لا يظهر له كذلك", () => {
  let s = run(base(), "expense.save", vet("موعد فهد", "2026-12-25"), "2026-12-14");
  s = move(s, "saad", "2026-12-15", "keep");
  s = run(s, "expense.save", vet("منسي فهد", "2026-12-10", { billedOwner: "previous" }), "2026-12-16");
  s = run(s, "expense.save", vet("علاج سعد", "2026-12-16"), "2026-12-16");
  assert.deepEqual(care(s), ["علاج سعد"]);
  assert.deepEqual(care(move(s, "fahd", "2026-12-20", "keep")), ["منسي فهد", "موعد فهد"]);
});
test("4: سجل قديم بلا وقت تسجيل: يوم النقل نفسه لا يثبت لأحد فلا يظهر، وما بعده يظهر", () => {
  let s = move(base(), "saad", "2026-12-15");
  s.expenses = ["2026-12-14", "2026-12-15", "2026-12-16"].map((day) => ({ id: "old_" + day, ...vet(day, day), allocations: { [H]: 230 } })) as any;
  s = run(s, "horse.save", form("saad"), "2026-12-17", H);
  assert.deepEqual(care(s), ["2026-12-16"]);
});

/* ---------- 5: كشف السابق مع تهيئة الحسابات ---------- */
test("5: تهيئة الحسابات تحدّث كشف فهد المحفوظ: 1,100.00 تصير 1,000.00 كالمحسوب", () => {
  // إيواء ديسمبر 1,000.00، ومصروف 100.00 قبل دخول أول خيل (قبل بداية الحسابات بعد التهيئة).
  let s = base({ boardingFee: 1000 });
  s.expenses = [{ id: "early_1", name: "نقل", frequency: "once", cost: 100, chargedTo: "owner", allocationScope: "selected", horseIds: [H], allocations: { [H]: 100 }, incurredAt: "2026-11-28", createdAt: "2026-11-28T09:00:00Z" }] as any;
  s = move(s, "saad", "2026-12-15", "keep");
  const saved = (x: State) => x.activities.find((a) => a.id === transferredAccountId(H, "fahd"))!, real = (x: State) => horseAccount(x, x.horses[0], "2026-12-16", undefined, "fahd").outstanding;
  assert.deepEqual([saved(s).outstanding, real(s)], [1100, 1100]);
  const after = run(s, "finance.setup", { expectedStartDate: "2026-12-01" }, "2026-12-16");
  assert.deepEqual([saved(after).outstanding, real(after)], [1000, 1000]);
  assert.deepEqual(saved(after).items.map((x: Row) => x.name), ["إيواء 2026-12"]);
  const again = run(after, "service.save", HOOF, "2026-12-17", "hoof_service");
  assert.equal(saved(again).updatedAt, saved(after).updatedAt, "بلا تغيير في البداية: لا كتابة");
});
/** كما ترجع من قاعدة البيانات: ترتيب الحقول غير ترتيب الكتابة. */
const shuffled = (x: any): any => Array.isArray(x) ? x.map(shuffled) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, shuffled(v)])) : x;
test("5: كشف محفوظ غلط من تهيئة سابقة يتصحح بإعادة التهيئة، وتجهيز الإسطبل كذلك، والمطابق لا يُكتب", async (t) => {
  const s = await permissionServer(t as any), id = transferredAccountId(H, "fahd"), path = `stables/${SID}/activities/${id}`;
  let state = move(base({ boardingFee: 1000 }), "saad", "2026-12-10", "keep");
  state.settings = [{ id: "main", accountingStartDate: "2026-12-01" }] as any;
  for (const [action, data] of [["finance.setup", { expectedStartDate: "2026-12-01" }], ["stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month" }]] as const) {
    const wrong = shuffled(structuredClone(state)) as State;
    Object.assign(wrong.activities.find((x) => x.id === id)!, { outstanding: 1100 });
    s.load(wrong);
    await s.operate("primary", action, data);
    assert.equal(s.rows.get(path)!.outstanding, 1000, action);
    const saved = s.rows.get(path);
    await s.operate("primary", action, data, undefined, "2026-12-11T09:00:00.000Z");
    assert.equal(s.rows.get(path), saved, action + ": بلا تغيير لا كتابة");
  }
});
test("5: 225 خيل لكل منها مالكان سابقان: التهيئة بلا تغيير تنجح ولا تكتب أي كشف", async (t) => {
  const s = await permissionServer(t as any), one = move(move(base({ boardingFee: 1000, billingPolicy: "per_day" }), "saad", "2026-12-05", "keep"), "nasser", "2026-12-08", "keep"), big = structuredClone(one);
  big.settings = [{ id: "main" }] as any;                            // أول تهيئة، وبدايتها يوم دخول الخيل فلا يتغيّر مبلغ
  const statements = one.activities.filter((x) => x.action === "horse.transfer.account");
  assert.equal(statements.length, 2);
  big.horses = []; big.ownerPeriods = []; big.activities = [];
  for (let i = 0; i < 225; i++) {
    const id = "horse_" + i;
    big.horses.push({ ...structuredClone(one.horses[0]), id }); big.ownerPeriods.push({ ...structuredClone(one.ownerPeriods[0]), id });
    big.activities.push(...statements.map((x) => ({ ...structuredClone(x), id: transferredAccountId(id, x.ownerId), horseId: id })));
  }
  s.load(shuffled(big));
  const kept = new Map([...s.rows].filter(([k]) => k.includes(".transfer.")));
  assert.equal(kept.size, 450);
  await s.operate("primary", "finance.setup", { expectedStartDate: "2026-12-01" });
  assert.ok([...kept].every(([k, v]) => s.rows.get(k) === v));
});

/* ---------- 6: حجوزات السابق تصل شاشته ---------- */
/** ما يصل جهاز العضو فعلًا (استعلامات src/service.ts): خيله، وحجوزاته، بلا فترات الملاك. */
const device = (s: State, who: Actor): State => { const mine = (r: Row) => r.ownerId === who.ownerRecordId;
  return { ...s, ownerPeriods: [], horses: s.horses.filter(mine), bookings: s.bookings.filter((b) => b.who === "owner" && mine(b)), activities: s.activities.filter(mine), income: s.income.filter(mine), expenses: [] }; };
test("6: حجوزات بقيت باسم فهد تظهر له ولوكيله من جهازه، لا لسعد", () => {
  const { s, id } = ridden(true), kept = move(s, "saad", "2026-12-15", "keep");
  for (const x of [kept, move(kept, "nasser", "2026-12-20", "move"), move(kept, "nasser", "2026-12-20", "keep")]) {
    for (const who of [eye("fahd"), eye("fahd", "viewer")]) assert.deepEqual(visibleState(device(x, who), who).bookings.map((b) => b.id), [id]);
    for (const who of [eye("saad"), eye("nasser")]) assert.deepEqual([visibleState(device(x, who), who).bookings, visibleState(x, who).bookings], [[], []]);
  }
});
test("6: حجز مبلغه مقسوم يبقى باسم فهد بعد نقلين ويظهر له وحده", () => {
  // دفع فهد 80.00 من 200.00 و«ينتقل»: 120.00 على سعد والحجز لفهد. ثم «يبقى» إلى ناصر: الحجز ما زال باسم فهد.
  const { s, id } = ridden(true), moved = move(pay(s, 80, "2026-12-10"), "saad", "2026-12-15", "move"), second = move(moved, "nasser", "2026-12-20", "keep");
  assert.deepEqual(visibleState(device(second, eye("fahd")), eye("fahd")).bookings.map((b) => b.id), [id]);
  for (const who of ["saad", "nasser"]) assert.deepEqual(visibleState(second, eye(who)).bookings, []);
});
