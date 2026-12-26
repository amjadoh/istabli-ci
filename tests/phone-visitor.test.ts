// إسطبلي (٢٢ ديسمبر ٢٠٢٦، تجربة السامسونج، الجولة ٤): س5 (سعر مالك الخيل وتاريخ الأسعار محجوبان عن قراءة الزائر)، وس6 (مغادرة الزائر)،
// والعطل 13 («سجل العمليات» عند الزائر).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { visitorService, visitorServiceChanges } from "../functions/src/visitor-services";
import { visitorLeaveProblem } from "../functions/src/visitor-leave";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { showsActivityLog } from "../src/app-rules";
import { bookingPolicy, bookingPrice, generateSlots } from "../functions/src/services";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
const at = "2026-12-22T09:00:00.000Z", rules = readFileSync("firestore.rules", "utf8");
let seq = 0;
const save = (s: State, id: string, data: Record<string, unknown>) => applyCommand(s, admin, { action: "service.save", id, data, requestId: "visit_" + String(++seq).padStart(4, "0") }, at);
const ride = { kind: "booking", name: "ركوب خيل", description: "جلسة", visitorPrice: 200, ownerPrice: 150, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "16:00", to: "20:00", capacity: 2, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function catalogue() {
  let s = save(emptyState(), "ride", ride);
  s = save(s, "ride", { ...ride, visitorPrice: 210 });
  s = save(s, "pool", { kind: "horse", name: "مسبح", billing: "monthly", price: 310, inRegistration: true });
  return save(s, "walk", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 });
}
test("س5: نسخة الزائر بلا سعر مالك الخيل ولا تاريخ الأسعار ولا من أضافها، وتكفي للحجز والطلب", () => {
  const s = catalogue(), copies = s.services.map((x) => [x.id, visitorService(x)] as const);
  assert.deepEqual(copies.filter(([, x]) => x).map(([id]) => id), ["ride", "pool"], "خدمة خيل خارج نموذج الطلب لا تصله");
  for (const [, copy] of copies) for (const key of ["ownerPrice", "ownerFree", "priceHistory", "createdBy"]) assert.ok(!copy || !(key in copy), key);
  assert.ok(s.services.find((x) => x.id === "pool")!.priceHistory.length, "الوثيقة الأصلية تبقيه للإدارة");
  const full = s.services.find((x) => x.id === "ride")!, mine = { ...visitorService(full), id: "ride" } as Row;
  assert.equal(bookingPrice(mine, "visitor"), 210);
  assert.equal(bookingPolicy(mine, 210, "visitor").text, bookingPolicy(full, 210, "visitor").text);
  assert.deepEqual(generateSlots(mine as never), generateSlots(full as never));
});
test("س5: الترحيل يكتب الناقص والمتغيّر وحدهما، ويحذف ما لم يعد معروضًا، ولا يكتب شيئًا بلا فرق", () => {
  const s = catalogue(), first = visitorServiceChanges(s.services, []);
  assert.deepEqual([first.set.map((x) => x.id), first.remove], [["ride", "pool"], []]);
  const saved = first.set.map(({ id, data }) => ({ ...data, id }) as Row);
  assert.deepEqual(visitorServiceChanges(s.services, saved), { set: [], remove: [] });
  // ترتيب مفاتيح Firestore يختلف: ليس تغييرًا.
  assert.deepEqual(visitorServiceChanges(s.services, saved.map((x) => Object.fromEntries(Object.entries(x).reverse()) as Row)), { set: [], remove: [] });
  const next = save(save(s, "ride", { ...ride, visitorPrice: 250 }), "pool", { kind: "horse", name: "مسبح", billing: "monthly", price: 310, inRegistration: false });
  const change = visitorServiceChanges(next.services, saved);
  assert.deepEqual([change.set.map((x) => [x.id, x.data.visitorPrice]), change.remove], [[["ride", 250]], ["pool"]]);
});
test("س5: القواعد: وثيقة الخدمة محجوبة عن الزائر، ونسخته للقراءة وحدها، ومالك الخيل والموظف كما كانا", () => {
  assert.match(rules, /match \/services\/\{serviceId\} \{\s*allow read: if isSignedIn\(sid\) && !isVisitor\(sid\);\s*allow write: if false;\s*\}/);
  assert.match(rules, /match \/visitorServices\/\{serviceId\} \{\s*allow read: if isSignedIn\(sid\);\s*allow write: if false;\s*\}/);
  const server = readFileSync("functions/src/index.ts", "utf8");
  assert.match(server, /if \(visitorCopies\) writeVisitorServices\(tx, stableId, next\.services, visitorCopies\);/);
  assert.match(server, /const shown = member\.role === "visitor" \?/);
});

const booking = (status: string, date = "2026-12-23") => ({ id: "b", who: "visitor", visitorId: "v", status, date, time: "17:00" }) as Row;
const account = (amount: number, paid = 0) => ({ id: "v", charges: [{ id: "c", kind: "no_show", amount, date: "2026-12-20" }], payments: paid ? [{ id: "p", amount: paid }] : [] }) as Row;
test("س6: الزائر لا يغادر وعليه رسوم غير مسددة أو حجز معلّق أو مؤكد قادم، ويغادر بعد التسوية", () => {
  const now = Date.parse(at), leave = (a: Row | undefined, ...b: Row[]) => visitorLeaveProblem(a, b, now);
  assert.match(leave(account(75.65)), /رسوم غير مسددة في هذا الإسطبل \(75\.65 ر\.س\)/);
  assert.match(leave(undefined, booking("pending")), /حجز قادم/);
  assert.match(leave(undefined, booking("confirmed")), /حجز قادم/);
  assert.match(leave(account(37.83, 20), booking("confirmed")), /17\.83 ر\.س\) ولديك حجز قادم/);
  assert.equal(leave(account(37.83, 37.83), booking("cancelled"), booking("rejected"), booking("attended", "2026-12-20"), booking("confirmed", "2026-12-20")), "");
  assert.equal(leave(undefined), "");
  for (const text of [leave(account(75.65)), leave(undefined, booking("pending")), leave(account(1), booking("pending"))]) {
    assert.equal(renderServerMessage(describeServerMessage(text), "ar"), text);
    assert.match(renderServerMessage(describeServerMessage(text), "en") || "", /leave the stable/);
  }
  const server = readFileSync("functions/src/index.ts", "utf8"), part = server.slice(server.indexOf('if (action === "leave")'), server.indexOf('action: "member.leave"'));
  assert.ok(part.indexOf("ensure(!problem, problem);") > 0 && part.indexOf("ensure(!problem, problem);") < part.indexOf("tx.update("), "الفحص قبل أي كتابة");
});
test("العطل 13: «سجل العمليات» لا يظهر للزائر، ويبقى لغيره", () => {
  assert.equal(showsActivityLog("visitor"), false);
  for (const role of ["admin", "employee", "owner", "viewer"]) assert.equal(showsActivityLog(role), true);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.equal(app.split(/[gG]o\("activity"\)/).length - 1, 2);
  assert.equal(app.split("showsActivityLog(a.role) && ").length - 1, 3);
});
