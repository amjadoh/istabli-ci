// إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع». مالك الخيل أو وكيله يطلبه فقط حين يكون موعد الإسطبل
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// «يختاره مالك الخيل (أول الشهر أو آخره)»، ومالك الإسطبل يقبله أو يرفضه، والموافقة تسري من أول شهر لم يحل موعده بلا أثر رجعي.
// اليوم ٢٧ نوفمبر ٢٠٢٦.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, assertActionAllowed, emptyState, type Actor, type State } from "../functions/src/domain";
import { cycleDueDate, paymentTiming } from "../functions/src/accounts";
import { needs } from "../functions/src/operate-needs";
import { financialActions } from "../functions/src/periods";
import { scheduleTimingChange, TIMING_CLOSED_HORSE_CHANGED, TIMING_CLOSED_STABLE_FIXED } from "../functions/src/timing-change";
import { pushMessage, pushRecipients } from "../functions/src/push-events";
import { serverMessage, serverMessageKey, serverMessages } from "../functions/src/server-messages";
import { actionLabel } from "../src/action-labels";
import { TimingChangePanel, TimingRequestCard } from "../src/timing-change";
import { operationalFollowUp, requestsTaskKey, requestsToReview } from "../functions/src/follow-up";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "u_owner", role: "owner", displayName: "فهد", ownerRecordId: "o" };
const agent: Actor = { uid: "u_agent", role: "viewer", displayName: "وكيل", ownerRecordId: "o" };
const other: Actor = { uid: "u_other", role: "owner", displayName: "سعد", ownerRecordId: "o2" };
const NOW = "2026-11-27T09:00:00Z", TODAY = "2026-11-27";
let seq = 0;
const rid = () => "r29t_" + String(++seq).padStart(4, "0");
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id?: string, now = NOW) =>
  applyCommand(s, a, { action, id, data, requestId: rid() }, now);
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/\s+/g, " ");

