// إسطبلي (T-157): رد ضايع ثم تعديل، أو بيع، أو إغلاق وفتح: سجل واحد، ولا «تم» والمكتوب غير المعروض. الشاشة وexecute والخادم الحقيقية (send-harness.ts). الأرقام من المواصفة: حدوة 85.75، مرتان 171.50 وثلاث 257.25.
import "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { world, H } from "./send-harness";
import { SID } from "./permission-server";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T09:30:00Z") });
const DIFFERENT = /حُفظت العملية الأولى من هذا النموذج، ولم يُحفظ ما غيّرته بعدها/, BEFORE = /هذه العملية محفوظة من قبل/, MOVED = /انتقل «نجمة» من فهد إلى سعد بعد فتح هذا النموذج/;
/** سجّل حدوة مرتين والرد ضاع. */
async function lostHoof(t: any, who: "primary" | "employee" = "primary") {
  const w = await world(t, who), panel = w.services();
  await panel.press(/تسجيل خدمة/); await panel.fill(/^الكمية/, "2"); w.net.next = "lost-reply"; await panel.press("تسجيل"); await w.settle();
  assert.deepEqual([w.owed(), w.screenOf.toast], [{ fahd: 171.5 }, ""]);
  return { w, panel };
}
test("خدمة 171.50 انحفظت وضاع ردها، ثم صار العدد 3: لا كتابة ثانية، ويرى 171.50، ويعدّلها إلى 257.25 وسجل واحد", async (t) => {
  const { w, panel } = await lostHoof(t);
  await panel.fill(/^الكمية/, "3"); await panel.press("تسجيل");
  assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 171.5 }, 1], "كانت 428.75 بسجلين");
  assert.equal(w.screenOf.toast, ""); await w.arrive();
  assert.match(panel.text(), DIFFERENT); assert.match(panel.text(), /171\.50 ر\.س · على فهد/);
  await panel.press("إلغاء المسجَّل وتسجيله من جديد"); await panel.fill(/سبب الإلغاء/, "العدد ثلاث"); await panel.press("إلغاء التسجيل"); await w.arrive();
  assert.equal(panel.field(/^الكمية/).value, "3", "ما كتبه يعود");
  await panel.press("تسجيل"); await w.arrive();
  assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 257.25 }, 1]);
});
test("الموظف في يومه يعدّل ما سجّله هو، وبعد دفعة عليه يرى من يصحّحه بلا زر", async (t) => {
  const { w, panel } = await lostHoof(t, "employee");
  await panel.fill(/^الكمية/, "3"); await panel.press("تسجيل"); await w.arrive();
  assert.ok(panel.buttons().includes("إلغاء المسجَّل وتسجيله من جديد"));
  const { accountRevision } = await import("../functions/src/accounts"), s = w.server.read();
  await w.other("income.pay", { paymentType: "partial", periods: [], amount: 50, paidAt: "2026-12-10", method: "cash", expectedRevision: accountRevision(s, s.horses.find((h) => h.id === H)!) }, H); await w.arrive();
  assert.ok(!panel.buttons().includes("إلغاء المسجَّل وتسجيله من جديد")); assert.match(panel.text(), /على هذا البند دفعة مسجّلة؛ تعديله أو إلغاؤه لمالك الإسطبل أو نائبه/, "السبب، ومن يصحّحه");
});
test("دفعة 100 انحفظت وضاع ردها ثم صارت 150: المكتوب 100 وظاهر له، ولا «تم»", async (t) => {
  const w = await world(t); await w.other("expense.save", { name: "علاج", cost: 300, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-05" }); await w.arrive();
  const account = w.account(), paid = () => w.server.read().income.filter((r) => r.status === "collected").map((r) => r.amount);
  await account.fill(/^المبلغ المستلم/, "100"); w.net.next = "lost-reply"; await account.press("حفظ"); await w.settle(); assert.deepEqual(paid(), [100]);
  await account.fill(/^المبلغ المستلم/, "150"); await account.press("حفظ"); await w.settle();
  assert.deepEqual([paid(), w.screenOf.toast], [[100], ""], "كانت الشاشة تقول «تم» والمكتوب 100"); await w.arrive();
  assert.match(account.text(), DIFFERENT); assert.match(account.text(), /دفعة نجمة · 100\.00 ر\.س · على فهد/); assert.doesNotMatch(account.text(), /150\.00 ر\.س · على/);
  await account.press("تعديل السجل المحفوظ"); assert.match(account.text(), /سبب التصحيح/);
});
test("الدفعة نفسها أُعيدت بعد رد ضايع، والكشف تغيّر بها: محفوظة من قبل، ودفعة واحدة", async (t) => {
  const w = await world(t); await w.other("expense.save", { name: "علاج", cost: 300, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-05" }); await w.arrive();
  const account = w.account(); await account.fill(/^المبلغ المستلم/, "100"); w.net.next = "lost-reply"; await account.press("حفظ"); await w.arrive(); await account.press("حفظ"); await w.arrive();
  assert.deepEqual([w.server.read().income.length, w.screenOf.toast], [1, ""]); assert.match(account.text(), BEFORE); assert.match(account.text(), /100\.00 ر\.س · على فهد/);
});
for (const [choice, after] of [["keep", { fahd: 171.5 }], ["move", { saad: 171.5 }]] as const)
  test(`رد ضايع ثم بيع «${choice}» ثم ضغطة: خدمة واحدة 171.50، والمعروض من هي عليه الآن`, async (t) => {
    const { w, panel } = await lostHoof(t); await w.sell("saad", choice); await w.arrive();
    assert.match(panel.text(), MOVED); await panel.press("تأكيد التسجيل على سعد"); await panel.press("احفظ على سعد"); await w.settle();
    assert.deepEqual([w.owed(), w.charges().length], [after, 1]); assert.match(panel.text(), BEFORE); assert.match(panel.text(), choice === "keep" ? /171\.50 ر\.س · على فهد/ : /171\.50 ر\.س · على سعد/);
  });
test("خدمة: أُغلق النموذج بعد رد ضايع وبيع، وفُتح وكُتبت البيانات نفسها: لا تتكرر", async (t) => {
  const { w, panel } = await lostHoof(t); await panel.press("إلغاء"); await w.sell("saad", "keep"); await w.arrive();
  await panel.press(/تسجيل خدمة/); await panel.fill(/^الكمية/, "2"); await panel.press("تسجيل");
  if (/سجل مطابق/.test(panel.text())) await panel.press("تسجيل مرة أخرى");
  assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 171.5 }, 1]);
});
const fill = async (form: any, cost = "100") => { await form.fill(/^اسم المصروف/, "علاج"); await form.fill(/^على من/, "owner"); await form.fill(/^التكلفة/, cost); };
for (const reopen of [false, true])
  test(`مصروف 100 على فهد ضاع رده ثم بيع «يبقى»${reopen ? "، والنموذج أُغلق وفُتح" : ""}: مصروف واحد`, async (t) => {
    const w = await world(t); let form = w.expense(); await fill(form); w.net.next = "lost-reply"; await form.press("حفظ"); await w.settle(); assert.deepEqual(w.owed(), { fahd: 100 });
    await w.sell("saad", "keep"); await w.arrive();
    if (reopen) { form = w.expense(); await fill(form); }
    else await form.press("تأكيد التسجيل على سعد");
    await form.press(reopen ? "حفظ" : "احفظ على سعد"); await w.settle(); if (w.screenOf.saved === undefined && form.buttons().some((x: string) => /نعم، احفظ/.test(x))) { await form.press(/نعم، احفظ/); await w.settle(); }
    assert.deepEqual([w.owed(), w.server.read().expenses.length], [{ fahd: 100 }, 1]); assert.match(w.card(), BEFORE); assert.match(w.card(), /علاج · 100\.00 ر\.س · على فهد/);
  });
test("مصروف تاريخه قبل البيع: السؤال عن المالك يظهر بعد البيع فيتغيّر المحتوى: رفض، ومصروف واحد (كان 200 على فهد)", async (t) => {
  const w = await world(t), form = w.expense(); await fill(form); await form.fill(/^تاريخ المصروف/, "2026-12-05"); w.net.next = "lost-reply"; await form.press("حفظ"); await w.settle();
  await w.sell("saad", "keep"); await w.arrive(); await form.press("تأكيد التسجيل على فهد"); await form.press("احفظ على فهد"); await w.settle();
  assert.deepEqual([w.owed(), w.server.read().expenses.length], [{ fahd: 100 }, 1]); assert.match(w.card(), DIFFERENT);
});
test("أول ضغطة بعد البيع، وسبقها فشل لسبب آخر: ولا شيء على سعد؛ وضغطتان بلا تأكيد: صفر؛ وبيع ثانٍ بعد التأكيد: تأكيد جديد", async (t) => {
  const w = await world(t), panel = w.services(); await panel.press(/تسجيل خدمة/); await panel.fill(/^الكمية/, "2"); w.net.next = "lost-request"; await panel.press("تسجيل"); await w.settle();
  await w.sell("saad", "keep");
  await panel.press("تسجيل"); await w.settle(); assert.match(w.screenOf.error, /انتقل الخيل إلى مالك آخر/, "البيع لم يصل الشاشة بعد: الخادم يرفض"); await panel.press("تسجيل"); await w.settle();
  assert.deepEqual(w.owed(), {}); await w.arrive();
  assert.match(panel.text(), MOVED); assert.equal(panel.field(/^الكمية/).value, "2", "المكتوب باقٍ"); assert.equal(panel.button("احفظ على سعد").disabled, true);
  await panel.press("تأكيد التسجيل على سعد"); assert.equal(panel.button("احفظ على سعد").disabled, false); assert.equal(panel.button("تم تأكيد التسجيل على سعد").disabled, true, "الزر في مكانه، فلا يقع الحفظ تحت ضغطة ثانية");
  await w.sell("nasser", "keep"); await panel.press("احفظ على سعد"); await w.settle(); assert.deepEqual(w.owed(), {}, "رقم مؤكَّد قديم يُرفض");
  await w.arrive(); assert.match(panel.text(), /من فهد إلى ناصر/); assert.equal(panel.button("احفظ على ناصر").disabled, true);
  await panel.press("تأكيد التسجيل على ناصر"); await panel.press("احفظ على ناصر"); await w.arrive();
  assert.deepEqual([w.owed(), w.screenOf.toast], [{ nasser: 171.5 }, "تم"]);
});
test("تأكيد الاسم يسقط إن غيّر التاريخ صاحب المبلغ؛ وبيع خيل آخر لا يطلب تأكيدًا", async (t) => {
  const w = await world(t), form = w.expense(); await fill(form); await w.sell("saad", "keep", "rih_horse"); await w.arrive(); assert.doesNotMatch(form.text(), /بعد فتح هذا النموذج/); assert.ok(form.buttons().includes("حفظ"));
  await w.sell("saad", "keep"); await w.arrive(); await form.press("تأكيد التسجيل على سعد"); await form.fill(/^تاريخ المصروف/, "2026-12-05");
  assert.equal(form.button("احفظ على فهد").disabled, true); await form.press("تأكيد التسجيل على فهد"); await form.press("احفظ على فهد"); await w.settle(); assert.deepEqual(w.owed(), { fahd: 100 });
});
test("سجل مطابق من جهاز آخر: سؤال يُتجاوز بضغطة، لا منع. الخدمة والمصروف والدفعة", async (t) => {
  const w = await world(t); await w.other("service.record", { horseId: H, serviceId: "hoof_service", quantity: 1, date: "2026-12-10", expectedUnitPrice: 85.75 });
  await w.other("expense.save", { name: "علاج", cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-10" }); await w.arrive();
  const panel = w.services(); await panel.press(/تسجيل خدمة/); await panel.press("تسجيل"); assert.match(panel.text(), /يوجد سجل مطابق حُفظ قبل قليل: حدوة.*85\.75 ر\.س · على فهد/); assert.equal(w.net.sent.length, 0);
  await panel.press("تسجيل مرة أخرى"); await w.arrive(); assert.equal(w.charges().length, 2);
  const form = w.expense(); await fill(form); await form.press("حفظ"); assert.match(form.text(), /يوجد سجل مطابق حُفظ قبل قليل: علاج · 100\.00/); await form.press(/نعم، احفظ/); await w.arrive(); assert.equal(w.server.read().expenses.length, 2);
  const pay = async () => { const a = w.account(); await a.fill(/^المبلغ المستلم/, "40"); await a.press("حفظ"); return a; }; await pay(); await w.arrive(); const again = await pay();
  assert.match(again.text(), /يوجد سجل مطابق حُفظ قبل قليل: دفعة نجمة · 40\.00/); await again.press("تسجيل مرة أخرى"); await w.arrive(); assert.equal(w.server.read().income.length, 2);
});
test("إيصال قديم بلا بصمة: «راجعها» مع السجل، لا «تم»؛ وطلب من نسخة تطبيق قديمة يُقبل ولا يتكرر", async (t) => {
  const { w, panel } = await lostHoof(t); for (const key of [...w.server.rows.keys()]) if (key.includes("/commandReceipts/")) w.server.rows.delete(key);
  await panel.press("تسجيل"); await w.arrive(); assert.match(panel.text(), /محفوظة من قبل\. راجع المسجَّل/); assert.match(panel.text(), /171\.50/); assert.deepEqual([w.charges().length, w.screenOf.toast], [1, ""]);
  // شكل النسخة القديمة: المعرّف نفسه والبيانات نفسها، والنجاح `ok` وحده يكفيها.
  const old = { stableId: SID, action: "service.record", data: { horseId: H, serviceId: "hoof_service", quantity: 1, date: "2026-12-10", expectedUnitPrice: 85.75 } }, send = () => w.server.operate("employee", old.action, old.data, undefined, "2026-12-10T10:00:00.000Z", "old_client_1");
  assert.equal((await send()).ok, true); const before = w.server.dump(); assert.equal((await send()).ok, true); assert.equal(w.server.dump(), before);
});
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, policy: { freeHours: 12, noShow: "full", percent: 0 } };
test("دفعة زائر 50 انحفظت وضاع ردها ثم صارت 60: المكتوب 50 ويُعرض، والنموذج لا يعلق: الدفعة بعدها تُسجَّل", async (t) => {
  const w = await world(t); await w.other("service.save", RIDE, undefined, undefined, "ride_service"); const { bookingPolicy } = await import("../functions/src/services");
  const id = "other_visit_1"; await w.other("booking.create", { who: "visitor", visitorName: "سارة", visitorPhone: "0500000001", serviceId: "ride_service", date: "2026-12-06", time: "15:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(RIDE as any, 150, "visitor").text }, undefined, "2026-12-05T06:00:00.000Z", id);
  await w.other("booking.attendance", { attended: true }, id); await w.arrive();
  const page = w.visitors(), paid = () => (w.server.read().visitorAccounts[0].payments || []).map((p: any) => p.amount);
  await page.press(/سارة/); await page.fill(/^مبلغ الدفعة/, "50"); w.net.next = "lost-reply"; await page.press("تسجيل الدفعة"); await w.settle(); assert.deepEqual(paid(), [50]);
  await page.fill(/^مبلغ الدفعة/, "60"); await page.press("تسجيل الدفعة"); await w.arrive(); assert.deepEqual([paid(), w.screenOf.toast], [[50], ""]); assert.match(w.card(), DIFFERENT); assert.match(w.card(), /دفعة · 50\.00 ر\.س · على سارة/);
  await page.fill(/^مبلغ الدفعة/, "20"); await page.press("تسجيل الدفعة"); await w.arrive(); assert.deepEqual([paid(), w.screenOf.toast], [[50, 20], "تم"]);
});
test("حجز انحفظ وضاع رده ثم تغيّر وقته في النموذج نفسه: حجز واحد، ويُعرض موعده", async (t) => {
  const w = await world(t); await w.other("service.save", RIDE, undefined, undefined, "ride_service"); await w.arrive(); const flow = w.booking();
  await flow.press("احجز موعدًا"); await flow.press("مالك خيل"); await flow.press(/^17:00/); await flow.check(/أُبلغ صاحب الحجز/); w.net.next = "lost-reply"; await flow.press(/^تأكيد الحجز/); await w.settle(); assert.equal(w.server.read().bookings.length, 1);
  await flow.press(/^19:00/); await flow.press(/^تأكيد الحجز/); await w.arrive(); assert.deepEqual([w.server.read().bookings.map((b: any) => b.time), w.screenOf.toast], [["17:00"], ""]); assert.match(w.card(), DIFFERENT); assert.match(w.card(), /ركوب .* 200\.00 ر\.س · على فهد/);
});
test("مصير المعرّف عُرف بالرفض: مصروف جديد بالمحتوى الأول بعده عملية جديدة، بسؤال السجل المطابق", async (t) => {
  const w = await world(t), form = w.expense(); await fill(form); w.net.next = "lost-reply"; await form.press("حفظ"); await w.settle(); await form.fill(/^التكلفة/, "150"); await form.press("حفظ"); await w.arrive(); assert.match(w.card(), DIFFERENT); assert.match(w.card(), /100\.00/);
  const next = w.expense(); await fill(next); await next.press("حفظ"); assert.match(next.text(), /يوجد سجل مطابق/); await next.press("نعم، احفظ"); await w.arrive(); assert.deepEqual([w.server.read().expenses.map((e: any) => e.cost), w.screenOf.toast], [[100, 100], "تم"]);
});
/** خدمة 171.50 محفوظة، والعدد 3 مكتوب، ونموذج الإلغاء مفتوح. */
async function replacing(t: any) {
  const { w, panel } = await lostHoof(t); await panel.fill(/^الكمية/, "3"); await panel.press("تسجيل"); await w.arrive();
  await panel.press("إلغاء المسجَّل وتسجيله من جديد"); await panel.fill(/سبب الإلغاء/, "العدد ثلاث"); return { w, panel };
}
const RECORD = "تسجيل خدمة حسب عدد المرات", GONE = /أُلغي المسجَّل: حدوة.*171\.50 ر\.س\. ولم يُسجَّل بديله بعد/;
for (const mode of ["lost-reply", "lost-request"] as const)
  test(`بديل الخدمة: ${mode === "lost-reply" ? "رد الإلغاء ضاع" : "الإلغاء ما وصل"}: لا نموذج حفظ حتى يؤكده الخادم، ثم 257.25 وسجل قائم واحد`, async (t) => {
    const { w, panel } = await replacing(t); w.net.next = mode; await panel.press("إلغاء التسجيل"); await w.arrive();
    assert.deepEqual([panel.buttons().includes("تسجيل"), panel.buttons().includes(RECORD)], [false, false], "لا طريق لحفظ جديد فوق القديم"); assert.equal(w.charges().length, mode === "lost-reply" ? 0 : 1);
    await panel.press("إلغاء التسجيل"); await w.arrive(); assert.equal(w.charges().length, 0); assert.match(panel.text(), GONE);
    await panel.press("تسجيل"); await w.arrive(); assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 257.25 }, 1]); assert.doesNotMatch(panel.text(), GONE);
  });
test("بديل الخدمة: أُلغي القديم وانقطع النت قبل الجديد: الشاشة تقولها، ولو أُغلق النموذج، والإعادة تحفظ مرة واحدة", async (t) => {
  const { w, panel } = await replacing(t); await panel.press("إلغاء التسجيل"); await w.arrive();
  w.net.next = "lost-request"; await panel.press("تسجيل"); await w.settle(); assert.deepEqual(w.owed(), {}); assert.match(panel.text(), GONE);
  await panel.press("إلغاء"); assert.match(panel.text(), GONE, "أُغلق النموذج"); await panel.press(RECORD); await panel.fill(/^الكمية/, "3"); w.net.next = "lost-reply"; await panel.press("تسجيل"); await w.arrive(); await panel.press("تسجيل");
  if (/سجل مطابق/.test(panel.text())) await panel.press("تسجيل مرة أخرى"); await w.arrive(); // حُفظ بمعرّف أول محاولة، فيراه النموذج الثاني سجلًا مطابقًا؛ والخادم يعرفه.
  assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 257.25 }, 1]); assert.doesNotMatch(panel.text(), GONE);
});
test("بديل الخدمة: السبب تغيّر بعد إلغاء ضاع رده: الإلغاء واحد والنموذج يعود", async (t) => {
  const { w, panel } = await replacing(t); w.net.next = "lost-reply"; await panel.press("إلغاء التسجيل"); await w.settle(); await panel.fill(/سبب الإلغاء/, "آخر"); await panel.press("إلغاء التسجيل"); await w.arrive();
  assert.match(panel.text(), GONE); await panel.press("تسجيل"); await w.arrive(); assert.deepEqual([w.owed(), w.charges().length], [{ fahd: 257.25 }, 1]);
});
test("بديل الخدمة: شهرها أُقفل: لا زر إلغاء، والسبب ظاهر، ولا نصف إلغاء", async (t) => {
  const { w, panel } = await lostHoof(t); await panel.fill(/^الكمية/, "3"); await panel.press("تسجيل"); await w.arrive();
  w.server.rows.set(`stables/${SID}/financialPeriods/2026-12`, { closed: true, startDate: "2026-12-01", endDate: "2026-12-31", summary: {}, basis: {} }); await w.arrive();
  assert.ok(!panel.buttons().includes("إلغاء المسجَّل وتسجيله من جديد")); assert.match(panel.text(), /هذه الخدمة في شهر مقفل\. لإلغائها افتح الشهر للتعديل/); assert.equal(w.charges().length, 1);
});
test("بديل الخدمة: عليها دفعة 171.50: قاعدة اليوم تسمح للإدارة: الدفعة تصير مقدّمة لفهد وتغطي البديل، ويبقى 85.75", async (t) => {
  const { w, panel } = await lostHoof(t); const { accountRevision, horseAccount } = await import("../functions/src/accounts"), s = w.server.read();
  await w.other("income.pay", { paymentType: "partial", periods: [], amount: 171.5, paidAt: "2026-12-10", method: "cash", expectedRevision: accountRevision(s, s.horses.find((h) => h.id === H)!) }, H);
  const view = () => { const x = w.server.read(), a = horseAccount(x, x.horses.find((h) => h.id === H)!, "2026-12-10", undefined, "fahd"); return [a.charged, a.outstanding, a.credit]; };
  await panel.fill(/^الكمية/, "3"); await panel.press("تسجيل"); await w.arrive(); await panel.press("إلغاء المسجَّل وتسجيله من جديد"); await panel.fill(/سبب الإلغاء/, "العدد"); await panel.press("إلغاء التسجيل"); await w.arrive(); assert.deepEqual(view(), [0, 0, 171.5]);
  await panel.press("تسجيل"); await w.arrive(); assert.deepEqual(view(), [257.25, 85.75, 0]);
});
for (const [name, minutes] of [["ساعة ودقيقة", 61], ["يوم", 1440]] as const)
  test(`الإرسال المعلّق نفسه بعد ${name}: سجل واحد (منع التكرار دائم، والساعة للتنبيه وحده)`, async (t) => {
    const { w, panel } = await lostHoof(t), now = Date.now(); mock.timers.setTime(now + minutes * 60000);
    try { await panel.press("تسجيل"); await w.arrive(); assert.deepEqual([w.owed(), w.charges().length, w.screenOf.toast], [{ fahd: 171.5 }, 1, ""]); assert.match(panel.text(), BEFORE); } finally { mock.timers.setTime(now); }
  });
