// إسطبلي (الجولة ٢٥): رسالة حذف حساب مالك الإسطبل كانت تَعِد بـ«نقل ملكية الإسطبل» عن طريق إدارة المنصة، ولا يوجد إجراء كهذا.
// الآن تقول ما يحل المانع فعلًا، بأسماء الأزرار الموجودة، باللغتين.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { serverMessages } from "../functions/src/server-messages";

test("لا وعد بنقل ملكية الإسطبل، فلا إجراء له في الخادم", () => {
  const server = readdirSync("functions/src").filter(f => f.endsWith(".ts")).map(f => readFileSync("functions/src/" + f, "utf8")).join("\n");
  assert.doesNotMatch(server, /transferOwnership|transfer_ownership|ownership\.transfer/);
  const owner = serverMessages.youAreTheOnlyStableOwnerAndOtherMembers;
  const records = serverMessages.theStableHasHorsesOrBookingsContactTheStable;
  for (const text of [owner.ar, records.ar, ar.ifYouAreTheSoleStableOwner]) assert.doesNotMatch(text, /نقل (?:ال)?ملكية|إدارة المنصة/u);
  for (const text of [owner.en, records.en, en.ifYouAreTheSoleStableOwner]) assert.doesNotMatch(text, /transfer ownership|contact the platform/i);
});

test("الرسالة تسمّي ما يحل المانع: إزالة الأعضاء من «الأعضاء»، وإرسال بلاغ من قائمة الاسم", () => {
  const owner = serverMessages.youAreTheOnlyStableOwnerAndOtherMembers;
  assert.ok(owner.ar.includes("«" + ar.members + "»") && owner.ar.includes("أزِلهم"));
  assert.ok(owner.en.includes(en.members) && /Remove them/.test(owner.en));
  // مالك الإسطبل يزيل أي عضو غير المالك نفسه، إلا من له خيل نشطة (manageMember «delete»).
  const index = readFileSync("functions/src/index.ts", "utf8");
  assert.match(index, /if \(action === "delete"\) \{/);
  assert.match(index, /member\.role === "viewer" \|\| !horses\.docs\.some\(\(h\) => h\.data\(\)\.status !== "archived"\)/);
  // مانع السجلات: البلاغ يصل إدارة المنصة من «إرسال بلاغ» في قائمة الاسم.
  const records = serverMessages.theStableHasHorsesOrBookingsContactTheStable;
  assert.ok(records.ar.includes("أرسل بلاغًا من قائمة اسمك") && ar.sendAReport === "إرسال بلاغ أو ملاحظة" /* إسطبلي (الجولة ٣٢، C-07): الاسم الموحد */);
  assert.match(records.en, /Send a report from your name menu/);
  // رمي الخادم يطابق نص الجدول حرفيًا (الترجمة تبحث بالنص العربي).
  const deletion = readFileSync("functions/src/account-deletion.ts", "utf8");
  assert.ok(deletion.includes(JSON.stringify(owner.ar)) && deletion.includes(JSON.stringify(records.ar)));
});
