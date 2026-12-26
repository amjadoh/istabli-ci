// إسطبلي (M3، أمر أمجد ٥ ديسمبر): دعوة النائب لا تُنشأ بلا بريد، ولا يقبلها إلا صاحب البريد المكتوب.
// الخادم يُختبر على المحاكي في scripts/layers-server-check.cjs؛ هنا منطق النموذج ورسائل الخادم بالعربي والإنجليزي.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inviteEmailProblem } from "../src/stable-fields";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";

const read = (file: string) => readFileSync(file, "utf8");

test("M3: «إنشاء رابط الدعوة» معطّل لدعوة النائب بلا بريد صحيح، وبقية الدعوات كما هي", () => {
  for (const email of ["", "   ", "deputy", "deputy@", "a b@x.y"]) assert.equal(inviteEmailProblem("admin", email), ar.deputyInviteNeedsEmail, email);
  assert.equal(inviteEmailProblem("admin", " deputy@example.test "), "");
  for (const role of ["owner", "employee", "viewer"]) assert.equal(inviteEmailProblem(role, ""), "");
});

test("M3: النموذج يربط السبب بالزر ويضع «*» على البريد حين يكون النوع نائبًا", () => {
  const ui = read("src/stable-admin-ui.tsx");
  assert.match(ui, /const emailProblem = inviteEmailProblem\(role, recipientEmail\);/);
  assert.match(ui, /disabled=\{busy \|\| \(role === "viewer" && !ownerRecordId\) \|\| !!emailProblem\}/);
  assert.match(ui, /role === "admin" \? <>\{t\("inviteeEmailRequired"\)\} <b aria-hidden="true">\*<\/b><\/>/);
  assert.match(ui, /\{emailProblem && !busy && <p className="small muted" id="invite-email-reason" role="status">\{emailProblem\}<\/p>\}/);
  assert.ok(en.inviteeEmailRequired && en.deputyInviteNeedsEmail);
});

test("M3: رسالتا الخادم الجديدتان لهما نص إنجليزي، والخادم يرفض الإنشاء والقبول بهما", () => {
  const server = read("functions/src/layers.ts");
  assert.match(server, /ensure\(role !== "admin" \|\| email, DEPUTY_EMAIL_REQUIRED\);/);
  assert.match(server, /ensure\(role !== "admin" \|\| recipientHash, "دعوة النائب هذه بلا بريد/);
  for (const [arabic, english] of [
    ["اكتب بريد النائب؛ دعوة النائب لا تُنشأ بلا بريد", /deputy invitation can't be created without one/],
    ["دعوة النائب هذه بلا بريد ولم تعد صالحة. اطلب من مالك الإسطبل دعوة جديدة ببريدك", /no longer valid/],
  ] as const) {
    assert.match(server, new RegExp(arabic.slice(0, 20)));
    assert.match(renderServerMessage(describeServerMessage(arabic), "en") ?? "", english);
    assert.equal(renderServerMessage(describeServerMessage(arabic), "ar"), arabic);
  }
});
