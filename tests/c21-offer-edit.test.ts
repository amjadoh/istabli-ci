// إسطبلي (C-21، P-087): الإسطبل يعدّل عرض إيواء أرسله ما دام صاحب الطلب لم يرد، ولا يُقبل عرض غير الذي رآه من يوافق.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, offerVersion, type Actor, type Row, type State } from "../functions/src/domain";
import { activityDetail } from "../functions/src/activity-detail";
import { eventText, offerRevised } from "../functions/src/push-events";
import { recordDueServices } from "../functions/src/service-schedule";

const NOW = "2026-11-01T03:00:00Z";
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const { RequestReviewForm } = await import("../src/services-ui");
const { activityLabel } = await import("../src/action-labels");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" }, fahd: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id?: string) => applyCommand(s, a, { action, id, requestId: "c21_" + ++seq + "_id", data }, NOW);
const last = (s: State) => s.registrationRequests.at(-1)!;
const REVIEW = { status: "awaiting_owner_approval" };
/** طلب إيواء فيه «تمشية» 3 مرات (الاثنين والأربعاء والسبت، 100 للمرة)، وعرضه 1,500 والأربعاء. */
const offered = () => {
  const s = { ...emptyState(), settings: [{ id: "main", boardingDueTiming: "end", boardingBasis: "full_month" }], services: [{ id: "walk", name: "تمشية", kind: "horse", billing: "per_use", unit: "time", price: 100, active: true, inRegistration: true, schedule: { mode: "auto", days: [1, 3, 6], time: "08:00" } }] } as any as State;
  const asked = run(s, fahd, "request.create", { horseName: "نسيم", age: "5", requestType: "boarding", services: ["walk"], serviceTimes: { walk: 3 } });
  return run(asked, staff, "request.review", { ...REVIEW, boardingFee: 1500, services: [{ serviceId: "walk", price: 100, days: [3] }] }, last(asked).id);
};
const edit = (s: State, data: Record<string, any>, who = admin) => run(s, who, "request.review", { ...REVIEW, expectedOffer: offerVersion(last(s)), ...data }, last(s).id);
const reply = (s: State, data: Record<string, any>) => run(s, fahd, "request.accept", { expectedDay: "2026-11-01", ...data }, last(s).id);

