// إسطبلي (الجولة ٣٣، المسار S: الخادم): ج-01 (فهرس العضوية يحمل primary منطقيًا صريحًا بعد ensureProfile) وB-03 (تغيير نوع العضوية بلا جوال).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { membershipIndex, membershipIndexStale, memberFieldsProblem } from "../functions/src/stables";

const index = readFileSync("functions/src/index.ts", "utf8");
const layers = readFileSync("functions/src/layers.ts", "utf8");

test("ج-01: ensureProfile يعيد كتابة فهرس بلا primary: true لمنشئ الإسطبل وfalse للنائب وغيره، ثم لا يعيده", () => {
  // فهرس قبل الجولة ٣٢: بلا primary.
  const legacy = { stableName: "إسطبل الواحة", role: "admin", disabled: false };
  const creator = membershipIndex("إسطبل الواحة", { role: "admin", disabled: false, primary: true });
  const deputy = membershipIndex("إسطبل الواحة", { role: "admin", disabled: false });
  const owner = membershipIndex("إسطبل الواحة", { role: "owner" });
  assert.deepEqual([creator.primary, deputy.primary, owner.primary], [true, false, false]);
  assert.deepEqual([membershipIndexStale(legacy, creator), membershipIndexStale(legacy, deputy), membershipIndexStale({ ...legacy, role: "owner" }, owner)], [true, true, true]);
  // بعد الكتابة: الحقل منطقي دائمًا، ولا كتابة ثانية.
  assert.deepEqual([membershipIndexStale(creator, creator), membershipIndexStale(deputy, deputy), membershipIndexStale(undefined, deputy)], [false, false, true]);
  assert.equal(membershipIndexStale({ ...deputy, primary: true }, deputy), true, "نائب يحمل primary خطأً يُصحَّح");
  // ensureProfile يستعمل الفحص نفسه.
  const ensure = index.slice(index.indexOf("const wanted = membershipIndex(stable.data()?.name, member);"), index.indexOf("const wanted = membershipIndex(stable.data()?.name, member);") + 400);
  assert.match(ensure, /if \(membershipIndexStale\(index\.exists \? index\.data\(\) : undefined, wanted\)\)\s+tx\.set\(indexRef, wanted\);/);
});

test("ج-01: كل كتابة لفهرس العضوية (الإنشاء، الدعوة، manageMember، ensureProfile، تغيير الاسم، الترقية) تمر بـmembershipIndex فيُكتب primary صريحًا", () => {
  for (const [name, source] of [["index.ts", index], ["layers.ts", layers]] as const) {
    const writes = source.split("\n").filter((line) => /tx\.set\(\s*(db\.doc\(membershipPath|indexRef)/.test(line));
    assert.ok(writes.length > 0, name);
    for (const line of writes) assert.match(line, /membershipIndex\(|tx\.set\(indexRef, wanted\)/, `${name}: ${line.trim()}`);
  }
  assert.equal(typeof membershipIndex("س", {}).primary, "boolean");
});

test("B-03: تغيير نوع العضوية (update) لا يُلزم بالجوال، والاسم إلزامي؛ والإضافة بالبريد (create) تُلزم بالاسم والجوال كما كانت", () => {
  assert.equal(memberFieldsProblem("update", { displayName: "ريم", phoneNumber: "" }), "");
  assert.equal(memberFieldsProblem("update", { displayName: "ريم" }), "");
  assert.equal(memberFieldsProblem("update", { displayName: "  ", phoneNumber: "0500000000" }), "أكمل الاسم");
  assert.equal(memberFieldsProblem("create", { displayName: "ريم", phoneNumber: "" }), "أكمل الاسم والجوال");
  assert.equal(memberFieldsProblem("create", { displayName: "", phoneNumber: "0500000000" }), "أكمل الاسم والجوال");
  assert.equal(memberFieldsProblem("create", { displayName: "ريم", phoneNumber: "0500000000" }), "");
  // manageMember يستعمل الدالة في الفرعين، والجوال غير المرسل في التعديل يبقى المحفوظ.
  assert.ok(index.includes(`ensure(!memberFieldsProblem("create", data), memberFieldsProblem("create", data));`));
  assert.ok(index.includes(`ensure(!memberFieldsProblem("update", data), memberFieldsProblem("update", data));`));
  assert.ok(index.includes("phoneNumber: recordPhone(data.phoneNumber === undefined ? member.phoneNumber : data.phoneNumber, member.phoneNumber),"));
  assert.ok(!index.includes("safeName(data.displayName) && safePhone(data.phoneNumber)"), "لا شرط جوال مكتوب نصًّا في manageMember");
});
