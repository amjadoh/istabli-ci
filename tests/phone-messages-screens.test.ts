// إسطبلي (D-127): الجولة بلفظ العضوية ولا تُفتح فوق الحجز، والسند بعد دفعة الموظف، والدعوة لبريد آخر تبان قبل الضغط.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tourSteps, tourWaits } from "../src/tour-steps";
import { layerFunctions } from "../functions/src/layers";
import { inviteTokenHash, newInviteToken } from "../functions/src/layer-rules";

const text = (role: string, primary?: boolean) => tourSteps({ role, primary }).map((x) => x.title + " " + x.body).join("\n");
test("الجولة التعريفية بلفظ كل عضوية، والموظف لا تعرض له ما لا يراه", () => {
  assert.match(text("admin", true), /جولة سريعة لمالك الإسطبل/);
  assert.match(text("admin", false), /جولة سريعة لنائب مالك الإسطبل/);
  assert.match(text("viewer"), /جولة سريعة لوكيل المالك/);
  const staff = text("employee");
  assert.match(staff, /جولة سريعة للموظف/);
  assert.doesNotMatch(staff, /جولة سريعة لمالك|صورتك المالية|أضف راتبًا|إيرادات الشهر وتكاليفه|هنا تضيف خدماتك/);
});
test("من دخل من «احجز زيارتك» لا تُفتح الجولة فوق شاشة الحجز، وتبقى لدخوله التالي", () => {
  assert.equal(tourWaits("book", false), true);
  assert.equal(tourWaits("", false), false);
  assert.equal(tourWaits("book", true), false);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /tourOffered\.current = who;\s*if \(tourWaits\(afterEnter\.get\(stables\.current\), !!previewing\)\) return;/);
  assert.doesNotMatch(app.slice(app.indexOf("const intent = afterEnter.get"), app.indexOf('afterEnter.set("");')), /needsTour/, "الحجز لا ينتظر جولة لن تُفتح");
});
test("بعد حفظ دفعة يبقى الكشف بسندها ولو أُعيد رسم النافذة (الموظف)", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  const pay = app.slice(app.indexOf("onPay={async (data, requestId)"), app.indexOf('setToast(message("paymentRecordedAndAllocatedToDues"))'));
  assert.match(pay, /setAccountView\("statement"\); setSavedReceipt\(result\.requestId \|\| requestId/);
  assert.match(app, /openReceiptId=\{savedReceipt\}/);
});
test("دعوة لبريد آخر: المعاينة تقول ذلك لمن دخل بحساب غيره، ولا تكشف البريد، ومن لم يدخل كما كان", async () => {
  const token = newInviteToken(), rows: Record<string, any> = {
    ["invites/" + inviteTokenHash(token)]: { stableId: "stable_alpha", createdBy: "boss", role: "employee", status: "open", expiresAt: { toMillis: () => Date.now() + 1e7 }, recipientHash: inviteTokenHash("staff@example.test") },
    // إسطبلي (العطل 32، D-131): المعاينة بشرط القبول نفسه: منشئ الدعوة عضو فعّال يحق له دعوتها.
    "stables/stable_alpha/users/boss": { role: "admin", primary: true, membershipApproved: true, disabled: false },
    "stables/stable_alpha": { name: "نجد" } };
  const db = { doc: (path: string) => ({ get: async () => ({ exists: !!rows[path], data: () => rows[path] }) }) };
  const api = layerFunctions(db as any, {}, async () => ({}) as any);
  const see = (email?: string, verified = true) => (api.invitePreview as any).run({ data: { token }, ...(email ? { auth: { uid: "u", token: { email, email_verified: verified } } } : {}) });
  assert.equal((await see("other@example.test")).otherAccount, true);
  for (const mine of [await see("Staff@example.test"), await see(), await see("other@example.test", false)]) assert.deepEqual(mine, { valid: true, stableName: "نجد", role: "employee" });
  assert.doesNotMatch(JSON.stringify(await see("other@example.test")), /staff@/);
  assert.match(readFileSync("src/layers-ui.tsx", "utf8"), /session\.signedIn && preview\.otherAccount \? \(/);
  // إسطبلي (س-41، D-133): شعار الإسطبل مع اسمه لحامل دعوة صالحة، بلا معرّف الإسطبل؛ ودعوة منتهية لا تعيد شيئًا.
  rows["stables/stable_alpha"].logo = 7; rows["stables/stable_alpha/files/logo"] = { contentType: "image/png", data: Buffer.from("png"), version: 7, updatedBy: "boss" };
  assert.deepEqual(await see(), { valid: true, stableName: "نجد", role: "employee", logo: "data:image/png;base64," + Buffer.from("png").toString("base64") });
  rows["invites/" + inviteTokenHash(token)].status = "revoked";
  assert.deepEqual(await see(), { valid: false });
});