for (const kind of ["خدمة", "مصروف"] as const)
  test(`${kind}: الضغطة الأولى ما وصلت الخادم، ثم بيع، ثم ضغطة بلا تأكيد: صفر كتابة، ويُطلب تأكيد الاسم`, async (t) => {
    const w = await world(t), view: any = kind === "خدمة" ? w.services() : w.expense(); if (kind === "خدمة") { await view.press(/تسجيل خدمة/); await view.fill(/^الكمية/, "2"); } else await fill(view);
    w.net.next = "lost-request"; await view.press(kind === "خدمة" ? "تسجيل" : "حفظ"); await w.settle(); await w.sell("saad", "keep");
    await view.press(kind === "خدمة" ? "تسجيل" : "حفظ"); await w.settle(); assert.deepEqual(w.owed(), {}, "البيع ما وصل الشاشة: الخادم يرفض"); await w.arrive();
    const save = view.button("احفظ على سعد"); assert.equal(save.disabled, true); await save.onClick?.({}); await w.settle(); assert.deepEqual(w.owed(), {}); assert.ok(view.buttons().includes("تأكيد التسجيل على سعد"));
  });
test("الاسم المقترح: مصروف بتاريخ يوم البيع نفسه على الحالي، واللي قبله بيوم على السابق، وكذا ينحفظ", async (t) => {
  for (const [day, name, want] of [["2026-12-10", "سعد", { saad: 100 }], ["2026-12-09", "فهد", { fahd: 100 }]] as const) {
    const w = await world(t), form = w.expense(); await fill(form); await form.fill(/^تاريخ المصروف/, day); await w.sell("saad", "keep"); await w.arrive();
    await form.press(`تأكيد التسجيل على ${name}`); await form.press(`احفظ على ${name}`); await w.arrive(); assert.deepEqual(w.owed(), want, day); t.mock.restoreAll();
  }
});
test("نموذج أخذ معرّف محاولة معلّقة من نموذج أُغلق يبقى عليه: حُفظ 100 وضاع رده ثم صار 150: مصروف واحد (كان 250)", async (t) => {
  const w = await world(t); let form = w.expense(); await fill(form); w.net.next = "lost-request"; await form.press("حفظ"); await w.settle();
  form = w.expense(); await fill(form); w.net.next = "lost-reply"; await form.press("حفظ"); await w.settle(); assert.deepEqual(w.owed(), { fahd: 100 });
  await form.fill(/^التكلفة/, "150"); await form.press("حفظ"); await w.arrive();
  assert.deepEqual([w.owed(), w.server.read().expenses.length, w.screenOf.toast], [{ fahd: 100 }, 1, ""]); assert.match(w.card(), DIFFERENT);
});
test("وبالعكس: نموذج أُرسل بمعرّفه لا ينتقل إلى معرّف معلّق يطابق ما كُتب بعد تعديله: سجل واحد لكل نموذج", async (t) => {
  const w = await world(t); let form = w.expense(); await fill(form); w.net.next = "lost-request"; await form.press("حفظ"); await w.settle();
  form = w.expense(); await fill(form, "150"); w.net.next = "lost-reply"; await form.press("حفظ"); await w.settle(); await form.fill(/^التكلفة/, "100"); await form.press("حفظ"); await w.arrive();
  assert.deepEqual([w.owed(), w.server.read().expenses.length, w.screenOf.toast], [{ fahd: 150 }, 1, ""]); assert.match(w.card(), DIFFERENT);
});
