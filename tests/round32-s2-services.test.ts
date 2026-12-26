// إسطبلي (الجولة ٣٢، المسار S2: واجهة الخدمات): تأكيد «لم يحضر» و«حضر» وإلغاء رسوم عدم الحضور (C-01، الصف 189 وأحكام المدير)،
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// ورفض الحجز بسبب (C-13)، وحجز مالك الخيل (C-39، الصف 177)، و«حجوزاتي» بعد نقل الخيل (N-09)، ووحدات الأسعار (C-06، الصف 67)،
// و«تنتظر التأكيد» والعنوان (C-09، الصف 65)، والمعلّق من أيام سابقة (C-02)، و«لم تتم» (V-10)، والمبالغ بمنزلتين (E-16).
import { ownBookingsOrder } from "../src/list-order";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { bookingPolicy } from "../functions/src/services";
import { AttendanceBox, AttendanceButtons, FeeWaiverLine, RejectBox, WaiveFeeBox, attendanceConfirmText, canWaiveFee } from "../src/booking-confirm";
import { actionLabel } from "../src/action-labels";
import { actionDoneText } from "../src/app-rules";
import { bookingMessage } from "../src/whatsapp-messages";
import { priceText, unitText } from "../src/service-copy";
import { earlierPending, executionLabel, pendingServicesThrough, serviceDayTitle } from "../src/service-day";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

/** نص بلا علامات العزل الاتجاهي التي تحيط بالأرقام. */
const plain = (text: string) => text.replace(/[⁦-⁩‎‏]/g, "");
/** كل عناصر HTML في شجرة عنصر (بلا مكوّنات). */
function hostElements(node: ReactNode, out: ReactElement<any>[] = []): ReactElement<any>[] {
  if (Array.isArray(node)) { for (const x of node) hostElements(x, out); return out; }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<any>;
  if (typeof el.type === "string") out.push(el);
  hostElements(el.props?.children, out);
  return out;
}
const textOf = (node: ReactNode): string => Array.isArray(node) ? node.map(textOf).join("")
  : isValidElement(node) ? textOf((node as ReactElement<any>).props.children) : node == null || typeof node === "boolean" ? "" : String(node);
const buttons = (node: ReactNode) => hostElements(node).filter((x) => x.type === "button");
const button = (node: ReactNode, label: string) => {
  const found = buttons(node).find((x) => plain(textOf(x.props.children)) === label);
  assert.ok(found, "الزر " + label);
  return found!;
};
/** أمر يُسجَّل ولا ينتهي حتى يُطلب (لاختبار الضغط المزدوج أثناء انتظار الخادم). */
function recorder(result = true) {
  const calls: [string, string | undefined, Record<string, any> | undefined][] = [];
  let finish: () => void = () => {};
  const done = new Promise<void>((resolve) => { finish = resolve; });
  const act = async (action: string, id?: string, data?: Record<string, any>) => { calls.push([action, id, data]); await done; return result; };
  return { calls, act, finish };
}

const visitorBooking: Row = { id: "b1", who: "visitor", visitorId: "v1", visitorName: "سارة", serviceName: "ركوب الخيل", date: "2026-12-11", time: "17:00",
  price: 150, policy: { freeHours: 12, noShow: "percent", percent: 50 }, status: "confirmed" };
const ownerBooking: Row = { ...visitorBooking, id: "b2", who: "owner", ownerId: "o1", ownerName: "فهد", horseId: "h1", horseName: "نجمة", visitorId: undefined, visitorName: undefined };
const freeBooking: Row = { ...ownerBooking, id: "b3", price: 0 };
const app = readFileSync("src/App.tsx", "utf8");
const services = readFileSync("src/services-ui.tsx", "utf8");

/* ---------------- C-01: التأكيد قبل «لم يحضر» و«حضر» ---------------- */

