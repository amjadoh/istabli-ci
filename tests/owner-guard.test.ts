// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 9 و10، ومراجعة أسترا الثانية): رقم نسخة الملكية في كل أمر يلمس مبلغ مالك، وصاحب اسم المصروف، وما يراه كل مالك. كل مثال بأرقامه.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fresh, ownershipNow } from "./ownership";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, ownerCharges } from "../functions/src/accounts";
import { horseFormRevision } from "../functions/src/horse-revision";
import { needs } from "../functions/src/operate-needs";
import { bookingEvent, bookingTransition } from "../functions/src/push-events";
import { bookingPolicy } from "../functions/src/services";
import { recordDueServices } from "../functions/src/service-schedule";
import { EXPENSE_BEFORE_TRANSFER, transferredAccountId } from "../functions/src/owner-transfer";
import { ownerChangeWarning } from "../src/billing-start";
import * as confirm from "../src/booking-confirm";
import { horseSheet } from "../src/export-horses";
import { statementRows } from "../src/statement-export";
const guard: any = await import("../functions/src/owner-guard").catch(() => ({})), pin: any = await import("../src/ownership-pin").catch(() => ({}));

const MOVED = /انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة/;
const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, employee: Actor = { uid: "st", role: "employee", displayName: "سالم" };
const eye = (id: string, role: "owner" | "viewer" = "owner"): Actor => ({ uid: "u_" + id + role, role, displayName: id, ownerRecordId: id });
const people = ["fahd:فهد", "saad:سعد", "nasser:ناصر"].map((x) => ({ id: x.split(":")[0], displayName: x.split(":")[1] }));
let n = 0;
const at = (now: string) => now.length === 10 ? now + "T09:00:00Z" : now;
/** الأمر كما ترسله شاشة مفتوحة الآن. `raw`: كما جُهّز، بلا تعديل. */
const raw = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) => applyCommand(s, who, { action, id, requestId: `guard_req_${++n}`, data }, at(now));
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string, who = admin) => raw(s, action, fresh(s, data), now, id, who);
const form = (ownerId: string, more: object = {}) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...more });
const base = (): State => applyCommand({ ...emptyState(), owners: people as any } as State, admin, { action: "horse.save", requestId: H, data: form("fahd") }, "2026-12-01T06:00:00Z");
const move = (s: State, ownerId: string, now: string, ownerTransfer: "move" | "keep" = "move") => run(s, "horse.save", { ...form(ownerId), dueDate: s.horses[0].dueDate, ownerTransfer }, now, H);
const pay = (s: State, amount: number, now: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: now.slice(0, 10), method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, now, H);
const left = (s: State, day: string) => people.map((o) => horseAccount(s, s.horses[0], day, undefined, o.id).outstanding);
const expense = (name: string, day: string, more: object = {}) => ({ name, cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ...more });
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "19:00", capacity: 3, policy: { freeHours: 12, noShow: "full", percent: 0 } };
const services = () => { let s = run(base(), "service.save", RIDE, "2026-12-02", "ride_service");
  s = run(s, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 85.75 }, "2026-12-02", "hoof_service");
  return run(s, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 310 }, "2026-12-02", "walk_service"); };
const book = (s: State, date: string, now: string) => run(s, "booking.create", { who: "owner", horseId: H, serviceId: "ride_service", date, time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === "ride_service")!, 200, "owner").text }, now);
const mark = (s: State, attended: boolean, now: string) => run(s, "booking.attendance", { attended }, now, s.bookings.at(-1)!.id);
const seenBy = (s: State, who: string) => (["owner", "viewer"] as const).map((role) => { const his = visibleState(s, eye(who, role)); return JSON.stringify([his.bookings, his.income, his.activities, statementRows(his, who, "2026-12-31"), ...his.horses.map((h) => [h.careLog, h.accountExtras, ownerCharges(h)])]); }).join();

