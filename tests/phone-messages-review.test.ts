// إسطبلي (D-127، مراجعة الدفعة ب): سند الموظف، وترتيب «حجوزاتي»، وزر البلاغات، واسم صاحب الحساب المحذوف في السجل والتنبيهات.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { redactNames } from "../functions/src/account-deletion";
import { pushFunctions } from "../functions/src/push-server";
import { countText, ownBookingsOrder } from "../src/list-order";

const app = readFileSync("src/App.tsx", "utf8");
test("السند بعد دفعة الموظف: النافذة التي أُعيد رسمها قبل رد الحفظ تُفتح على السند", () => {
  // HorseAccount يقرأ initialView وopenReceiptId عند إنشائه فقط، فتغييرهما بلا مفتاح جديد لا أثر له.
  assert.match(app, /key=\{accountHorseId \+ ":" \+ \(savedReceipt \|\| ""\)\}/);
});
test("زر البلاغات العائم لا يظهر في صفحة الإشعارات (كان يغطي «معاينة»)", () => {
  assert.match(app, /<FeedbackLauncher visible=\{!!isAdmin && tab !== "notifications" &&/);
});
test("«حجوزاتي»: الملغي والمرفوض تحت القائم والمنتهي بالأحدث، والقادم من الأقرب (C-27)", () => {
  const b = (id: string, date: string, status: string) => ({ id, who: "visitor", visitorId: "v", serviceName: id, date, time: "10:00", price: 0, status });
  const rows = [b("مرفوض", "2030-01-09", "rejected"), b("قريب", "2030-01-02", "confirmed"), b("ملغى", "2030-01-08", "cancelled"), b("بعيد", "2030-01-05", "pending"), b("متأخر", "2030-01-07", "late_cancelled")];
  assert.deepEqual(ownBookingsOrder(rows).map((x) => x.id), ["قريب", "بعيد", "مرفوض", "ملغى", "متأخر"]);
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /ownBookingsOrder\(state\.bookings/);
});
test("حذف الحساب يحجب اسم الزائر في سجل العمليات، ولا يمس سجل غيره", () => {
  const rows = [{ action: "visitor.payment", ownerId: "guest", personName: "سارة", amount: 50 }, { action: "visitor.payment", ownerId: "other", personName: "ليلى", amount: 60 }];
  const run = (value: unknown, retain: boolean) => redactNames(value, "guest", new Set(), new Set(), new Set(), retain);
  assert.equal(run(rows, true)[0].personName, "سارة (حساب محذوف)");
  assert.deepEqual(run(run(rows, true), false), [{ ...rows[0], personName: "حساب محذوف" }, rows[1]]);
});
test("تنبيه الإدارة الذي فيه اسم صاحب الحجز يحمل معرّفه ليُحذف مع حسابه، وتنبيه صاحب الحجز بلا معرّف", async () => {
  const base = "stables/s1", rows = new Map<string, any>([[base + "/users/boss", { role: "admin", membershipApproved: true, disabled: false }], [base + "/users/guest", { role: "visitor", membershipApproved: true, disabled: false }]]);
  const ref = (path: string): any => ({ path, get: async () => ({ id: path.split("/").at(-1), exists: rows.has(path), data: () => rows.get(path), get: (k: string) => rows.get(path)?.[k] }) });
  const list = async (path: string, field: string, value: string) => ({ docs: await Promise.all([...rows.keys()].filter((k) => k.slice(0, k.lastIndexOf("/")) === path && rows.get(k)[field] === value).map((k) => ref(k).get())) });
  const db: any = { doc: ref, collection: (path: string) => ({ doc: (id: string) => ref(path + "/" + id), where: (f: string, _: string, v: string) => ({ get: () => list(path, f, v) }) }),
    runTransaction: async (fn: any) => fn({ get: (r: any) => r.get(), create: (r: any, v: any) => rows.set(r.path, v), set: (r: any, v: any) => rows.set(r.path, v), update: () => {} }) };
  const api = pushFunctions(db, { region: "x", maxInstances: 1 }, "(default)", async () => ({}), async () => {});
  const visit = { who: "visitor", visitorId: "guest", visitorName: "سارة", serviceName: "ركوب", date: "2030-05-06", time: "17:00", status: "confirmed" };
  const change = async (before: any, after: any, id: string) => { rows.set(base + "/bookings/b", after);
    await api.bookingPush.run({ id, time: new Date().toISOString(), params: { sid: "s1", id: "b" }, data: { before: { data: () => before }, after: { data: () => after, ref: ref(base + "/bookings/b") } } } as any); };
  await change({ ...visit, status: "pending" }, visit, "e1");
  await change(visit, { ...visit, status: "cancelled", cancelledByStaff: false }, "e2");
  const inbox = (uid: string) => [...rows].filter(([k]) => k.startsWith(`${base}/users/${uid}/staffAlerts/`)).map(([, v]) => v);
  assert.deepEqual(inbox("boss").map((x) => [x.kind, x.subjectId]), [["staff_request", "guest"]]);
  assert.deepEqual(inbox("guest").map((x) => [x.kind, x.subjectId]), [["request_update", undefined]]);
  assert.match(readFileSync("functions/src/account-deletion.ts", "utf8"), /collection\("staffAlerts"\)\.where\("subjectId","==",id\)/);
});
test("«12 طلبًا ينتظر» لا «12 طلبات تنتظر»", () => {
  const say = (n: number) => countText(n, "طلب ينتظر", "طلبان ينتظران", "طلبات تنتظر", "طلبًا ينتظر").replace(/[\u2066-\u2069]/g, "");
  assert.deepEqual([1, 2, 10, 12, 103].map(say), ["طلب ينتظر", "طلبان ينتظران", "10 طلبات تنتظر", "12 طلبًا ينتظر", "103 طلبات تنتظر"]);
  assert.match(app, /message\("requestsWaitingOverTen"\)/);
});