/** ما تثبّته بطاقة الحجز لحظة فتح التأكيد (T-153). */
const SEEN = { ownership: { h1: 0 } };
test("C-01: نص التأكيد بالصيغ الثلاث (زائر، مالك خيل إلى كشف خيله، بلا رسوم) والمبلغ نفسه الذي يضيفه الخادم", () => {
  const noShowVisitor = attendanceConfirmText(visitorBooking, false);
  assert.equal(noShowVisitor.title, "تسجيل عدم الحضور");
  assert.equal(plain(noShowVisitor.body), "سيُسجَّل «لم يحضر» على سارة، وتُضاف عليه رسوم عدم حضور 75.00 ر.س، ولا يستطيع الحجز حتى يدفعها في الإسطبل.");
  assert.equal(noShowVisitor.button, "تسجيل عدم الحضور");
  assert.equal(plain(attendanceConfirmText(ownerBooking, false).body), "سيُسجَّل «لم يحضر» على فهد، وتُضاف رسوم عدم حضور 75.00 ر.س إلى كشف حساب «نجمة».");
  assert.equal(attendanceConfirmText(freeBooking, false).body, "سيُسجَّل «لم يحضر» على فهد، بلا رسوم.");
  const attended = attendanceConfirmText(visitorBooking, true);
  assert.deepEqual([attended.title, plain(attended.body), attended.button],
    ["تسجيل الحضور", "سيُسجَّل «حضر» على سارة، ويُضاف عليه سعر الجلسة 150.00 ر.س.", "تسجيل الحضور"]);
  assert.equal(plain(attendanceConfirmText(ownerBooking, true).body), "سيُسجَّل «حضر» على فهد، ويُضاف سعر الجلسة 150.00 ر.س إلى كشف حساب «نجمة».");
  assert.equal(attendanceConfirmText(freeBooking, true).body, "سيُسجَّل «حضر» على فهد، والجلسة بلا رسوم.");
  // سياسة «بلا رسوم» لعدم الحضور: التأكيد يقول ذلك، والحضور ما زال بسعر الجلسة.
  const noFee = { ...visitorBooking, policy: { freeHours: 12, noShow: "none", percent: 0 } };
  assert.equal(attendanceConfirmText(noFee, false).body, "سيُسجَّل «لم يحضر» على سارة، بلا رسوم.");
});

test("C-01: الضغطة الأولى على «لم يحضر» أو «حضر» لا ترسل booking.attendance؛ تفتح التأكيد فقط", () => {
  const asked: boolean[] = [];
  const tree = AttendanceButtons({ onAsk: (attended) => asked.push(attended) });
  const [noShow, attended] = buttons(tree);
  assert.deepEqual([textOf(noShow.props.children), textOf(attended.props.children)], ["لم يحضر", "حضر"]);
  noShow.props.onClick();
  attended.props.onClick();
  assert.deepEqual(asked, [false, true]);
  // في بطاقة الحجز: الزران يفتحان الخطوة، والأمر لا يُرسل إلا من AttendanceBox.
  assert.match(services, /<AttendanceButtons onAsk=\{\(attended\) => open\(attended \? "attended" : "no_show"\)\} \/>/);
  assert.doesNotMatch(services, /"booking\.attendance"/, "لا إرسال مباشر في services-ui.tsx");
  assert.equal((readFileSync("src/booking-confirm.tsx", "utf8").match(/"booking\.attendance"/g) || []).length, 1);
});