/* ---------- الجرد ---------- */
test("كل أمر في الخادم مصنّف، وفي docs/OWNER-COMMANDS.md بطريقة تحققه نفسها", () => {
  assert.deepEqual(Object.keys(guard.OWNER_COMMANDS).sort(), Object.keys(needs).sort(), "أمر جديد: صنّفه في functions/src/owner-guard.ts واكتبه في docs/OWNER-COMMANDS.md");
  const doc = readFileSync("docs/OWNER-COMMANDS.md", "utf8").split("\n"), WORD: Record<string, string> = { version: "رقم الملكية", form: "بصمة النموذج", closed: "الطلب يُغلق", none: "لا يلزم" };
  for (const [action, rule] of Object.entries<any>(guard.OWNER_COMMANDS)) {
    const line = doc.find((x) => x.startsWith(`| \`${action}\``));
    assert.ok(line?.includes(WORD[rule.check]), `${action}: ${line || "ليس في الملف"}`);
  }
});
/** نص استدعاء الإرسال كاملًا من أول قوس قبل اسم الأمر إلى إغلاقه. */
function callAround(text: string, at: number) {
  let start = at, depth = 0;
  for (; start > 0; start--) { const c = text[start]; if (c === ")" || c === "}") depth++; if (c === "(" || c === "{") { if (depth) depth--; else if (c === "(") break; } }
  let end = start; depth = 0;
  for (; end < text.length; end++) { if (text[end] === "(") depth++; if (text[end] === ")" && !--depth) break; }
  return text.slice(start, end);
}
test("كل موضع في src يرسل أمرًا برقم الملكية يرسل الرقم، ولو لم ينتقل الخيل", () => {
  const actions = Object.entries<any>(guard.OWNER_COMMANDS).filter(([, x]) => x.check === "version").map(([k]) => k), found = new Map<string, number>(), bad: string[] = [];
  for (const file of readdirSync("src").filter((x) => /\.tsx?$/.test(x) && !["action-labels.ts", "app-rules.ts", "terms-ui.tsx"].includes(x))) {
    const text = readFileSync("src/" + file, "utf8");
    for (const action of actions) for (let i = text.indexOf(`"${action}"`); i >= 0; i = text.indexOf(`"${action}"`, i + 1)) {
      const call = callAround(text, i);
      // نوع خاصية، أو مقارنة باسم الأمر، أو تمرير ما بناه نموذج الدفعة (account-ui.tsx) كما هو، أو قراءة رد الأمر (savedFrom وsavedFromError، T-157).
      if (/savedFrom(Error)?\((editing \? )?("income\.correct" : )?$/.test(text.slice(Math.max(0, i - 60), i))) continue;
      if (/action: "income\.correct" \| "income\.void"/.test(text.slice(i - 12, i + 40)) || /^=== /.test(text.slice(i - 4, i)) || /income\.correct" \| $/.test(text.slice(i - 18, i)) || (file === "App.tsx" && action === "income.pay" && /\bdata,/.test(call))) continue;
      found.set(action, (found.get(action) || 0) + 1);
      if (!/\bownership\b|\.\.\.seen\b|commandData/.test(call)) bad.push(`${file}: ${action}`);
    }
  }
  // حجز الزائر بلا خيل، فالرقم يُضاف مع الخيل في الموضع نفسه.
  assert.deepEqual(bad, ["services-ui.tsx: booking.create"]);
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /if \(bookerType === "owner"\) Object\.assign\(data, \{ horseId: ownHorse, ownership \}\);/);
  assert.deepEqual(actions.filter((x) => !found.has(x) && x !== "income.pay"), [], "أمر بلا موضع إرسال");
  assert.match(readFileSync("src/account-ui.tsx", "utf8"), /const commandData = \{[^;]*\n\s+ownership,/);
});

/* ---------- الرقم ---------- */
/** كل أمر برقم الملكية كما تجهّزه شاشة مفتوحة على `s`. */
const COMMANDS: Record<string, (s: State) => [State, Record<string, any>, string | undefined]> = {
  "expense.save": (s) => [s, expense("علاج", "2026-12-10"), undefined],
  "expense.delete": (s) => { const x = run(s, "expense.save", expense("علاج", "2026-12-05"), "2026-12-05"); return [x, {}, x.expenses[0].id]; },
  "service.record": (s) => [s, { serviceId: "hoof_service", horseId: H, date: "2026-12-10", quantity: 2, expectedUnitPrice: 85.75 }, undefined],
  "service.record.cancel": (s) => { const x = run(s, "service.record", { serviceId: "hoof_service", horseId: H, date: "2026-12-05", quantity: 1, expectedUnitPrice: 85.75 }, "2026-12-05"); return [x, { chargeId: x.horses[0].serviceCharges[0].id, reason: "خطأ" }, H]; },
  "service.performance": (s) => { let x = run(s, "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "time", price: 100, schedule: { mode: "confirm", days: [0, 1, 2, 3, 4, 5, 6], time: "07:00" } }, "2026-12-04", "swim_service");
    x = run(x, "horse.services.save", { services: [{ serviceId: "swim_service", price: 100 }] }, "2026-12-04", H); recordDueServices(x, "2026-12-05T06:00:00Z");
    return [x, { chargeId: x.horses[0].serviceCharges.find((c: Row) => c.source === "scheduled")!.id, version: 0, decision: "done", quantity: 1 }, H]; },
  "service.add.review": (s) => { const x = raw(s, "service.add.request", { serviceId: "walk_service", expectedPrice: 310 }, "2026-12-05", H, eye("fahd")); return [x, { decision: "approve", price: 310, startDate: "2026-12-10" }, x.registrationRequests[0].id]; },
  "booking.create": (s) => [s, { who: "owner", horseId: H, serviceId: "ride_service", date: "2026-12-20", time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(s.services[0], 200, "owner").text }, undefined],
  "booking.attendance": (s) => { const x = book(s, "2026-12-05", "2026-12-04"); return [x, { attended: true }, x.bookings[0].id]; },
  "booking.fee.waive": (s) => { const x = mark(book(s, "2026-12-05", "2026-12-04"), false, "2026-12-05T17:00:00Z"); return [x, { reason: "اتفاق مع فهد" }, x.bookings[0].id]; },
  "booking.cancel": (s) => { const x = book(s, "2026-12-20", "2026-12-04"); return [x, { expectedFee: 0, reason: "اتفاق مع فهد" }, x.bookings[0].id]; },
  "income.pay": (s) => { const x = run(s, "expense.save", expense("علاج", "2026-12-05"), "2026-12-05"); return [x, { paymentType: "partial", periods: [], amount: 40, paidAt: "2026-12-10", method: "cash", expectedRevision: "?" }, H]; },
  "income.correct": (s) => { const x = pay(run(s, "expense.save", expense("علاج", "2026-12-05"), "2026-12-05"), 40, "2026-12-05"); return [x, { reason: "خطأ", paymentType: "partial", periods: [], amount: 30, paidAt: "2026-12-05", method: "cash", expectedRevision: "?" }, x.income[0].id]; },
  "income.void": (s) => { const x = pay(run(s, "expense.save", expense("علاج", "2026-12-05"), "2026-12-05"), 40, "2026-12-05"); return [x, { reason: "خطأ", expectedRevision: "?" }, x.income[0].id]; },
  "horse.services.save": (s) => [s, { services: [{ serviceId: "walk_service", price: 310, startDate: "2026-12-10" }] }, H],
  "horse.service.pause": (s) => { const x = run(s, "horse.services.save", { services: [{ serviceId: "walk_service", price: 310, startDate: "2026-12-05" }] }, "2026-12-05", H); return [x, { serviceId: "walk_service", from: "2026-12-11", to: "2026-12-12", reason: "سفر", feeRule: "deduct" }, H]; },
  "horse.service.resume": (s) => { let x = run(s, "horse.services.save", { services: [{ serviceId: "walk_service", price: 310, startDate: "2026-12-05" }] }, "2026-12-05", H); x = run(x, "horse.service.pause", { serviceId: "walk_service", from: "2026-12-06", to: "2026-12-20", reason: "سفر", feeRule: "deduct" }, "2026-12-06", H);
    return [x, { serviceId: "walk_service", pauseId: x.horses[0].services[0].pauses[0].id }, H]; },
  "horse.checkout": (s) => [s, { exitDate: "2026-12-10", exitReason: "customer_request" }, H],
};
const NOW = "2026-12-10T12:00:00Z", rev = (s: State, data: Record<string, any>) => "expectedRevision" in data ? { ...data, expectedRevision: accountRevision(s, s.horses[0]) } : data;
test("شاشة فُتحت قبل أول نقل في عمر الخيل ووصل أمرها بعده: يُرفض مع الرقم وبدونه، ولا يتغيّر رصيد أحد؛ ومن شاشة جديدة يُقبل", () => {
  const missing = Object.entries<any>(guard.OWNER_COMMANDS).filter(([k, x]) => x.check === "version" && !COMMANDS[k]).map(([k]) => k);
  assert.deepEqual(missing.sort(), ["horse.restore", "service.add.respond"], "لهما اختباران تحت");
  for (const [action, prepare] of Object.entries(COMMANDS)) {
    const [s, data, id] = prepare(services()), sold = move(s, "saad", "2026-12-10"), before = left(sold, "2026-12-10");
    for (const sent of [{ ...rev(sold, data), ownership: ownershipNow(s) }, rev(sold, data)]) assert.throws(() => raw(sold, action, sent, NOW, id), MOVED, action);
    assert.deepEqual(left(sold, "2026-12-10"), before);
    // باع ورجع لنفس المالك والشاشة مفتوحة: رقمه تغيّر.
    const back = move(sold, "fahd", "2026-12-10T10:00:00Z");
    assert.throws(() => raw(back, action, { ...rev(back, data), ownership: ownershipNow(s) }, NOW, id), MOVED, action + " بعد الرجوع");
    // قبل أي نقل: الشاشة نفسها تُقبل.
    if (!["service.add.review"].includes(action)) assert.doesNotThrow(() => raw(s, action, { ...rev(s, data), ownership: ownershipNow(s) }, NOW, id), action);
  }
});
test("رجوع خيل من الخروج برقم قديم يُرفض؛ وعرض خدمة وافق عليه فهد ثم باع ورجع إليه الخيل: القبول القديم يُرفض", () => {
  const out = run(move(services(), "saad", "2026-12-05"), "horse.checkout", { exitDate: "2026-12-08", exitReason: "customer_request" }, "2026-12-08", H);
  assert.throws(() => raw(out, "horse.restore", { entryDate: "2026-12-10" }, NOW, H), MOVED);
  assert.doesNotThrow(() => run(out, "horse.restore", { entryDate: "2026-12-10" }, NOW, H));
  const [asked, , id] = COMMANDS["service.add.review"](services()), offered = raw(asked, "service.add.review", { decision: "offer", price: 250, startDate: "2026-12-10" }, "2026-12-06", id);
  const back = move(move(offered, "saad", "2026-12-07"), "fahd", "2026-12-08"), accept = { decision: "accept", expectedPrice: 250 };
  assert.throws(() => raw(back, "service.add.respond", { ...accept, ownership: ownershipNow(offered) }, NOW, id, eye("fahd")), MOVED);
  // والرفض لا يلمس مبلغًا: يُقبل ممن باع خيله.
  assert.doesNotThrow(() => raw(move(offered, "saad", "2026-12-07"), "service.add.respond", { decision: "reject" }, NOW, id, eye("fahd")));
});
test("خيل انتقل قبل حفظ الرقم: رقمه عدد نقلاته، فالطلب بلا رقم يُرفض", () => {
  const s = move(move(services(), "saad", "2026-12-05"), "nasser", "2026-12-06"); delete s.horses[0].ownershipVersion;
  assert.equal(guard.ownershipVersion(s, s.horses[0]), 2);
  assert.throws(() => raw(s, "expense.save", expense("علاج", "2026-12-10"), NOW), MOVED);
  assert.doesNotThrow(() => raw(s, "expense.save", { ...expense("علاج", "2026-12-10"), ownership: { [H]: 2 } }, NOW));
  assert.equal(move(s, "fahd", "2026-12-10").horses[0].ownershipVersion, 3);
});
test("مصروف على خيلين انتقل أحدهما: يُرفض كله؛ ومصروف الإسطبل لا يلزمه رقم", () => {
  const two = applyCommand(services(), admin, { action: "horse.save", requestId: "rih_horse", data: form("nasser", { name: "ريح" }) }, "2026-12-02T10:00:00Z"), sold = move(two, "saad", "2026-12-09");
  assert.throws(() => raw(sold, "expense.save", expense("علاج", "2026-12-10", { horseIds: [H, "rih_horse"], ownership: ownershipNow(two) }), NOW), MOVED);
  assert.equal(horseAccount(sold, sold.horses.find((h) => h.id === "rih_horse")!, "2026-12-10").outstanding, 0);
  assert.doesNotThrow(() => raw(sold, "expense.save", expense("إيجار", "2026-12-10", { chargedTo: "stable", horseIds: [], allocationScope: "all_active" }), NOW));
});
test("ما يتحقق بطريقة ثانية، والخيل باع ورجع لنفس المالك: نموذج الخيل، وطلب الحجز المعلّق، وطلب موعد الدفع: كلها تُرفض", () => {
  const s = services(), opened = horseFormRevision(s.horses[0]), back = move(move(s, "saad", "2026-12-05"), "fahd", "2026-12-06");
  assert.throws(() => raw(back, "horse.save", { ...form("fahd", { boardingFee: 900 }), dueDate: back.horses[0].dueDate, expectedRevision: opened }, NOW, H), /تغيّر|تغير/);
  const pending = structuredClone(book(s, "2026-12-20", "2026-12-04")); pending.bookings[0].status = "pending";
  const returned = move(move(pending, "saad", "2026-12-05"), "fahd", "2026-12-06");
  assert.throws(() => raw(returned, "booking.review", { decision: "confirm" }, NOW, returned.bookings[0].id), /تمت مراجعة الحجز/);
  const timing = structuredClone(s); timing.settings = [{ id: "main", stableSetup: { dueTiming: "owner_choice" } }] as any;
  timing.registrationRequests.push({ id: "timing_req_1", requestType: "timing_change", horseId: H, horseName: "نجمة", ownerId: "fahd", ownerName: "فهد", fromTiming: "end", toTiming: "start", status: "pending", createdAt: at("2026-12-04") } as unknown as Row);
  const after = move(move(timing, "saad", "2026-12-05"), "fahd", "2026-12-06");
  assert.throws(() => raw(after, "timing.change.review", { decision: "approve" }, NOW, "timing_req_1"), /تغيرت حالة الطلب/);
});
test("مالك الخيل ووكيله يلغيان حجزهما: انتقل إلى سعد فيُرفض؛ وبقي على فهد فيُقبل ورسومه عليه؛ ورجع الخيل إليه فيُقبل", () => {
  for (const role of ["owner", "viewer"] as const) {
    const s = book(services(), "2026-12-10", "2026-12-04"), id = s.bookings[0].id, late = (x: State) => raw(x, "booking.cancel", { expectedFee: 200 }, NOW, id, eye("fahd", role));
    assert.throws(() => late(move(s, "saad", "2026-12-09")), /حجوزاتك فقط/, role);
    const kept = late(move(s, "saad", "2026-12-09", "keep"));
    assert.deepEqual([kept.bookings[0].status, left(kept, "2026-12-10")], ["late_cancelled", [200, 0, 0]]);
    const back = late(move(move(s, "saad", "2026-12-08", "keep"), "fahd", "2026-12-09"));
    assert.deepEqual([back.bookings[0].status, left(back, "2026-12-10")], ["late_cancelled", [200, 0, 0]]);
  }
});
test("النموذج يثبّت ما رآه لحظة فتحه، ويُغلق لو تغيّر، ويأخذ الجديد بعد فتحه من جديد", () => {
  let step = pin.pinStep(null, "v0", false); assert.deepEqual(step, { pinned: null, stale: false });
  step = pin.pinStep(step.pinned, "v0", true); assert.deepEqual(step, { pinned: "v0", stale: false });
  step = pin.pinStep(step.pinned, "v1", true); assert.deepEqual(step, { pinned: "v0", stale: true });
  step = pin.pinStep(step.pinned, "v1", false); assert.deepEqual(pin.pinStep(step.pinned, "v1", true), { pinned: "v1", stale: false });
});

/* ---------- مراجعة أسترا الثانية ---------- */
/** ما يرسله زر التأكيد والبطاقة أُعيد عرضها بحالة جديدة، والنموذج مفتوح منذ `opened`. */
async function pressed(opened: State, now: State, undo: boolean) {
  const sent: Row[] = [], b = now.bookings[0], Box = (undo ? confirm.UndoAttendanceBox : confirm.WaiveFeeBox) as any, buttons: any[] = [];
  const walk = (x: any): void => { if (Array.isArray(x)) x.forEach(walk); else if (x?.props) { if (x.type === "button") buttons.push(x); walk(x.props.children); } };
  walk(Box({ b, state: now, today: "2026-12-10", seen: (confirm as any).bookingSeen?.(opened, opened.bookings[0], "2026-12-10"), reason: "اتفاق مع فهد", onReason() {}, onClose() {}, act: async (_a: string, _i: string, d: Row) => { sent.push(d); return true; } }));
  await buttons.at(-1).props.onClick(); return sent[0];
}
test("أسترا 2: تأكيد إلغاء بقي مفتوحًا وتحدّثت بياناته بعد البيع: يُرفض، وسعد 200.00", async () => {
  for (const undo of [true, false]) {
    const s = mark(book(services(), "2026-12-05", "2026-12-04"), undo, "2026-12-05T17:00:00Z"), sold = move(s, "saad", "2026-12-09"), data = await pressed(s, sold, undo);
    assert.throws(() => raw(sold, "booking.fee.waive", data, NOW, s.bookings[0].id, employee), MOVED);
    assert.deepEqual(left(sold, "2026-12-10"), [0, 200, 0]);
    const open = move(sold, "fahd", "2026-12-09T10:00:00Z"), late = await pressed(sold, open, undo);
    assert.throws(() => raw(open, "booking.fee.waive", late, NOW, s.bookings[0].id, employee), MOVED, "رجع لفهد");
  }
});
test("أسترا 3: مصروف منسي وخدمة 171.50 اختير لهما سعد ووصلا بعد البيع لناصر: يُرفضان والأرصدة صفر، ومن شاشة جديدة يُقبلان", () => {
  const s = move(services(), "saad", "2026-12-08"), sold = move(s, "nasser", "2026-12-15"), ownership = ownershipNow(s);
  const orders: [string, Record<string, any>][] = [["expense.save", expense("علاج سعد", "2026-12-04", { billedOwner: "current" })], ["service.record", { serviceId: "hoof_service", horseId: H, date: "2026-12-04", quantity: 2, expectedUnitPrice: 85.75, billedOwner: "current" }]];
  for (const [action, data] of orders) {
    assert.throws(() => raw(sold, action, { ...data, ownership }, "2026-12-15T10:00:00Z"), MOVED);
    assert.deepEqual(left(sold, "2026-12-15"), [0, 0, 0]);
    assert.deepEqual(left(run(sold, action, data, "2026-12-15T10:00:00Z"), "2026-12-15"), [0, 0, action === "expense.save" ? 100 : 171.5]);
  }
});
test("أسترا 4: إلغاء حجز قادم 200.00 بسبب «اتفاق مع فهد» وصل بعد انتقاله إلى سعد: يُرفض ويبقى مؤكدًا بلا أثر عند سعد", () => {
  const s = book(services(), "2026-12-20", "2026-12-04"), sold = move(s, "saad", "2026-12-09");
  assert.throws(() => raw(sold, "booking.cancel", { expectedFee: 0, reason: "اتفاق مع فهد", ownership: ownershipNow(s) }, NOW, s.bookings[0].id, employee), MOVED);
  assert.deepEqual([sold.bookings[0].status, sold.bookings[0].ownerId, sold.bookings[0].price, left(sold, "2026-12-10")], ["confirmed", "saad", 200, [0, 0, 0]]);
  const now = run(sold, "booking.cancel", { expectedFee: 0, reason: "صيانة" }, NOW, s.bookings[0].id, employee), kind = bookingTransition(sold.bookings[0], now.bookings[0])!;
  assert.deepEqual([bookingEvent(kind, "st", "b", now.bookings[0]).ownerId, bookingEvent(kind, "st", "b", now.bookings[0]).reason], ["saad", "صيانة"]);
});
test("أسترا 5: رسوم 200.00 أُلغيت قبل البيع في يومه: لا تظهر لسعد ولا وكيله، وتبقى للإدارة", () => {
  for (const attended of [false, true]) {
    let s = mark(book(services(), "2026-12-05", "2026-12-04"), attended, "2026-12-05T15:00:00Z");
    s = run(s, "booking.fee.waive", { reason: "اتفاق مع فهد", ...(attended ? { undo: true } : {}) }, "2026-12-05T16:00:00Z", s.bookings[0].id);
    const sold = move(s, "saad", "2026-12-05T18:00:00Z");
    assert.deepEqual([left(sold, "2026-12-05"), ownerCharges(sold.horses[0])], [[0, 0, 0], []]);
    assert.doesNotMatch(seenBy(sold, "saad"), /اتفاق مع فهد/); assert.match(JSON.stringify(sold.horses[0].serviceCharges), /اتفاق مع فهد/);
    // وما أُلغي بعد البيع مما سُجّل على سعد يراه.
    const own = run(sold, "service.record", { serviceId: "hoof_service", horseId: H, date: "2026-12-05", quantity: 1, expectedUnitPrice: 85.75 }, "2026-12-05T19:00:00Z");
    assert.equal(ownerCharges(run(own, "service.record.cancel", { chargeId: own.horses[0].serviceCharges.at(-1).id, reason: "خطأ" }, "2026-12-05T20:00:00Z", H).horses[0]).length, 1);
  }
});
test("أسترا 6: «كشف طبي» 100.00 صار «علاج سعد» ثم رجع الخيل لفهد وسدد 90.23: على فهد 9.77 باسم محايد", () => {
  let s = move(run(services(), "expense.save", expense("كشف طبي", "2026-12-04"), "2026-12-04"), "saad", "2026-12-08");
  s = run(s, "expense.save", expense("علاج سعد", "2026-12-04"), "2026-12-09", s.expenses[0].id);
  s = pay(move(s, "fahd", "2026-12-15"), 90.23, "2026-12-16");
  assert.deepEqual(left(s, "2026-12-16"), [9.77, 0, 0]);
  const sold = move(s, "nasser", "2026-12-20", "keep");
  for (const text of [seenBy(s, "fahd"), JSON.stringify(sold.activities.find((x) => x.id === transferredAccountId(H, "fahd")))]) { assert.doesNotMatch(text, /علاج سعد/); assert.match(text, new RegExp(EXPENSE_BEFORE_TRANSFER)); }
  assert.doesNotMatch(JSON.stringify(visibleState(s, eye("fahd"))), /nameOwner|recordedFor/, "صاحب الاسم لا يصل جهاز مالك");
});
test("أسترا 7: مصروف وبيع بالطابع الزمني نفسه: 100.00 على سعد وسدد 40.50، والاسم محايد وليس في سجل علاجه", () => {
  const T = "2026-12-10T09:00:00.000Z", s = pay(move(run(services(), "expense.save", expense("علاج فهد", "2026-12-10"), T), "saad", T), 40.5, "2026-12-11");
  assert.deepEqual(left(s, "2026-12-11"), [0, 59.5, 0]);
  assert.doesNotMatch(seenBy(s, "saad"), /علاج فهد/); assert.deepEqual(s.horses[0].careLog, []);
  // و«يبقى» بالطابع نفسه: ما سُجّل قبل البيع في معاملته على فهد (بند 6).
  assert.deepEqual(left(move(run(services(), "expense.save", expense("علاج فهد", "2026-12-10"), T), "saad", T, "keep"), "2026-12-10"), [100, 0, 0]);
});
test("أسترا 8: مصروف منسي حُمّل على فهد باختيار، ورجع الخيل إليه، وصُحّحت تكلفته إلى 120.50: الاسم والاختيار كما هما، وعليه 30.27", () => {
  let s = run(move(services(), "saad", "2026-12-08"), "expense.save", expense("علاج فهد", "2026-12-04", { billedOwner: "previous" }), "2026-12-10");
  s = move(s, "fahd", "2026-12-12");
  s = pay(run(s, "expense.save", expense("علاج فهد", "2026-12-04", { cost: 120.5, billedOwner: "" }), "2026-12-13", s.expenses[0].id), 90.23, "2026-12-14");
  assert.deepEqual([left(s, "2026-12-14"), s.expenses[0].billedOwner], [[30.27, 0, 0], "previous"]);
  assert.match(seenBy(s, "fahd"), /علاج فهد/); assert.doesNotMatch(seenBy(s, "fahd"), new RegExp(EXPENSE_BEFORE_TRANSFER));
});
test("أسترا 9: معاينة البيع الثاني: الحجز الفائت باسم فهد، ورسومه على ناصر في «ينتقل» وعلى سعد في «يبقى»", () => {
  const s = move(book(services(), "2026-12-14", "2026-12-04"), "saad", "2026-12-15"), says = (ownerTransfer: string) => ownerChangeWarning(s, { ...s.horses[0], ...form("nasser"), ownerTransfer }, "2026-12-16", "admin").replace(/[⁦-⁩]/g, "");
  assert.match(says("move"), /تبقى باسم فهد: 1 .*يُحتسب على ناصر/); assert.match(says("keep"), /تبقى باسم فهد: 1 .*يُحتسب على سعد/);
  for (const [choice, want] of [["move", [0, 0, 200]], ["keep", [0, 200, 0]]] as const) assert.deepEqual(left(mark(move(s, "nasser", "2026-12-16", choice), true, "2026-12-17"), "2026-12-17"), want);
});
test("أسترا 1: ديسمبر مقفل: على فهد 119.86 في التقرير والتصدير قبل البيع في يناير وبعده وبعد فتحه وإقفاله، ويناير على ناصر 119.86", () => {
  let s = run(book(services(), "2026-12-29", "2026-12-04"), "finance.rollover", {}, "2026-12-05");
  s = run(move(s, "saad", "2026-12-10", "keep"), "finance.rollover", {}, "2027-01-01");
  s = run(move(s, "fahd", "2027-01-02"), "finance.reopen", { month: "2026-12", reason: "حضور منسي" }, "2027-01-03");
  s = mark(s, true, "2027-01-03T10:00:00Z");
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 80.14, paidAt: "2026-12-30", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "2027-01-03T11:00:00Z", H);
  s = run(s, "finance.reclose", { month: "2026-12" }, "2027-01-04");
  const report = (x: State) => JSON.stringify(x.financialPeriods.find((p) => p.id === "2026-12")!.summary), rows = (x: State) => { mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-07T12:00:00Z") }); try { return JSON.stringify(horseSheet(x, "2026-12")); } finally { mock.timers.reset(); } };
  const saved = report(s), file = rows(s), sold = move(s, "nasser", "2027-01-06");
  assert.match(file, /119\.86/);
  const again = run(run(sold, "finance.reopen", { month: "2026-12", reason: "مراجعة" }, "2027-01-07"), "finance.reclose", { month: "2026-12" }, "2027-01-07");
  for (const x of [sold, again]) { assert.equal(rows(x), file); assert.deepEqual(left(x, "2027-01-07"), [0, 0, 119.86]); }
  assert.equal(report(sold), saved); assert.equal(report(again), saved);
});
