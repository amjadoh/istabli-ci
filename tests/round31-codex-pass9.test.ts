// إسطبلي (الجولة ٣١، مراجعة): التحقق بالاختبار من ملاحظات Codex التاسعة (dl/r31i-codex-review.md، الفرق 7f22ac5..cd5dafe). Codex لم يشغّل شيئًا.
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// الثلاث كلها خارج الجولة (سلوك قائم قبل الجولة ٣١، الإيداعات 316a099 و5a28186 و86815eb)، وكلها صنف ٢، فتُعلَّم todo بصفوف الجولة ٣٢.
// إسطبلي (الجولة ٣٢): نُفّذت الصفوف N-08 وN-09 وN-10، فأُزيل todo وأُعيدت كتابة التأكيدات بالأحكام.
// الوقائع (الأرقام) مثبتة في سطور [r31-cx9] قبل التأكيد المتوقع.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount } from "../functions/src/accounts";
import { bookingPolicy, visitorBalance } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const fahadAsVisitor: Actor = { uid: "u_fahad", role: "visitor", displayName: "فهد" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx9_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx9] ${label}: ${JSON.stringify(value)}`);
const stable = () => Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const result = (fn: () => unknown) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const claim = (s: State, owner: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === owner)
  .reduce((n, h) => n + horseAccount(s, h, day, "2027-01-31").items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `cx9_b_${++n}`, id, data: action === "booking.create" && !("expectedPolicy" in data)
    ? { ...data, expectedPolicy: bookingPolicy(s.services.find((x) => x.id === data.serviceId)!, Number(data.expectedPrice || 0), a.role === "visitor" ? "visitor" : "owner").text } : data }, now);
const ride = { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
const base = () => {
  let s = applyCommand(stable(), admin, { action: "horse.save", requestId: H, data: horseData() }, at("2026-12-01"));
  return applyCommand(s, admin, { action: "service.save", requestId: "cx9_svc_ride", data: ride }, at("2026-12-01"));
};
// إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الحجز المؤكد لخيله تنشئه الإدارة (يُؤكَّد مباشرة). كان: فهد يطلب ثم يؤكَّد.
const booked = (date: string) => {
  const s = run(base(), employee, "booking.create", { serviceId: "cx9_svc_ride", horseId: H, date, time: "17:00", acceptPolicy: true, expectedPrice: 150 });
  const id = s.bookings[s.bookings.length - 1].id as string;
  return { s, id };
};
const bk = (s: State, id: string) => s.bookings.find((b) => b.id === id)!;
const checkout = (s: State) => applyCommand(s, admin, { action: "horse.checkout", id: H, requestId: `cx9_out_${++n}`,
  data: { exitDate: "2026-12-10", exitReason: "customer_request" } }, at("2026-12-10"));

// إسطبلي (الجولة ٣١، مراجعة، تحقق Codex التاسع): خارج الجولة (booking.move منذ 316a099، 17 نوفمبر)، صنف ٢: نقل الإدارة لا يُنشئ مبلغًا لا ينشأ
// بدونه (75 نفسها على موعد 12 ديسمبر الأصلي)، والأصل حجز مؤكد يبقى مفتوحًا بعد خروج الخيل.
// إسطبلي (الجولة ٣٢، N-08، الصف 4): أُعيدت كتابته بالحكم: إخراج الخيل يلغي حجوزاته المؤكدة بعد تاريخ الخروج بلا رسوم (ويُبلَّغ صاحبها)،
// فلا تنقله الإدارة ولا يُسجَّل عليه «لم يحضر»، ولا يقع على فهد شيء. كان: النقل يُقبل ويبقى «مؤكد»، ثم 75 على فهد. والإنشاء كما هو.
test("Cx٩-١ (مؤكد، صنف ٢، خارج الجولة): إخراج الخيل يلغي حجزه المؤكد بعد تاريخ الخروج بلا رسوم، فلا يُنقل ولا يُسجَّل عليه عدم الحضور", () => {
  const { s, id } = booked("2026-12-12");
  const out = checkout(s);
  const movedR = result(() => run(out, employee, "booking.move", { date: "2026-12-13", time: "17:00" }, id, "2026-12-11T09:00:00Z"));
  const noShowR = result(() => run(out, employee, "booking.attendance", { attended: false }, id, "2026-12-12T14:05:00Z"));
  const create = result(() => run(out, employee, "booking.create", { serviceId: "cx9_svc_ride", horseId: H, date: "2026-12-13", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-11T09:00:00Z"));
  const facts = [bk(out, id).status, bk(out, id).horseLeft, Number(bk(out, id).charged || 0), claim(out, "fahad", "2026-12-12"), movedR, noShowR, create];
  seen("Cx٩-١ [الحالة بعد الإخراج، خرج الخيل، المحتسب، فهد، نقل الإدارة، عدم الحضور، الإنشاء]", facts);
  assert.deepEqual(facts, ["cancelled", true, 0, 0, "لا يمكن تعديل هذا الحجز", "سجّل الحضور للحجوزات المؤكدة فقط", "الخيل خارج الإسطبل"]);
});

// إسطبلي (الجولة ٣١، مراجعة، تحقق Codex التاسع): خارج الجولة (رؤية الحجز بـb.ownerId منذ 5a28186، 18 نوفمبر)، وهو سؤال المدير المعلّق
// «من يرى الحجز الذي انتقل مع الخيل»، صنف ٢: الوثيقة حجز فهد نفسه بسياسته التي وافق عليها، ولا يظهر له كشف سعد ولا اسمه ولا رصيده. todo (صف N-09).
// إسطبلي (الجولة ٣٢، N-09، حكم المدير): «الحجوزات تُرى بالخيل لا بمن أنشأها»: المالك السابق لا يرى الحجز بعد نقل الخيل، والحالي يراه
// في «حجوزاتي» ورسومه في كشفه. أُعيدت كتابة التأكيد (كان: فهد يرى «لم يحضر» و75).
const saad: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
test("Cx٩-٢ (مؤكد، صنف ٢، خارج الجولة، بحكم المدير): بعد نقل الخيل إلى سعد وعدم الحضور، الرسوم 75 على سعد، وفهد لا يرى الحجز وسعد يراه", () => {
  const { s, id } = booked("2027-01-02");
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = s.horses.find((x) => x.id === H)!;
  const moved = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "cx9_move_owner", data: { ...h, ownerId: "saad", ownerTransfer: "move" } }, at("2026-12-10"));
  const after = run(moved, employee, "booking.attendance", { attended: false }, id, "2027-01-02T14:05:00Z");
  const fahadView = visibleState(after, fahad).bookings.find((b) => b.id === id);
  const facts = [claim(after, "fahad", "2027-01-02"), claim(after, "saad", "2027-01-02"), fahadView?.status, fahadView?.fee,
    Object.keys(fahadView || {}).some((k) => /saad|ownerName|balance/i.test(k) && String((fahadView as any)[k]).includes("سعد"))];
  seen("Cx٩-٢ [فهد، سعد، حالة الحجز عند فهد، الرسوم عند فهد، اسم سعد في الوثيقة]", facts);
  assert.deepEqual(facts, [0, 75, undefined, undefined, false]);
  assert.equal(fahadView, undefined);
  const saadView = visibleState(after, saad).bookings.find((b) => b.id === id);
  assert.deepEqual([saadView?.status, saadView?.fee, saadView?.ownerId], ["no_show", 75, "saad"]);
});

// إسطبلي (الجولة ٣١، مراجعة، تحقق Codex التاسع): خارج الجولة (شرط الرصيد في booking.move للزائر وحده منذ 86815eb، 18 نوفمبر؛ والإنشاء
// يفحص حساب الزيارات للمالك منذ 5a28186)، صنف ٢: لا مبلغ يتغير، ونقل الموعد يحرر مكانًا ويأخذ مكانًا. todo (صف N-10).
// إسطبلي (الجولة ٣٢، N-10 وC-39): نقل الموعد يفحص حساب زيارات العضو نفسه أيًّا كان نوع الحجز. حجز الخيل تنشئه الإدارة (مالك الخيل لا
// ينشئ حجزًا، الصف 177)، وإنشاء فهد يُرفض برسالة واتساب بدل رسالة الرسوم.
test("Cx٩-٣ (مؤكد، صنف ٢، خارج الجولة): زائر صار مالكًا وعليه رسوم عدم حضور زيارة 75 لا ينقل حجز خيله بنفسه، والإنشاء يُرفض له", () => {
  // فهد زائر أولًا: زيارة مؤكدة يوم 11 ديسمبر.
  let s = run(base(), fahadAsVisitor, "booking.create", { serviceId: "cx9_svc_ride", date: "2026-12-11", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-09T09:00:00Z");
  const visit = s.bookings[s.bookings.length - 1].id as string;
  s = run(s, admin, "booking.review", { decision: "confirm" }, visit, "2026-12-09T09:00:00Z");
  // صار مالكًا (الخيل باسمه، والحساب نفسه u_fahad)، وحجزت الإدارة لخيله ورصيد زياراته صفر.
  s = run(s, employee, "booking.create", { serviceId: "cx9_svc_ride", horseId: H, date: "2027-01-02", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-10T09:00:00Z");
  const horseBooking = s.bookings[s.bookings.length - 1].id as string;
  // ثم سُجّل عدم حضوره للزيارة: 75 على حساب زياراته.
  s = run(s, employee, "booking.attendance", { attended: false }, visit, "2026-12-11T14:05:00Z");
  const balance = visitorBalance(s.visitorAccounts.find((x) => x.visitorId === "u_fahad"));
  const create = result(() => run(s, fahad, "booking.create", { serviceId: "cx9_svc_ride", horseId: H, date: "2027-01-03", time: "17:00", acceptPolicy: true, expectedPrice: 150 }, undefined, "2026-12-12T09:00:00Z"));
  const move = result(() => run(s, fahad, "booking.move", { date: "2027-01-04", time: "17:00" }, horseBooking, "2026-12-12T09:00:00Z"));
  seen("Cx٩-٣ [رسوم غير مسددة، محجوب؛ الإنشاء؛ نقل حجز الخيل]", [balance.unpaidFees, balance.blocked, create, move]);
  assert.deepEqual([balance.unpaidFees, balance.blocked], [75, true]);
  assert.equal(create, "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب.");
  // المتوقع (كالإنشاء): العضو لا يغيّر موعده بنفسه حتى يسدد رسوم زياراته، أيًّا كان نوع الحجز.
  assert.equal(move, "عليك رسوم عدم حضور أو إلغاء متأخر غير مسددة، ويمكن تغيير الموعد بعد سدادها في الإسطبل");
});