test("C-01: التأكيد يرسل booking.attendance مرة واحدة ولو ضُغط مرتين، و«تراجع» لا يرسل شيئًا", async () => {
  for (const attended of [false, true]) {
    const { calls, act, finish } = recorder();
    let closed = 0;
    const box = AttendanceBox({ b: ownerBooking, seen: SEEN, attended, act, onClose: () => closed++ });
    button(box, "تراجع").props.onClick();
    assert.deepEqual([calls.length, closed], [0, 1], "تراجع");
    const confirm = button(box, attended ? "تسجيل الحضور" : "تسجيل عدم الحضور");
    const first = confirm.props.onClick(), second = confirm.props.onClick();
    finish();
    await Promise.all([first, second]);
    assert.deepEqual(calls, [["booking.attendance", "b2", { attended, ...SEEN }]]);
    assert.equal(closed, 2, "يُغلق بعد النجاح");
  }
  const html = plain(renderToStaticMarkup(createElement(AttendanceBox, { b: visitorBooking, seen: SEEN, attended: false, act: async () => true, onClose: () => {} })));
  assert.match(html, /<b>تسجيل عدم الحضور<\/b><p>سيُسجَّل «لم يحضر» على سارة، وتُضاف عليه رسوم عدم حضور 75\.00 ر\.س/);
  assert.match(html, /class="button danger svc-small">تسجيل عدم الحضور</);
  // فشل الخادم: يبقى التأكيد مفتوحًا.
  const failed = recorder(false);
  let closed = 0;
  const pending = button(AttendanceBox({ b: visitorBooking, seen: SEEN, attended: true, act: failed.act, onClose: () => closed++ }), "تسجيل الحضور").props.onClick();
  failed.finish();
  await pending;
  assert.equal(closed, 0);
});

