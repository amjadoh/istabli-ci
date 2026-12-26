// إسطبلي (فحص TestSprite D5، حكم المدير ٥ ديسمبر): مالك خيل دُعي بسجل مالك بريده مختلف، ثم صار وكيل المالك،
// ثم رجع مالك خيل. الرجوع كان يُرفض «بريد الحساب لا يطابق بريد المالك» مع أن الدعوة سمحت بالاختلاف نفسه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertOwnerLink, memberOwnerLink } from "../functions/src/owners";

// بعد قبول الدعوة (functions/src/layers.ts): السجل مربوط بالحساب، وبريده يبقى كما كتبه المدير.
const record = { id: "rec_1", email: "record@example.com", linkedUserId: "uid_b" };
const accountEmail = "b.other@example.com";

test("D5: مالك خيل ← وكيل المالك ← مالك خيل بالسجل نفسه المربوط بالحساب نفسه", () => {
  // ١) مالك خيل ← وكيل المالك: يبقى الربط (لا فك)، ومسار الوكيل لا يفحص الربط.
  const toAgent = memberOwnerLink({ role: "owner", ownerRecordId: "rec_1" }, "viewer", "rec_1");
  assert.deepEqual(toAgent, { ownerId: "rec_1", clear: false });
  // ٢) وكيل المالك ← مالك خيل: السجل نفسه، فيُفحص الربط (functions/src/index.ts) ويُقبل رغم اختلاف البريد.
  const back = memberOwnerLink({ role: "viewer", ownerRecordId: "rec_1" }, "owner", "rec_1");
  assert.deepEqual(back, { ownerId: "rec_1", clear: false });
  assert.doesNotThrow(() => assertOwnerLink(record, "uid_b", accountEmail, "rec_1"));
  // الخادم يستدعيها في تعديل العضوية بالحساب نفسه وبريده.
  assert.match(readFileSync("functions/src/index.ts", "utf8"), /assertOwnerLink\(\s*ownerSnap\?\.exists[\s\S]{0,120}?\bid,\s*member\.email,\s*member\.ownerRecordId,/);
});

test("D5: الربط بحساب آخر أو سجل جديد يبقى بشروطه كما كانت", () => {
  // سجل مربوط بحساب آخر: مرفوض.
  assert.throws(() => assertOwnerLink(record, "uid_c", "record@example.com"), /المالك مرتبط بحساب آخر/);
  // سجل غير مربوط: البريد يجب أن يطابق.
  const free = { id: "rec_2", email: "record@example.com" };
  assert.throws(() => assertOwnerLink(free, "uid_c", accountEmail), /بريد الحساب لا يطابق بريد المالك/);
  assert.doesNotThrow(() => assertOwnerLink(free, "uid_c", "Record@Example.com"));
  // الحساب مربوط بسجل آخر: لا تُنقل الملكية.
  assert.throws(() => assertOwnerLink(record, "uid_b", accountEmail, "rec_9"), /الحساب مرتبط بمالك آخر/);
});