function stable(timing: "start" | "end" | "owner_choice" = "owner_choice") {
  let s = run(emptyState(), admin, "stable.setup", { boardingDueTiming: timing, boardingBasis: "full_month" });
  s.owners = [{ id: "o", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  // «نجمة» لفهد، دخلت في سبتمبر وموعدها «آخر كل شهر»؛ و«برق» لسعد.
  for (const [id, ownerId] of [["horse1", "o"], ["horse2", "o2"]])
    s = applyCommand(s, admin, { action: "horse.save", requestId: id, data: { name: id === "horse1" ? "نجمة" : "برق", ownerId,
      status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, NOW);
  return s;
}
const ask = (s: State, a = owner, timing = "start", note = "أفضّل الدفع مقدّمًا") => run(s, a, "timing.change.request", { timing, note }, "horse1");
const pendingOf = (s: State) => s.registrationRequests.find((r) => r.requestType === "timing_change" && r.status === "pending")!;

test("الطلب فقط حين يختار مالك الخيل الموعد؛ وإن حدّد الإسطبل الموعد يرفضه الخادم ولا يظهر الخيار", () => {
  for (const fixed of ["start", "end"] as const) {
    const s = stable(fixed);
    assert.throws(() => ask(s), /يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُرسل طلب تغيير موعد الدفع/);
    const html = renderToStaticMarkup(createElement(TimingChangePanel, { state: s, horse: s.horses[0], actor: owner, act: async () => true, ask: () => {} }));
    assert.equal(html, "", fixed);
  }
  const s = stable();
  const html = plain(renderToStaticMarkup(createElement(TimingChangePanel, { state: s, horse: s.horses[0], actor: owner, act: async () => true, ask: () => {} })));
  assert.match(html, /طلب تغيير موعد الدفع/);
  // لا يظهر لمالك خيل آخر ولا لفريق الإسطبل.
  for (const a of [other, admin, employee])
    assert.equal(renderToStaticMarkup(createElement(TimingChangePanel, { state: s, horse: s.horses[0], actor: a, act: async () => true, ask: () => {} })), "", a.uid);
});

test("مالك الخيل أو وكيله يرسل الطلب لخيله وحده، بالموعد الآخر وملاحظة قصيرة، وطلب واحد مفتوح لكل خيل", () => {
  let s = stable();
  s = ask(s);
  const r = pendingOf(s);
  assert.deepEqual({ horseId: r.horseId, ownerId: r.ownerId, applicantId: r.applicantId, fromTiming: r.fromTiming, toTiming: r.toTiming, notes: r.notes },
    { horseId: "horse1", ownerId: "o", applicantId: "u_owner", fromTiming: "end", toTiming: "start", notes: "أفضّل الدفع مقدّمًا" });
  // طلب مفتوح واحد لكل خيل، ولو أرسله الوكيل.
  assert.throws(() => ask(s, agent), /يوجد طلب تغيير موعد الدفع لهذا الخيل بانتظار المراجعة/);
  // نفس الموعد الحالي مرفوض، والملاحظة تُقص إلى 200 حرف.
  const fresh = stable();
  assert.throws(() => ask(fresh, owner, "end"), /هذا هو موعد الدفع الحالي للخيل/);
  assert.throws(() => ask(fresh, owner, "weekly"), /اختر موعد الدفع المطلوب/);
  assert.equal(pendingOf(ask(fresh, agent, "start", "ا".repeat(500))).notes.length, 200);
  // خيل مالك آخر: «غير موجود» كأنه لم يوجد.
  // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب في رسائل الخادم.
  assert.throws(() => run(fresh, other, "timing.change.request", { timing: "start" }, "horse1"), /الخيل غير موجود ضمن الخيل المسجلة/);
  // الفريق والزائر لا يرسلون الطلب، والرفض قبل قراءة أي مجموعة.
  for (const role of ["admin", "employee", "visitor"] as const)
    assert.throws(() => assertActionAllowed({ role }, "timing.change.request"), /لمالك الخيل/, role);
  for (const role of ["owner", "viewer"] as const) assert.doesNotThrow(() => assertActionAllowed({ role }, "timing.change.request"));
});

test("إلغاء الطلب المفتوح لمالكه أو وكيله فقط", () => {
  let s = ask(stable());
  const id = pendingOf(s).id;
  assert.throws(() => run(s, other, "timing.change.cancel", {}, id), /طلب تغيير موعد الدفع غير موجود/);
  assert.throws(() => assertActionAllowed({ role: "admin" }, "timing.change.cancel"), /لمالك الخيل/);
  s = run(s, agent, "timing.change.cancel", {}, id);
  assert.equal(s.registrationRequests.find((r) => r.id === id)!.status, "cancelled");
  assert.throws(() => run(s, owner, "timing.change.cancel", {}, id), /تغيرت حالة الطلب/);
  // بعد الإلغاء يُرسل طلب جديد.
  assert.doesNotThrow(() => ask(s));
});

test("الموافقة لإدارة الإسطبل والموظف (D-128، P-020)، وتسري من أول شهر لم يحل موعده بلا أثر رجعي (منطق نموذج الخيل نفسه)", () => {
  const before = ask(stable());
  const id = pendingOf(before).id;
  for (const role of ["owner", "viewer", "visitor"] as const)
    assert.throws(() => assertActionAllowed({ role }, "timing.change.review"), /للإدارة والموظف فقط/, role);
  // D-128 (P-020): كان الموظف يُرفض؛ صار قراره كقرار مالك الإسطبل بالضبط.
  const byStaff = run(before, employee, "timing.change.review", { decision: "approve" }, id), byAdmin = run(before, admin, "timing.change.review", { decision: "approve" }, id);
  assert.deepEqual([byStaff.horses[0].paymentTiming, byStaff.horses[0].timingHistory], [byAdmin.horses[0].paymentTiming, byAdmin.horses[0].timingHistory]);
  // نوفمبر موعده آخر الشهر ولم يحل، لكن «أول كل شهر» لنوفمبر (1 نوفمبر) فات؛ فيسري من ديسمبر.
  const expected = scheduleTimingChange(before, before.horses[0], "start", TODAY)!;
  assert.equal(expected.from, "2026-12");
  const s = run(before, admin, "timing.change.review", { decision: "approve" }, id);
  const h = s.horses.find((x) => x.id === "horse1")!, r = s.registrationRequests.find((x) => x.id === id)!;
  assert.deepEqual([r.status, r.effectiveMonth, r.decisionBy], ["approved", "2026-12", "admin"]);
  assert.equal(h.paymentTiming, "start");
  assert.deepEqual(h.timingHistory, expected.timingHistory);
  // الأشهر السابقة كما هي: سبتمبر–نوفمبر آخر الشهر، ثم ديسمبر أول الشهر.
  assert.deepEqual(["2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01"].map((k) => cycleDueDate(h, k)),
    ["2026-09-30", "2026-10-31", "2026-11-30", "2026-12-01", "2027-01-01"]);
  assert.deepEqual([paymentTiming(h, "2026-11"), paymentTiming(h, "2026-12")], ["end", "start"]);
  // نفس النتيجة لو عدّل مالك الإسطبل الموعد من نموذج الخيل.
  const viaForm = applyCommand(stable(), admin, { action: "horse.save", id: "horse1", requestId: "r29t_form", data: { ...stable().horses[0], paymentTiming: "start" } }, NOW);
  assert.deepEqual(viaForm.horses.find((x) => x.id === "horse1")!.timingHistory, h.timingHistory);
  // لا يُراجع مرتين، وطلب إيواء عادي لا يمر عبر هذا الأمر.
  assert.throws(() => run(s, admin, "timing.change.review", { decision: "approve" }, id), /تغيرت حالة الطلب/);
  assert.throws(() => run(s, admin, "request.review", { status: "rejected" }, id), /افتح طلب تغيير موعد الدفع لمراجعته/);
});

test("خيل لم تبدأ رسوم إيوائه بعد: يسري الموعد من أول شهر احتساب، والرفض لا يغيّر شيئًا", () => {
  let s = stable();
  s = applyCommand(s, admin, { action: "horse.save", id: "horse1", requestId: "r29t_future", data: { ...s.horses[0], entryDate: "2026-11-20", dueDate: "2027-01-01" } }, NOW);
  s = ask(s);
  const approved = run(s, admin, "timing.change.review", { decision: "approve" }, pendingOf(s).id);
  const r = approved.registrationRequests.find((x) => x.requestType === "timing_change")!;
  assert.equal(r.effectiveMonth, "2027-01");
  assert.equal(cycleDueDate(approved.horses[0], "2027-01-01"), "2027-01-01");
  const rejected = run(s, admin, "timing.change.review", { decision: "reject" }, pendingOf(s).id);
  assert.equal(rejected.registrationRequests.find((x) => x.requestType === "timing_change")!.status, "rejected");
  assert.deepEqual(rejected.horses[0], s.horses[0]);
});

// إسطبلي (الجولة ٢٩، مراجعة م-1): خيل له سجل مواعيد ثم نُقلت بداية احتسابه إلى ما بعد الشهر الحالي. كانت الموافقة
// (ونموذج الخيل) تغيّر الموعد الظاهر وحده ويبقى السجل القديم يحدد الاستحقاق، فيظهر «متأخر» قبل الموعد الذي يراه المالك.
test("م-1: بداية الاحتساب بعد الشهر الحالي وللخيل سجل مواعيد: الموافقة ونموذج الخيل يغيّران الاستحقاق فعلًا", () => {
  let s = stable();
  const base = { ...s.horses[0] };
  s = applyCommand(s, admin, { action: "horse.save", id: "horse1", requestId: rid(), data: { ...base, paymentTiming: "start" } }, NOW);
  assert.ok(s.horses[0].timingHistory, "سجل المواعيد كُتب");
  s = applyCommand(s, admin, { action: "horse.save", id: "horse1", requestId: rid(), data: { ...base, paymentTiming: "start", dueDate: "2027-02-01" } }, NOW);
  s = ask(s, owner, "end");
  const approved = run(s, admin, "timing.change.review", { decision: "approve" }, pendingOf(s).id);
  const h = approved.horses[0], r = approved.registrationRequests.find((x) => x.requestType === "timing_change")!;
  assert.deepEqual([r.status, r.effectiveMonth, h.paymentTiming], ["approved", "2027-02", "end"]);
  assert.equal(paymentTiming(h, "2027-02"), "end");
  assert.equal(cycleDueDate(h, "2027-02-01"), "2027-02-28");
  // والموضع القديم نفسه: نموذج الخيل يعيد الموعد إلى «أول كل شهر».
  const form = applyCommand(approved, admin, { action: "horse.save", id: "horse1", requestId: rid(), data: { ...base, paymentTiming: "start", dueDate: "2027-02-01" } }, NOW);
  assert.equal(cycleDueDate(form.horses[0], "2027-02-01"), "2027-02-01");
  assert.equal(cycleDueDate(form.horses[0], "2027-03-01"), "2027-03-01");
});

test("الإسطبل صار يحدد الموعد بنفسه والطلب مفتوح: يُغلق الطلب تلقائيًا بسبب واضح، ولا تُقبل الموافقة بعده", () => {
  let s = ask(stable());
  const id = pendingOf(s).id;
  s = run(s, admin, "stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month" });
  const r = s.registrationRequests.find((x) => x.id === id)!;
  assert.deepEqual([r.status, r.closedReason], ["closed", TIMING_CLOSED_STABLE_FIXED]);
  assert.throws(() => run(s, admin, "timing.change.review", { decision: "approve" }, id), /تغيرت حالة الطلب/);
  assert.equal(s.horses[0].paymentTiming, "end");
  const html = plain(renderToStaticMarkup(createElement(TimingRequestCard, { request: r, actor: owner, ask: () => {} })));
  assert.match(html, /أُغلق الطلب نجمة .* أصبح الإسطبل يحدد موعد استحقاق رسوم الإيواء بنفسه، فلم يعد طلب تغيير موعد الدفع متاحًا\./);
  // والحفظ بخيار «يختاره مالك الخيل» لا يُغلق شيئًا.
  const kept = run(ask(stable()), admin, "stable.setup", { boardingDueTiming: "owner_choice", boardingBasis: "full_month" });
  assert.equal(pendingOf(kept).status, "pending");
});

test("بطاقة الطلب: مالك الإسطبل يقبل أو يرفض، ومالك الخيل يلغي؛ والحالة بعد القبول تذكر شهر السريان", () => {
  const s = ask(stable()), r = pendingOf(s);
  const forAdmin = plain(renderToStaticMarkup(createElement(TimingRequestCard, { request: r, actor: admin, ask: () => {} })));
  assert.match(forAdmin, /طلب تغيير موعد الدفع بانتظار المراجعة نجمة · فهد الموعد الحالي: آخر كل شهر الموعد المطلوب: أول كل شهر \(مقدّمًا\) أفضّل الدفع مقدّمًا قبول الطلب رفض الطلب/);
  const forOwner = plain(renderToStaticMarkup(createElement(TimingRequestCard, { request: r, actor: owner, ask: () => {} })));
  assert.match(forOwner, /إلغاء الطلب/);
  assert.doesNotMatch(forOwner, /قبول الطلب|فهد/);
  // تفاصيل الخيل عند مالكه تعرض الطلب المفتوح نفسه بدل زر طلب جديد.
  assert.match(plain(renderToStaticMarkup(createElement(TimingChangePanel, { state: s, horse: s.horses[0], actor: owner, act: async () => true, ask: () => {} }))), /بانتظار المراجعة.*إلغاء الطلب/);
  const approved = run(s, admin, "timing.change.review", { decision: "approve" }, r.id);
  const done = plain(renderToStaticMarkup(createElement(TimingRequestCard, { request: approved.registrationRequests.find((x) => x.id === r.id)!, actor: owner, ask: () => {} })));
  assert.match(done, /قُبل الطلب.*يسري الموعد الجديد من ديسمبر 2026/);
  assert.doesNotMatch(done, /إلغاء الطلب/);
});

test("الأوامر الثلاثة في قائمة الخادم المغلقة، ولها اسم في السجل، ورسائل الخادم بالإنجليزية، والنصوص في اللغتين", () => {
  assert.deepEqual(needs["timing.change.request"], ["horses", "registrationRequests", "settings", "ownerPeriods"]);
  assert.deepEqual(needs["timing.change.cancel"], ["registrationRequests"]);
  assert.ok(needs["timing.change.review"].includes("horses") && needs["timing.change.review"].includes("settings") && financialActions.has("timing.change.review"));
  assert.ok(needs["stable.setup"].includes("registrationRequests"), "تجهيز الإسطبل يقرأ الطلبات ليغلقها");
  assert.deepEqual(["timing.change.request", "timing.change.cancel", "timing.change.review"].map(actionLabel),
    ["طلب تغيير موعد الدفع", "إلغاء طلب تغيير موعد الدفع", "مراجعة طلب تغيير موعد الدفع"]);
  for (const message of ["يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُرسل طلب تغيير موعد الدفع", "يوجد طلب تغيير موعد الدفع لهذا الخيل بانتظار المراجعة",
    "طلب تغيير موعد الدفع غير موجود", "هذا هو موعد الدفع الحالي للخيل", "تغيّر موعد الدفع لهذا الخيل بعد إرسال الطلب"])
    assert.ok(serverMessage(serverMessageKey(message), "en"), message);
  for (const key of ["timingChangeRequest", "timingChangeCurrent", "timingChangeRequested", "timingChangeHint", "timingChangeApproved", "timingChangeClosedStableFixed", "timingChangeCancel", "timingChangeApprove", "timingChangeClosed", "timingChangeCancelled"] as const)
    assert.ok(ar[key] && en[key] && !/\p{Script=Arabic}/u.test(en[key]), key);
  assert.equal(ar.timingChangeRequest, "طلب تغيير موعد الدفع");
});

test("التنبيهات للطرفين بلغة كل مستلم: الطلب للإدارة والموظف (D-128، P-020)، والقرار والإغلاق لمالك الخيل", () => {
  const members = [
    { id: "admin", role: "admin", disabled: false, membershipApproved: true },
    { id: "emp", role: "employee", disabled: false, membershipApproved: true },
    { id: "u_owner", role: "owner", ownerRecordId: "o", disabled: false, membershipApproved: true },
    { id: "u_other", role: "owner", ownerRecordId: "o2", disabled: false, membershipApproved: true },
  ];
  assert.deepEqual(pushRecipients({ kind: "boarding_new", timingChange: true, stableId: "s" }, members), ["admin", "emp"]);
  assert.deepEqual(pushRecipients({ kind: "boarding_approved", timingChange: true, stableId: "s", ownerId: "o", recipientId: "u_owner" }, members), ["u_owner"]);
  const title = (event: Parameters<typeof pushMessage>[0], language: "ar" | "en") => pushMessage(event, "u", "tag", 1, language).notification;
  assert.deepEqual(title({ kind: "boarding_new", timingChange: true, stableId: "s" }, "ar"), { title: "طلب تغيير موعد الدفع", body: "افتح الطلبات لمراجعته." });
  // إسطبلي (الجولة ٢٩، مراجعة ن-3/البند ٦): الإنجليزي لفظ واحد من القاموس ("due date")، كما في البطاقة. التحقق نفسه.
  assert.deepEqual(title({ kind: "boarding_new", timingChange: true, stableId: "s" }, "en"), { title: "Due date change request", body: "Open Requests to review it." });
  assert.equal(title({ kind: "boarding_approved", timingChange: true, stableId: "s" }, "ar").title, "قُبل طلب تغيير موعد الدفع");
  assert.equal(title({ kind: "boarding_approved", timingChange: true, stableId: "s" }, "en").title, "Due date change approved");
  assert.equal(title({ kind: "boarding_rejected", timingChange: true, stableId: "s" }, "ar").title, "رُفض طلب تغيير موعد الدفع");
  assert.equal(title({ kind: "boarding_rejected", timingChange: true, timingClosed: true, stableId: "s" }, "ar").title, "أُغلق طلب تغيير موعد الدفع");
  assert.equal(title({ kind: "boarding_rejected", timingChange: true, timingClosed: true, stableId: "s" }, "en").title, "Due date change request closed");
  // طلب إيواء عادي بعناوينه كما كانت.
  assert.equal(title({ kind: "boarding_new", stableId: "s" }, "ar").title, "طلب إيواء جديد");
});

// إسطبلي (الجولة ٢٩، مراجعة م-2): «طلب تغيير موعد الدفع» (ومثله «طلب إضافة الخدمة») يراجعه مالك الإسطبل وحده. كان الموظف
// يراه في عدّاد «الطلبات» وفي «طلب ينتظر مراجعتك» بلا زر له، ومالك الإسطبل يراه في مهمة «مراجعة طلبات الإيواء».
// D-128 (P-017 وP-020، ٢٢ ديسمبر): صار الموظف يراجعهما، فيُعدّان له.
test("م-2 ثم D-128: طلب تغيير الموعد يُعدّ للموظف كذلك لأنه يراجعه، ومهمة مالك الإسطبل باسم «مراجعة الطلبات»", () => {
  const s = ask(stable());
  assert.equal(requestsToReview(s.registrationRequests, "employee").length, 1);
  assert.equal(requestsToReview(s.registrationRequests, "owner").length, 0);
  assert.equal(requestsToReview(s.registrationRequests, "admin").length, 1);
  assert.equal(operationalFollowUp(s, TODAY, "employee").pendingRequests.length, 1);
  const forAdmin = operationalFollowUp(s, TODAY, "admin");
  assert.equal(forAdmin.pendingRequests.length, 1);
  const title = (r: { requestType?: string }[]) => (ar as Record<string, string>)[requestsTaskKey(r)];
  assert.equal(title(forAdmin.pendingRequests), "مراجعة الطلبات");
  // طلب الإيواء يراه الموظف (يراجعه)، والمهمة حين تكون كل الطلبات طلبات إيواء تبقى «مراجعة طلبات الإيواء».
  const boarding = { ...s, registrationRequests: [{ id: "b1", requestType: "boarding", horseName: "سهم", ownerName: "فهد", status: "pending" }] } as State;
  assert.equal(requestsToReview(boarding.registrationRequests, "employee").length, 1);
  assert.equal(title(operationalFollowUp(boarding, TODAY, "employee").pendingRequests), "مراجعة طلبات الإيواء");
  assert.match(readFileSync("src/follow-up-ui.tsx", "utf8"), /title: t\(requestsTaskKey\(pendingRequests\)\)/);
  assert.deepEqual([ar.reviewRequests, en.reviewRequests], ["مراجعة الطلبات", "Review requests"]);
  // كل عدّادات الطلبات في التطبيق (شريحة «الطلبات»، و«… ينتظر مراجعتك»، وعدّاد القائمة) تأخذ القائمة بحسب الدور.
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /const pending = requestsToReview\(s\.registrationRequests, a\?\.role\)/);
  assert.match(app, /operationalFollowUp\(s, inventoryDay, staffLedger \? "employee" : a\.role\)/);
});

// إسطبلي (الجولة ٢٩، مراجعة ن-4): طلب مفتوح ثم غيّر مالك الإسطبل موعد الخيل من نموذجه (أو أخرجه، أو نقله لمالك آخر). كان الطلب
// يبقى معلقًا، والقبول يُرفض، فلا خيار إلا «رفض الطلب» فيصل للمالك «رُفض» مع أن طلبه نُفّذ. الآن يُغلق تلقائيًا بسبب يقوله.
test("ن-4: تغيّر موعد الخيل أو حالته أو مالكه بعد الطلب يُغلق الطلب المفتوح تلقائيًا بسبب واضح، لا «رُفض»", () => {
  const changes: [string, (s: State) => State][] = [
    ["الموعد", (s) => run(s, admin, "horse.save", { ...s.horses[0], paymentTiming: "start" }, "horse1")],
    ["الإخراج", (s) => run(s, admin, "horse.checkout", { exitReason: "customer_request", exitDate: TODAY }, "horse1")],
    ["المالك", (s) => run(s, admin, "horse.save", { ...s.horses[0], ownerId: "o2", ownerTransfer: "move" }, "horse1")],
  ];
  for (const [name, change] of changes) {
    let s = ask(stable());
    const id = pendingOf(s).id;
    s = change(s);
    const r = s.registrationRequests.find((x) => x.id === id)!;
    assert.deepEqual([r.status, r.closedReason], ["closed", TIMING_CLOSED_HORSE_CHANGED], name);
    assert.throws(() => run(s, admin, "timing.change.review", { decision: "reject" }, id), /تغيرت حالة الطلب/, name);
    const html = plain(renderToStaticMarkup(createElement(TimingRequestCard, { request: r, actor: owner, ask: () => {} })));
    assert.match(html, /أُغلق الطلب/, name);
    assert.match(html, /تغيّر موعد الدفع لهذا الخيل أو حالته أو مالكه بعد إرسال الطلب، فأُغلق الطلب دون قرار\./, name);
    assert.doesNotMatch(html, /رُفض/, name);
  }
  // تعديل لا يمس الموعد ولا الحالة ولا المالك (الاسم مثلًا) يُبقي الطلب مفتوحًا.
  const kept = run(ask(stable()), admin, "horse.save", { ...stable().horses[0], name: "نجمة الصباح" }, "horse1");
  assert.equal(pendingOf(kept).status, "pending");
  assert.ok(needs["horse.save"].includes("registrationRequests") && needs["horse.checkout"].includes("registrationRequests"));
  assert.match(en.timingChangeClosedHorseChanged, /^The horse's due date, status or owner changed after the request was sent/);
});

// إسطبلي (الجولة ٢٩، مراجعة ن-3 / البند ٦): في البطاقة الإنجليزية الواحدة كان لفظان لمعنى واحد ("Payment date change request"
// فوق "Current due date"). الآن "due date" وحده، وهو لفظ القاموس (glossary-en: Boarding fee due date)، في البطاقة والتنبيهات ورسائل الخادم.
test("الإنجليزي في «طلب تغيير موعد الدفع» لفظ واحد من القاموس: due date", () => {
  const texts = [
    ...Object.entries(en).filter(([k]) => k.startsWith("timingChange")).map(([, v]) => v),
    ...Object.entries(serverMessages).filter(([k]) => k.startsWith("timingRequest")).map(([, v]) => v.en),
    ...(["boarding_new", "boarding_approved", "boarding_rejected"] as const).flatMap((kind) => [false, true].map((timingClosed) =>
      pushMessage({ kind, timingChange: true, timingClosed, stableId: "s" }, "u", "tag", 1, "en").notification.title)),
  ];
  for (const text of texts) assert.doesNotMatch(text, /payment date/i, text);
  assert.equal(en.timingChangeRequest, "Due date change request");
  assert.match(en.timingChangeCurrent, /^Current due date:/);
});