/* ---------------- C-01: «إلغاء رسوم عدم الحضور» ---------------- */

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const guest: Actor = { uid: "u_guest", role: "visitor", displayName: "ضيف" };
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `r32s2_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), data.who === "owner" ? "owner" : "visitor").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const H = "r32s2_horse";
function stable() {
  const s0 = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
  const s = applyCommand(s0, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-12-01T09:00:00Z");
  return applyCommand(s, admin, { action: "service.save", requestId: "r32s2_ride", data: ride }, "2026-12-01T09:00:00Z");
}
const last = (s: State) => s.bookings[s.bookings.length - 1].id as string;
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
function visitorNoShow() {
  let s = run(stable(), guest, "booking.create", { serviceId: "r32s2_ride", date: "2026-12-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = last(s);
  s = run(s, admin, "booking.review", { decision: "confirm" }, id);
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  return { s, id };
}
function ownerNoShow() {
  let s = run(stable(), employee, "booking.create", { serviceId: "r32s2_ride", who: "owner", horseId: H, date: "2026-12-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = last(s);
  s = run(s, employee, "booking.attendance", { attended: false }, id, "2026-12-11T14:05:00Z");
  return { s, id };
}

test("C-01: «إلغاء الرسوم» لإدارة الإسطبل والموظف (D-128، P-031)، في «لم يحضر» برسوم غير مسددة؛ مخفي بعد الدفع أو الإلغاء", () => {
  const today = "2026-12-12";
  for (const make of [visitorNoShow, ownerNoShow]) {
    const { s, id } = make();
    const b = bk(s, id);
    assert.equal(b.status, "no_show");
    assert.equal(canWaiveFee(s, "admin", b, today), true, "مالك الإسطبل أو نائبه");
    assert.equal(canWaiveFee(s, "employee", b, today), true, "الموظف");
    for (const role of ["owner", "viewer", "visitor", undefined]) assert.equal(canWaiveFee(s, role, b, today), false, String(role));
    // بعد الإلغاء: لا زر، وسطر الإلغاء بسببه.
    const after = run(s, admin, "booking.fee.waive", { reason: "ظرف صحي" }, id, "2026-12-12T09:00:00Z");
    assert.equal(canWaiveFee(after, "admin", bk(after, id), today), false, "أُلغيت");
    assert.equal(renderToStaticMarkup(createElement(FeeWaiverLine, { b: bk(after, id) })),
      '<p class="svc-line muted" role="note">أُلغيت رسوم عدم الحضور: ظرف صحي</p>');
    assert.equal(renderToStaticMarkup(createElement(FeeWaiverLine, { b })), "", "بلا إلغاء لا سطر");
  }
  // رسوم دُفعت (بأي جزء): لا زر أصلًا.
  const { s, id } = visitorNoShow();
  const paid = run(s, admin, "visitor.payment", { amount: 10, method: "cash" }, s.visitorAccounts[0].id, "2026-12-12T09:00:00Z");
  assert.equal(canWaiveFee(paid, "admin", bk(paid, id), "2026-12-12"), false);
  // حجز حضر أو مؤكد: لا زر.
  assert.equal(canWaiveFee(s, "admin", { ...bk(s, id), status: "attended" }, "2026-12-12"), false);
  // في بطاقة الحجز: الزر يتبع canWaiveFee بصفة العضو، والجدول يمرر الصفة.
  assert.match(services, /const waivable = !shown && !waived && canWaiveFee\(state, role, b, today\);/);
  assert.match(services, /\{waivable && <button type="button" className="button outline svc-small" onClick=\{\(\) => open\("waive"\)\}>\{message\("waiveFeeButton"\)\}<\/button>\}/);
  assert.match(services, /<ManagerBookings stableName=\{stableName\} state=\{state\} act=\{act\} role=\{actor\.role\} \/>/);
});

test("C-01: صندوق إلغاء الرسوم: العنوان والنص والسبب الإلزامي، ويرسل booking.fee.waive مرة واحدة بالسبب", async () => {
  const b = { ...visitorBooking, status: "no_show", fee: 75 };
  const html = plain(renderToStaticMarkup(createElement(WaiveFeeBox, { b, seen: SEEN, reason: "", onReason: () => {}, act: async () => true, onClose: () => {} })));
  assert.match(html, /<b>إلغاء رسوم عدم الحضور<\/b><p>تُلغى رسوم عدم الحضور 75\.00 ر\.س عن سارة، ويصله السبب في إشعار\.<\/p>/);
  assert.match(html, /<span>سبب الإلغاء \(إلزامي\)<\/span><input maxLength="200" required="" value=""\/>/);
  assert.match(html, /<button type="button" class="button danger svc-small" disabled="">إلغاء الرسوم<\/button>/, "بلا سبب: معطّل");
  const empty = recorder();
  await button(WaiveFeeBox({ b, seen: SEEN, reason: "  ", onReason: () => {}, act: empty.act, onClose: () => {} }), "إلغاء الرسوم").props.onClick();
  assert.equal(empty.calls.length, 0, "سبب فارغ لا يُرسل");
  const { calls, act, finish } = recorder();
  let closed = 0;
  const confirm = button(WaiveFeeBox({ b, seen: SEEN, reason: " ظرف صحي ", onReason: () => {}, act, onClose: () => closed++ }), "إلغاء الرسوم");
  const first = confirm.props.onClick(), second = confirm.props.onClick();
  finish();
  await Promise.all([first, second]);
  assert.deepEqual(calls, [["booking.fee.waive", "b1", { reason: "ظرف صحي", ...SEEN }]]);
  assert.equal(closed, 1);
  // رسالة النجاح واسم العملية في سجل العمليات.
  assert.equal(actionDoneText("booking.fee.waive"), "أُلغيت الرسوم");
  assert.equal(actionLabel("booking.fee.waive"), "إلغاء رسوم عدم الحضور");
  // سطر الإلغاء في خدمات الخيل (كشف المالك) لرسوم أُلغيت.
  assert.match(services, /c\.feeWaived \? message\("waiveFeeLine", \{ reason: c\.cancelReason \|\| "" \}\)/);
});

/* ---------------- C-13: رفض الحجز بسبب ---------------- */

test("C-13: «رفض» يفتح صندوقًا بسبب اختياري يُرسل إلى booking.review، والسبب في نص واتساب", async () => {
  const b = { ...visitorBooking, status: "pending" };
  const html = renderToStaticMarkup(createElement(RejectBox, { b, reason: "", onReason: () => {}, act: async () => true, onClose: () => {} }));
  assert.match(html, /<span>سبب الرفض \(اختياري\)<\/span>/);
  assert.doesNotMatch(html, /required/);
  for (const [reason, sent] of [["", ""], [" الميدان مغلق ", "الميدان مغلق"]]) {
    const { calls, act, finish } = recorder();
    const pending = button(RejectBox({ b, reason, onReason: () => {}, act, onClose: () => {} }), "رفض").props.onClick();
    finish();
    await pending;
    assert.deepEqual(calls, [["booking.review", "b1", { decision: "reject", reason: sent }]]);
  }
  assert.match(services, /<button type="button" className="button outline svc-small" onClick=\{\(\) => open\("reject"\)\}>\{message\("decline"\)\}<\/button>/);
  assert.doesNotMatch(services, /decision: "reject" \}\)/, "لا رفض بضغطة واحدة");
  const rejected = { ...b, status: "rejected", rejectReason: "الميدان مغلق" };
  const text = bookingMessage("rejected", "الفرسان", rejected);
  assert.match(text, /\. السبب: الميدان مغلق\. يسعدنا اختيار موعد آخر يناسبك\.$/);
  assert.doesNotMatch(bookingMessage("rejected", "الفرسان", b), /السبب/);
});

/* ---------------- C-39 وN-09: صفحة الخدمات لمالك الخيل ووكيله ---------------- */

test("C-39 (الصف 177): مالك الخيل ووكيله بلا نموذج حجز؛ سطر واتساب و«حجوزاتي» بحجوزاتهما السابقة", () => {
  const page = services.slice(services.indexOf("export function ServicesPage("), services.indexOf("/* ======================= Horse services"));
  assert.match(page, /if \(!staffView\)\s*return \(/);
  assert.match(page, /<p className="svc-tip svc-owner-whatsapp">\{message\("ownerBookingViaWhatsapp"\)\}<\/p>/);
  assert.match(page, /<MyBookings state=\{state\} act=\{act\} markVisits \/>/);
  assert.doesNotMatch(page, /mode="owner"/);
  assert.doesNotMatch(page, /bookAVisit2/);
  assert.equal(ar.ownerBookingViaWhatsapp, "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب، وحجوزاته السابقة تبقى في «حجوزاتي».");
  // الجولة والتعليمات: لا «احجز موعدًا» لمالك الخيل.
  const tour = readFileSync("src/tour-steps.ts", "utf8");
  assert.match(tour, /targets: \["\.svc-owner-whatsapp", "\.svc-sec"\], title: t\("myBookings"\),\s*body: t\("ownerBookingViaWhatsapp"\)/);
  assert.doesNotMatch(tour, /svcTabsButtonBookAVisit/);
  const help = readFileSync("src/help-content.ts", "utf8");
  assert.doesNotMatch(help, /horseOwnersSelectTheirHorseReadAnd/);
  assert.match(help, /t\("ownerBookingViaWhatsapp"\),[\s\S]{0,120}"roles": \[\s*"owner",\s*"viewer"\s*\]/);
});

test("N-09: «حجوزاتي» تعرض حجز الخيل لمالكه الحالي وحده، ولا تعرضه للمالك السابق", () => {
  let s = run(stable(), employee, "booking.create", { serviceId: "r32s2_ride", who: "owner", horseId: H, date: "2026-12-20", time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = last(s);
  const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
  const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
  assert.deepEqual(visibleState(s, fahad).bookings.map((b) => b.id), [id]);
  const h = s.horses.find((x) => x.id === H)!;
  s = run(s, admin, "horse.save", { ...h, ownerId: "saad", ownerTransfer: "move" }, H);
  assert.deepEqual(visibleState(s, fahad).bookings.map((b) => b.id), [], "المالك السابق");
  const mine = visibleState(s, saad);
  assert.deepEqual(mine.bookings.map((b) => b.id), [id], "المالك الحالي");
  // «حجوزاتي» تعرض قائمة الحالة كما هي، و«ليس حجزك» لا يظهر للمالك الحالي (الحجز باسمه وخيله خيله).
  // إسطبلي (D-127): الترتيب صار في ownBookingsOrder (الملغي والمرفوض تحت القائم)، ولا يُسقط حجزًا.
  assert.match(services, /const list = ownBookingsOrder\(state\.bookings \|\| \[\]\)/);
  assert.deepEqual(ownBookingsOrder(mine.bookings).map((b) => b.id), [id]);
  const b = mine.bookings[0];
  assert.equal(b.ownerId, "saad");
  assert.ok(mine.horses.some((x) => x.id === b.horseId && x.ownerId === b.ownerId));
});

/* ---------------- C-06: وحدات الأسعار ---------------- */

test("C-06 (الصف 67): «لكل جلسة» و«لكل مرة» و«شهريًا» من مفتاح واحد، ولا «للجلسة» ولا «/ » ولا «حسب الاستخدام»", () => {
  assert.equal(unitText({ id: "s", kind: "booking" }), "لكل جلسة");
  assert.equal(unitText({ id: "s", kind: "horse", billing: "per_use", unit: "day" }), "لكل يوم", "إسطبلي (العطل 39، D-131): سعر الخدمة بوحدتها");
  assert.equal(unitText({ id: "s", kind: "horse", billing: "per_use", unit: "time" }), "لكل مرة");
  assert.equal(unitText({ id: "s", kind: "horse", billing: "monthly" }), "شهريًا");
  assert.equal(plain(priceText({ id: "s", kind: "booking" }, 100)), "100.00 ر.س لكل جلسة");
  assert.equal(plain(priceText({ id: "s", billing: "per_use", unit: "session" }, 1250.5)), "1,250.50 ر.س لكل جلسة");
  assert.equal(plain(priceText({ id: "s", billing: "per_use", unit: "time" }, 1250.5)), "1,250.50 ر.س لكل مرة");
  assert.equal(plain(priceText({ id: "s", billing: "monthly" }, 300)), "300.00 ر.س شهريًا");
  for (const file of ["src/services-ui.tsx", "src/service-requests.tsx", "src/service-copy.ts"]) {
    const source = readFileSync(file, "utf8");
    for (const banned of [/message\("session"\)/, /"perMonth"/, /`\/ \$\{/, /servicesuiText2\b/, /servicesuiText12\b/, /t\("per"\)/]) assert.doesNotMatch(source, banned, file + " " + banned);
  }
  const values = Object.values(ar).join("\n");
  assert.doesNotMatch(values, /حسب الاستخدام/);
  for (const key of ["perSessionUnit", "perUseUnit", "monthlyUnit", "amountPerSession", "amountPerUse", "amountMonthly", "perUse2"] as const)
    assert.doesNotMatch(ar[key], /للجلسة|\/ |بالشهر|بالمرة/, key);
  assert.equal(ar.perUse2, "حسب عدد المرات");
});