test("التعديل يستبدل العرض، والموافقة على الذي عُرض أول تُرفض، وعلى الحالي تسجّل الخيل برسومه", () => {
  const first = offered(), s = edit(first, { boardingFee: 1800 });
  assert.deepEqual([last(first).boardingFee, offerVersion(last(first)), last(s).boardingFee, offerVersion(last(s)), last(s).status], [1500, 1, 1800, 2, "awaiting_owner_approval"]);
  assert.throws(() => reply(s, { expectedOffer: 1 }), /عدّل الإسطبل هذا العرض/);
  assert.throws(() => reply(s, { decision: "decline", expectedOffer: 1 }), /عدّل الإسطبل هذا العرض/);
  assert.equal(reply(s, { expectedOffer: 2 }).horses[0].boardingFee, 1800);
  // الحكم 12: رقم النسخة إلزامي في القبول والرفض، عُدّل العرض أو لم يُعدَّل.
  for (const x of [first, s]) for (const decision of ["accept", "decline"]) assert.throws(() => reply(x, { decision }), /راجع العرض قبل الرد عليه/);
  assert.equal(reply(first, { expectedOffer: 1 }).horses[0].boardingFee, 1500);
  assert.equal(last(reply(s, { decision: "decline", expectedOffer: 2 })).status, "rejected");
});
test("من يعدّل (الحكم 11، P-087): مالك الإسطبل ونائبه، والموظف يراجع الطلب أول مرة (P-014) ولا يعدّل عرضًا أُرسل؛ وعلى النسخة التي فتحها، وقبل الرد، وبلا رفض من هذا الباب", () => {
  const s = offered();
  assert.equal(last(s).reviewedBy, "emp");
  assert.equal(last(edit(s, { boardingFee: 1400 }, { uid: "deputy", role: "admin", displayName: "نائب" })).boardingFee, 1400);
  assert.throws(() => edit(s, { boardingFee: 1400 }, staff), /لمالك الإسطبل أو نائبه/);
  assert.throws(() => edit(s, { boardingFee: 1 }, fahd));
  assert.throws(() => edit(edit(s, { boardingFee: 1600 }), { boardingFee: 1700, expectedOffer: 1 }), /عُدّل هذا العرض بعد فتحه/);
  assert.throws(() => run(s, admin, "request.review", { ...REVIEW, boardingFee: 1700 }, last(s).id), /تمت مراجعة الطلب بالفعل/, "مراجعة أولى من شاشة قديمة لا تكتب فوق عرض غيرها");
  assert.throws(() => edit(s, { status: "rejected" }), /حالة الطلب غير صحيحة/);
  for (const answered of [reply(s, { expectedOffer: 1 }), reply(s, { decision: "decline", expectedOffer: 1 })]) assert.throws(() => edit(answered, { boardingFee: 1700 }), /رُدّ على هذا العرض/);
});
test("خدمة أُزيلت في تعديل ثم أُعيدت تبقى على عدد مرات مالك الخيل: 3 مرات = 300 لا كل المواعيد", () => {
  let s = edit(offered(), { boardingFee: 1500, services: [] });
  assert.equal(last(s).services.length, 0);
  s = edit(s, { boardingFee: 1500, services: [{ serviceId: "walk", price: 100, days: [1] }] });
  s = reply(s, { expectedOffer: 3 }); recordDueServices(s, "2026-11-30T12:00:00Z");
  assert.deepEqual(s.horses[0].serviceCharges.map((c: Row) => c.scheduledFor), ["2026-11-02", "2026-11-09", "2026-11-16"]);
});
test("صاحب الطلب يصله إشعار التعديل، والسجل يسميه", () => {
  const before = offered(), after = edit(before, { boardingFee: 1800 });
  assert.deepEqual([offerRevised(last(before), last(after)), offerRevised(last(after), last(after)), offerRevised({ status: "pending" }, last(before)), offerRevised(last(after), { ...last(after), status: "approved" })], [true, false, false, false]);
  assert.equal(eventText({ kind: "boarding_offer", offerRevised: true, stableId: "s" }).title, "عُدّل عرض الإيواء");
  const detail = activityDetail(before, after, { action: "request.review", id: last(after).id, requestId: "log_c21", data: {} });
  assert.equal(activityLabel({ id: "x", action: "request.review", ...detail } as Row), "تعديل عرض إيواء");
});
test("النموذج: يفتح بقيم العرض وأيامه بلا «القرار»، ويرسل رقم النسخة؛ وزر الموافقة يرسل ما عُرض", async () => {
  const s = offered(), sent: any[] = [];
  const form = screen(RequestReviewForm, { state: s, request: last(s), onDone: () => {}, act: async (_a: string, _id?: string, data?: any) => { sent.push(data); return true; } });
  assert.doesNotMatch(form.text(), /القرار|رفض الطلب/);
  assert.equal(form.field("رسوم الإيواء الشهرية").value, "1500");
  await form.fill("رسوم الإيواء الشهرية", "1800"); await form.press("إرسال العرض المعدّل");
  assert.deepEqual([sent[0].expectedOffer, sent[0].boardingFee, sent[0].services], [1, 1800, [{ serviceId: "walk", price: 100 }]]);
  assert.equal("billingStartMonth" in sent[0], false, "ما لم يُلمس لا يُرسل");
  assert.equal(offerVersion(last(run(s, admin, "request.review", sent[0], last(s).id))), 2);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /<AcceptOffer request=\{r\} live=/); assert.match(app, /\{isAdmin && r\.status === "awaiting_owner_approval"/); assert.match(app, /\(isAdmin \|\| \(isStaff && !r\.reviewedAt\)\)/);
  assert.match(app, /decision:"decline",expectedOffer:offerVersion\(r\)/);
});
