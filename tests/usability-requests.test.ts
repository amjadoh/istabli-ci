// إسطبلي (سهولة الاستخدام، الطلبات): C-24 نموذج مراجعة طلب الإيواء (P-014)، وE-28 السؤال قبل الرفض والسحب والقبول (P-015 وP-017 إلى P-020)، وC-29 الصفحة الفارغة، وC-41 زر «طلب إيواء» مكتوبًا.
import { readable, screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { requestsPageEmpty } from "../src/app-rules";
import { listedRequests } from "../src/list-order";
import { offeredFee } from "../src/request-status";
import { tourSteps } from "../src/tour-steps";

const DAY = "2026-12-24", NOW = DAY + "T09:00:00Z";
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const { RequestReviewForm } = await import("../src/services-ui");
const { ServiceRequestCard, WithdrawRequest } = await import("../src/service-requests");
const { TimingRequestCard } = await import("../src/timing-change");

const app = readFileSync("src/App.tsx", "utf8");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" }, fahd: Actor = { uid: "fahd", role: "owner", displayName: "فهد" };
let seq = 0;
const run = (s: State, actor: Actor, action: string, id: string | undefined, data: Record<string, any>) => applyCommand(s, actor, { action, id, requestId: "request_" + ++seq, data }, NOW);
/** إسطبل رسوم إيوائه 1,500 «آخر كل شهر»، وخدمتاه «جري» 620 شهريًا و«حدوة» 150 لكل مرة، وخيل «نجمة» لفهد. */
const stable = (): State => ({ ...emptyState(), settings: [{ id: "main", boardingDueTiming: "end", boardingBasis: "full_month" }], owners: [{ id: "fahd", displayName: "فهد" }],
  services: [{ id: "boarding", kind: "horse", name: "الإيواء", billing: "monthly", price: 1500, active: true }, { id: "run", kind: "horse", name: "جري", billing: "monthly", price: 620, active: true, inRegistration: true },
    { id: "shoe", kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 150, active: true, inRegistration: true }],
  horses: [{ id: "najma", name: "نجمة", ownerId: "fahd", ownerName: "فهد", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }] }) as State;
const last = (s: State) => s.registrationRequests.at(-1)!;

/** نموذج مراجعة طلب «مهرة» (طلب معه «جري»)، والخادم خلفه. */
function review() {
  const s = run(stable(), fahd, "request.create", undefined, { horseName: "مهرة", age: "3", requestType: "boarding", services: ["run"] });
  const at = { s, sent: [] as any[], closed: 0 };
  const view = screen(RequestReviewForm, { state: s, request: last(s), onDone: () => { at.closed++; }, act: async (action: string, id?: string, data?: Record<string, any>) => {
    at.sent.push(data); at.s = run(at.s, admin, action, id, data!); return true;
  } });
  return Object.assign(view, { at });
}
test("C-24: «القرار» أول النموذج، وزره باسم ما يفعله: «إرسال العرض للمالك»", async () => {
  const form = review();
  assert.match(form.text(), /^القرار إرسال العرض للمالك رفض الطلب رسوم الإيواء الشهرية/);
  assert.equal(form.field("القرار").value, "awaiting_owner_approval");
  assert.doesNotMatch(form.text(), /حفظ المراجعة/);
  await form.fill("رسوم الإيواء الشهرية", "1700");
  await form.press("إرسال العرض للمالك");
  assert.deepEqual([last(form.at.s).status, last(form.at.s).boardingFee, last(form.at.s).services.map((x: Row) => [x.serviceId, x.price]), form.at.closed], ["awaiting_owner_approval", 1700, [["run", 620]], 1]);
});
test("C-24: مع «رفض الطلب» تختفي الرسوم والموعد والخدمات، ويُسأل عنه قبل تنفيذه، و«تراجع» يبقي المكتوب", async () => {
  const form = review();
  await form.fill("القرار", "rejected");
  await form.fill("ملاحظات الإسطبل للمالك", "الإسطبل ممتلئ");
  // مخفية لا مُزالة: حارس المكتوب يعرف ما كُتب فيها بعد الرجوع إلى العرض. وبعدها مباشرة ملاحظات الإدارة ظاهرة.
  assert.match(form.html(), /<div style="display:none"><label class="field"><span>رسوم الإيواء الشهرية[\s\S]*<\/div><label class="field"><span>ملاحظات الإسطبل للمالك/);
  assert.deepEqual(form.buttons().filter((x) => x !== "ⓘ"), ["رفض الطلب"], "وزر الشرح داخل المخفي");
  await form.press("رفض الطلب");
  assert.equal(form.at.sent.length, 0, "الضغطة الأولى تسأل ولا ترسل");
  assert.match(form.text(), /رفض الطلب · مهرة سيُغلق الطلب دون تسجيل الخيل أو إضافة رسوم\. تراجع رفض الطلب$/);
  await form.press("تراجع");
  assert.equal(form.field("ملاحظات الإسطبل للمالك").value, "الإسطبل ممتلئ");
  await form.press("رفض الطلب");
  await form.press("رفض الطلب");
  // ما لم يره من يرفض لا يُرسل: لا رسوم ولا خدمات بأسعار. ما طلبه المالك يبقى في طلبه.
  assert.deepEqual(form.at.sent, [{ status: "rejected", supervisorNotes: "الإسطبل ممتلئ", boardingFee: "", billingStartMonth: "" }]);
  assert.deepEqual([last(form.at.s).status, last(form.at.s).supervisorNotes, last(form.at.s).services.length, form.at.closed], ["rejected", "الإسطبل ممتلئ", 1, 1]);
});
test("C-24: الرجوع إلى «إرسال العرض» بعد الرفض يعيد الرسوم كما كُتبت، ولا يبقى سؤال الرفض", async () => {
  const form = review();
  await form.fill("رسوم الإيواء الشهرية", "1700");
  await form.fill("القرار", "rejected");
  await form.press("رفض الطلب");
  await form.fill("القرار", "awaiting_owner_approval");
  assert.doesNotMatch(form.text(), /سيُغلق الطلب/);
  assert.equal(form.field("رسوم الإيواء الشهرية").value, "1700");
  // رسوم 0 تُسأل كما كانت (D-132).
  await form.fill("رسوم الإيواء الشهرية", "0");
  await form.press("إرسال العرض للمالك");
  assert.equal(form.at.sent.length, 0);
  await form.press("نعم، احفظ");
  assert.equal(last(form.at.s).boardingFee, 0);
});
test("C-24: طلب رفضه الإسطبل بلا رسوم في بطاقته (كان «0.00 ر.س / شهر»)، والعرض الذي رفضه المالك برسومه", () => {
  const r = (extra: object) => ({ id: "r", status: "pending", ...extra }) as Row;
  assert.deepEqual([r({}), r({ status: "awaiting_owner_approval", boardingFee: 1500 }), r({ status: "awaiting_owner_approval", boardingFee: 0 }), r({ status: "approved", boardingFee: 1500 }),
    r({ status: "rejected", boardingFee: 0 }), r({ status: "rejected", boardingFee: 1500, declinedByOwner: true })].map(offeredFee), [false, true, true, true, false, true]);
  assert.match(app, /\{offeredFee\(r\) && \(\s*<div className="big-number">/);
});

/** بطاقة الطلب: ما تسأل عنه كل ضغطة في نافذة التأكيد (العنوان، والنص، والأمر، وبياناته، وهل هو رفض أو سحب)، ولا أمر يُنفَّذ قبلها. */
function asking<P extends object>(component: (props: P) => any, props: Omit<P, "ask" | "act">) {
  const asked: any[] = [], done: any[] = [];
  const view = screen(component, { ...props, act: async (...x: unknown[]) => { done.push(x); return true; },
    ask: (title: string, what: ReactNode, action: string, _id: string, data: object, danger = true) => { asked.push([title, readable(renderToStaticMarkup(what)), action, data, danger]); } } as unknown as P);
  return Object.assign(view, { async ask(button: string) { await view.press(button); assert.deepEqual(done, []); return asked.pop(); } });
}
const requested = (serviceId: string) => { const s = run(stable(), fahd, "service.add.request", "najma", { serviceId, expectedPrice: serviceId === "run" ? 620 : 150, expectedSchedule: null, frequency: "", notes: "" }); return { s, r: last(s), horse: s.horses[0] }; };
test("E-28: طلب خدمة عند الفريق: «موافقة وتفعيل» و«رفض الطلب» يسألان باسم الخدمة والخيل والمبلغ، والأمر الذي يليهما يقبله الخادم", async () => {
  for (const actor of [admin, staff]) {
    const { s, r } = requested("shoe"), card = asking(ServiceRequestCard, { request: r, actor });
    const [title, what, action, data, danger] = await card.ask("موافقة وتفعيل");
    assert.deepEqual([title, what, danger], ["موافقة وتفعيل", "حدوة · نجمة · 150.00 ر.س لكل مرة", false]);
    assert.equal(last(run(s, actor, action, r.id, data)).status, "approved");
    const decline = await card.ask("رفض الطلب");
    assert.deepEqual([decline[0], decline[1], decline[4]], ["رفض الطلب", "حدوة · نجمة · 150.00 ر.س لكل مرة", true]);
    assert.equal(last(run(s, actor, decline[2], r.id, decline[3])).status, "rejected");
  }
  // الشهرية: ومعها تاريخ بدئها الذي اختاره.
  const { s, r, horse } = requested("run"), card = asking(ServiceRequestCard, { request: r, actor: admin, horse });
  await card.fill(/^تاريخ بدء الخدمة/, "2026-12-28");
  const [, what, action, data] = await card.ask("موافقة وتفعيل");
  assert.equal(what, "جري · نجمة · 620.00 ر.س شهريًا · تاريخ بدء الخدمة: 28/12/2026");
  assert.equal(last(run(s, admin, action, r.id, data)).startDate, "2026-12-28");
});
test("E-28: «تعديل العرض» عند الفريق كما كان: يُرسل إلى المالك مباشرة، فالمالك هو من يوافق", async () => {
  const { r } = requested("shoe"), sent: any[] = [];
  const card = screen(ServiceRequestCard, { request: r, actor: staff, ask: () => assert.fail("لا سؤال"), act: async (action: string, id?: string, data?: object) => { sent.push([action, id, data]); return true; } });
  await card.press("تعديل العرض");
  await card.fill("سعر العرض", "120");
  await card.press("إرسال العرض للمالك");
  assert.deepEqual(sent, [["service.add.review", r.id, { decision: "offer", price: 120, ownership: {} }]]);
});
test("E-28: عرض الخدمة عند مالك الخيل: القبول بالاسم والمبلغ وشهر البدء كاملًا، والرفض، وسحب الطلب قبل مراجعته", async () => {
  const { s, r, horse } = requested("run");
  const withdraw = await asking(ServiceRequestCard, { request: r, actor: fahd, horse }).ask("سحب الطلب");
  assert.deepEqual([withdraw[0], withdraw[1], withdraw[4]], ["سحب الطلب", "جري · نجمة · 620.00 ر.س شهريًا", true]);
  assert.equal(last(run(s, fahd, withdraw[2], r.id, withdraw[3])).status, "cancelled");
  const offered = run(s, admin, "service.add.review", r.id, { decision: "offer", price: 500, startDate: DAY }), card = asking(ServiceRequestCard, { request: last(offered), actor: fahd, horse });
  const accept = await card.ask("قبول العرض");
  assert.deepEqual([accept[0], accept[1], accept[4]], ["قبول عرض الخدمة", "جري · نجمة · 500.00 ر.س شهريًا · ديسمبر 2026 كاملًا: 500.00 ر.س.", false]);
  assert.equal(last(run(offered, fahd, accept[2], r.id, accept[3])).agreedPrice, 500);
  const decline = await card.ask("رفض العرض");
  assert.deepEqual([decline[0], decline[1], decline[4]], ["رفض عرض الخدمة", "جري · نجمة · 500.00 ر.س شهريًا", true]);
  assert.equal(last(run(offered, fahd, decline[2], r.id, decline[3])).declinedByOwner, true);
});
test("E-28: سحب طلب إيواء باسم الخيل وما يحدث للطلب", async () => {
  const s = run(stable(), fahd, "request.create", undefined, { horseName: "مهرة", age: "3", requestType: "boarding" });
  const [title, what, action, data, danger] = await asking(WithdrawRequest, { request: last(s) }).ask("سحب الطلب");
  assert.deepEqual([title, what, danger], ["سحب الطلب", "مهرة · سيُغلق الطلب دون تسجيل الخيل أو إضافة رسوم.", true]);
  assert.equal(last(run(s, fahd, action, last(s).id, data)).status, "cancelled");
});
test("E-28: وعرض الإيواء الذي كان يسأل يذكر اسم خيله كذلك، في قبوله ورفضه", () => {
  const card = app.slice(app.indexOf('message("approveAndRegisterHorse2")'), app.indexOf('message("declineOffer")'));
  assert.equal(card.split('<><bdi dir="auto">{r.horseName}</bdi> · {message(').length - 1, 1);
  assert.match(readFileSync("src/accept-offer.tsx", "utf8"), /<p><bdi dir="auto">\{r\.horseName\}<\/bdi> · \{t\("AppText37"/);
});
test("E-28: طلب تغيير موعد الدفع: القبول والرفض والإلغاء تسأل باسم الخيل والموعد المطلوب", async () => {
  const open = { ...stable(), settings: [{ id: "main", boardingDueTiming: "owner_choice", boardingBasis: "full_month" }] } as State;
  const s = run(open, fahd, "timing.change.request", "najma", { timing: "start", note: "" }), r = last(s), what = "نجمة · الموعد المطلوب: أول كل شهر (مقدّمًا)";
  for (const [actor, button, danger, status] of [[admin, "قبول الطلب", false, "approved"], [staff, "رفض الطلب", true, "rejected"], [fahd, "إلغاء الطلب", true, "cancelled"]] as const) {
    const ask = await asking(TimingRequestCard, { request: r, actor }).ask(button);
    assert.deepEqual([ask[0], ask[1], ask[4]], [button, what, danger]);
    assert.equal(last(run(s, actor, ask[2], r.id, ask[3])).status, status);
  }
});
test("E-28: السؤال في نافذة التأكيد نفسها، ورسالة نجاحه باسم الأمر، ومن بطاقة الخيل يرجع إليها", () => {
  assert.match(app, /const ask: Ask = \(title, what, action, id, data, danger = true\) =>\s*confirm\(title, what, \(\) => execute\(\{ action, id, data \}\), \{ danger, done: actionDoneText\(action, data\) \}\);/);
  for (const card of ["ServiceRequestCard", "TimingRequestCard", "WithdrawRequest", "TimingChangePanel"]) assert.match(app, new RegExp(`<${card} [^>]*ask=\\{ask\\}`), card);
  const confirm = app.slice(app.indexOf("const confirm = ("), app.indexOf("const ask: Ask"));
  assert.match(confirm, /back: detail\?\.horseId \? detail : undefined,/);
  assert.match(confirm, /<Button kind="outline" onClick=\{closeDetail\}>\s*\{message\("goBack"\)\}/);
  assert.match(app, /const closeDetail = \(\) => setDetail\(\(shown\) => shown\?\.back \|\| null\);/);
  assert.match(app, /if \(close\) \{\s*setForm\(null\);\s*closeDetail\(\);\s*\}/, "بعد التنفيذ");
  assert.match(app, /close=\{\(\) => \{ if \(busy\) return false; detail\.onClose\?\.\(\); closeDetail\(\); \}\}/, "و«رجوع» وزر رجوع الجوال");
  // إشعار ضُغط أو رابط فُتح والسؤال مفتوح: يُغلق كل شيء، ولا تبقى بطاقة الخيل فوق صفحته.
  assert.match(app, /afterWindows\(\(\) => \{ setDetail\(null\); leavePage\(then, kept\); \}, kept\);/);
});

test("C-29: مالك ليس عنده إلا طلب تغيير موعد ملغى: «ليس لديك طلبات إيواء حتى الآن»، لا صفحة بيضاء", () => {
  const cancelled = { id: "t", requestType: "timing_change", status: "cancelled", createdAt: "2026-12-20" } as Row, declined = { id: "b", requestType: "boarding", status: "rejected", createdAt: "2026-12-01" } as Row;
  assert.deepEqual(listedRequests([cancelled]), []);
  assert.deepEqual(listedRequests([cancelled, declined, { ...cancelled, id: "p", status: "pending" }]).map((r) => r.id), ["p", "b"], "الترتيب كما هو: المفتوح ثم المنتهي");
  assert.deepEqual([requestsPageEmpty({ registrationRequests: [cancelled], bookings: [] }), requestsPageEmpty({ registrationRequests: [cancelled, declined], bookings: [] })], [true, false]);
  assert.match(app, /const listed = tab === "requests" \? listedRequests\(s\.registrationRequests\) : \[\];/);
  assert.match(app, /\{listed\.map\(\(r\) => /);
  assert.match(app, /\{!isStaff && !listed\.length && \(\s*<Empty text=\{message\("youHaveNoRegistrationRequestsYet"\)\} \/>/);
});

test("C-41: زر أعلى «طلباتي» مكتوب «طلب إيواء» كزر «خيلي» (كان «+» بلا كلمة)، والجولة تشير إليه", () => {
  assert.match(app, /<button className="button" data-tour="boarding-request" onClick=\{\(\) => newRequest\(\)\}><Plus aria-hidden="true" \/> \{message\("horseRegistrationRequest"\)\}<\/button>/);
  for (const role of ["owner", "viewer"]) assert.equal(tourSteps({ role }).find((x) => x.id === "request")!.targets![0], "[data-tour=boarding-request]", role);
});