test("E-16: مبالغ الخدمات بمنزلتين (money = displayAmount)", () => {
  assert.match(services, /const money = displayAmount;/);
  assert.doesNotMatch(services, /maximumFractionDigits: 2 \}\)/);
});

/* ---------------- C-09 وC-02 وV-10: «خدمات اليوم» ---------------- */

function scheduled(): State {
  const s = emptyState();
  const row = (day: string, pending: boolean, extra: Record<string, unknown> = {}) => ({ id: "schedule_walk_" + day, source: "scheduled", serviceId: "walk", name: "تمشية آلية",
    scheduledFor: day, date: day, time: "08:00", pending, version: 0, ...extra });
  s.horses = [
    { id: "h1", name: "نجمة", ownerId: "o1", serviceCharges: [row("2026-12-01", true), row("2026-12-02", false), row("2026-12-03", true), row("2026-12-04", true)] },
    { id: "h2", name: "ريح", ownerId: "o2", serviceCharges: [row("2026-12-03", true), row("2026-12-05", true), row("2026-12-02", true, { cancelled: true })] },
  ];
  return s;
}

test("C-09 (الصف 65): الموعد المجدول المعلّق «تنتظر التأكيد»؛ «بانتظار التأكيد» لطلب المالك؛ والعنوان يتبع التاريخ", () => {
  assert.equal(executionLabel({ id: "r", pending: true }), "تنتظر التأكيد");
  assert.equal(en.pendingConfirmationScheduled, "Pending confirmation");
  assert.equal(ar.awaitingConfirmation, "بانتظار التأكيد", "طلب المالك كما هو");
  assert.equal(serviceDayTitle("2026-12-04", "2026-12-04"), "خدمات اليوم");
  assert.equal(plain(serviceDayTitle("2026-12-01", "2026-12-04")), "خدمات 01/12/2026");
  const day = readFileSync("src/service-day.tsx", "utf8");
  assert.match(day, /<h2>\{serviceDayTitle\(day,today\)\}<\/h2>/);
  assert.match(day, /\{t\("pendingConfirmationScheduled"\)\}<\/p>/);
  assert.doesNotMatch(day, /awaitingConfirmation/);
  // بطاقة «خدمات اليوم» لمالك الخيل تستعمل executionLabel نفسها.
  assert.match(readFileSync("src/owner-collection.tsx", "utf8"), /executionLabel\(x\.record\)/);
});

