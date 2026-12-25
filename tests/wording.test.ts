// >>> wording.test
// إسطبلي (T-146): كلام التطبيق بعد موافقة أمجد: لفظ واحد لكل معنى، ولا لفظ ممنوع يرجع.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { statementTotalsLabels } from "../src/account-labels";
import { tourSteps } from "../src/tour-steps";
import { guidesForRole } from "../src/help-content";
import { RELEASE_NOTES } from "../src/release-notes";
import { FREE_OWNER_TEXT } from "../functions/src/services";
import { Sim } from "./independent-ledger/kit";
import { earliestDue, emptyState, visibleState } from "../functions/src/domain";
import { activityDetail } from "../functions/src/activity-detail";
const words = Object.entries(ar) as [string, string][];
const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("ولا نص في الواجهة يقول «الخيول» أو «مجانًا» لزر الإسطبل أو أرقامًا هندية", () => {
  assert.deepEqual(words.filter(([, v]) => v.includes("الخيول")).map(([k]) => k), []);
  assert.deepEqual(words.filter(([, v]) => /[٠-٩]/.test(v)).map(([k]) => k), []);
  assert.equal(ar.policyFreeOwner, FREE_OWNER_TEXT);
});
test("زر إنشاء الإسطبل باسم واحد قبل الدخول", () => {
  for (const key of ["registerYourStableForFree", "registerYourStable", "lwCloseButton", "lwHeroPrimary"] as const) {
    assert.equal(ar[key], "أنشئ حساب إسطبلك", key);
    assert.equal(en[key], "Create your stable account", key);
  }
});
test("مالك الخيل يقرأ «دفعاتي»، والإسطبل «الدفعات المستلمة»", () => {
  assert.match(statementTotalsLabels("2026-12-24", true).paid, /^دفعاتي حتى /);
  assert.match(statementTotalsLabels("2026-12-24").paid, /^الدفعات المستلمة حتى /);
});
test("وكيل المالك يجد طلب الإيواء في التعليمات، وجولته كجولة المالك", () => {
  const titles = guidesForRole("viewer").flatMap((x) => x.topics.map((y) => y.title));
  assert.ok(titles.includes(ar.howDoIRequestHorseRegistration), titles.join("|"));
  const ids = (role: string) => tourSteps({ role }).map((x) => x.id);
  assert.deepEqual(ids("viewer"), ids("owner"));
});
test("رسائل الخادم تتبع القاموس: «موقوفة»، و«يسجّل الإسطبل»", () => {
  const server = ["functions/src/layers.ts", "functions/src/service-commands.ts", "functions/src/server-messages.ts", "functions/src/domain.ts"].map(source).join("\n");
  assert.doesNotMatch(server, /عضويتك في هذا الإسطبل معطلة|تُسجَّل الإدارة|هذه الخيول/);
});
test("النماذج الثلاثة تقول ما حدث، لا «تم الحفظ بنجاح»", () => {
  const app = source("src/App.tsx");
  for (const [title, done] of [["restoreHorse", "doneHorseReturned"], ["checkHorseOut", "doneHorseLeft"], ["cancelRecordedPayment", "donePaymentCancelled"]])
    assert.match(app, new RegExp(`title: message\\("${title}"\\),\\s*done: message\\("${done}"\\)`), title);
  assert.match(app, /\? message\("categoryChangedNewUseFollowsTheUpdated"\) : form\.done\)/);
});
test("سجل العمليات يسمّي الصنف والمالك، والشراء بلا مبلغ", () => {
  const state = { ...emptyState(), mealTypes: [{ id: "m1", name: "برسيم" }], owners: [{ id: "o1", displayName: "فهد" }], inventoryTransactions: [{ id: "t1", mealTypeId: "m1" }] };
  const detail = (action: string, id: string) => activityDetail(state, state, { action, id, requestId: "r", data: { total: 500 } } as any);
  for (const [action, id] of [["stock.purchase", "m1"], ["stock.move", "m1"], ["stock.reconcile", "m1"], ["meal.save", "m1"], ["stock.purchase.correct", "t1"]])
    assert.deepEqual(detail(action, id), { itemName: "برسيم" }, action);
  assert.deepEqual(detail("owner.save", "o1"), { personName: "فهد" });
});
test("ملاحظات أمجد (D-139): «عجز» لحالها، ولا «المتأخر على الملاك»، والمالك من نموذج الخيل نفسه", () => {
  assert.deepEqual([ar.costsExceedIncome, en.costsExceedIncome], ["عجز", "Shortfall"]);
  assert.deepEqual(words.filter(([, v]) => v.includes("المتأخر على الملاك")).map(([k]) => k), []);
  for (const name of [ar.registeredOwnerOption, ar.registerNewOwner]) assert.ok(ar.enterTheHorseSNameAndChoose.includes(`«${name}»`), name);
});
test("«ما الجديد»: النسخة الحالية وحدها، وستة أسطر بالكثير، وكل سطر قصير", () => {
  assert.match(source("src/App.tsx"), /RELEASE_NOTES\.slice\(0, 1\)\.map\(/);
  assert.ok(RELEASE_NOTES[0].items.length <= 6);
  assert.deepEqual(RELEASE_NOTES[0].items.filter((x) => x.length > 70), []);
});
test("اسم المالك في السجل يصل لصاحبه وحده، ولا يصله اسم صنف (P-072)", () => {
  const state = { ...emptyState(), mealTypes: [{ id: "m1", name: "برسيم" }], owners: [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }] };
  const line = (action: string, id: string, ownerId?: string) => ({ id: action + id, action, ...(ownerId ? { ownerId } : {}), ...activityDetail(state, state, { action, id, requestId: "r", data: {} } as any) });
  const activities = [line("owner.save", "o1", "o1"), line("owner.save", "o2", "o2"), line("meal.save", "m1")];
  const seen = visibleState({ ...emptyState(), activities } as any, { uid: "u1", role: "owner", ownerRecordId: "o1", displayName: "فهد" } as any).activities;
  assert.deepEqual(seen.map((x: any) => x.personName || x.itemName), ["فهد"]);
});
test("«أقرب استحقاق»: إيواء ديسمبر مدفوع وعليه خدمة 100 تستحق 31/12: موعد الخدمة لا يناير، وبعد سدادها دورة الإيواء القادمة", () => {
  const k = new Sim("wd"), h = k.horse("2026-12-01", "برق", "fahd", { paymentTiming: "end" });
  k.do("2026-12-01", "service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 100 }, undefined, "10:00:00");
  k.pay("2026-12-02", h, 1000); k.do("2026-12-03", "service.record", { serviceId: k.s.services[0].id, horseId: h, date: "2026-12-03", quantity: 1, expectedUnitPrice: 100 });
  assert.equal(earliestDue(k.s, k.h(h), "2026-12-03"), "2026-12-31");
  k.pay("2026-12-04", h, 100); assert.equal(earliestDue(k.s, k.h(h), "2026-12-04"), "2027-01-31");
});
test("أثناء تصحيح دفعة لا يفتح التبويب نفسه دفعة جديدة، والموظف لا يقرأ «دفعاتي»", () => {
  assert.match(source("src/account-ui.tsx"), /disabled=\{busy \|\| !!editing\}\s*onClick=\{\(\) => guard\(openPay\)\}/);
  assert.match(source("src/App.tsx"), /mine=\{!!ownerId\}/);
});
// <<< wording.test