test("C-02: الشريحة تعدّ كل معلّق حتى اليوم، والرأس يذكر «{n} من أيام سابقة» ويفتح أقدمها", () => {
  const s = scheduled();
  assert.equal(pendingServicesThrough(s, "2026-12-04").length, 4, "01 و03 (اثنان) و04؛ لا المنفّذ ولا الملغى ولا القادم");
  assert.deepEqual(earlierPending(s, "2026-12-04", "2026-12-04"), { count: 3, oldest: "2026-12-01" });
  assert.deepEqual(earlierPending(s, "2026-12-04", "2026-12-01"), { count: 2, oldest: "2026-12-03" }, "اليوم المعروض لا يُعد");
  assert.deepEqual(earlierPending(emptyState(), "2026-12-04", "2026-12-04"), { count: 0, oldest: "" });
  assert.equal(plain(ar.fromEarlierDays.replace("{n}", "3")), "3 من أيام سابقة");
  assert.match(app, /<b>\{displayNumber\(pendingServicesThrough\(s,inventoryDay\)\.length\)\}<\/b><span className="chip-label">\{message\("servicesToConfirm"\)\}<\/span>/);
  const day = readFileSync("src/service-day.tsx", "utf8");
  assert.match(day, /\{earlier\.count>0 && <button type="button" className="text-link service-day-earlier" onClick=\{\(\)=>setDay\(earlier\.oldest\)\}>\{t\("fromEarlierDays",\{n:displayNumber\(earlier\.count\)\}\)\}<\/button>\}/);
});

test("V-10: «لم تتم» بشكل زر الخطر، و«تأكيد التنفيذ» الزر الرئيسي، فلا يتشابهان", () => {
  const day = readFileSync("src/service-day.tsx", "utf8");
  assert.match(day, /<button className=\{waiting\(r\)\?"button":"button outline"\}[\s\S]{0,120}?>\{waiting\(r\)\?t\("confirmServiceDone"\):t\("correct"\)\}<\/button>/);
  // إسطبلي (C-18): الزران داخل نموذج التأكيد نفسه، فـ«لم تتم» لا يرسله.
  assert.match(day, /<button type="button" className="button danger" disabled=\{busy\} onClick=\{\(\)=>\{setTimes\(null\);setEdit\("skip"\);\}\}>\{t\("notDone"\)\}<\/button>/);
});
