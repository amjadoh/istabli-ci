// إسطبلي (D-015، T-094، قرار أمجد ٢١ ديسمبر): «صلّحه: الموظف يشوفها». تكلفة التغذية والمستلزمات لمالك الإسطبل ونائبه والموظفين،
// ومالك الخيل ووكيله لا.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { horseCardFigures } from "../src/account-labels";
import { FINANCE } from "../src/i18n/finance";
import { ar } from "../src/i18n/ar";
import { visibleState, emptyState, type Actor } from "../functions/src/domain";

test("D-015: بطاقة الخيل عند الموظف فيها «التغذية والمستلزمات» 640، بدون «تكلفة الخيل» كاملة", () => {
  const f = { privateHorse: false, expected: 1500, total: 900, food: 640, cash: 1000, outstanding: 500 };
  const staff = horseCardFigures(f, "2026-12", false).rows;
  assert.deepEqual(staff.find(([label]) => label === ar.feedAndSupplies2), [ar.feedAndSupplies2, 640]);
  assert.ok(!staff.some(([label]) => label === FINANCE.care));
  // البطاقة بأرقامها للإدارة والموظف بس (isStaff)، ومالك الخيل ما توصله.
  assert.match(readFileSync("src/App.tsx", "utf8"), /isStaff && \(\(\) => \{[\s\S]{0,400}horseCardFigures\(f, month, seesNet, seesBalances\)/);
});

test("D-015: أصناف العلف بأسعارها توصل الموظف، وما توصل مالك الخيل", () => {
  const s = emptyState();
  s.mealTypes = [{ id: "m", name: "شعير", unit: "كيس", currentStock: 10, pricePerUnit: 45 }];
  const employee: Actor = { uid: "e", role: "employee", displayName: "سالم" };
  const owner: Actor = { uid: "o", role: "owner", displayName: "فهد", ownerRecordId: "o" };
  assert.equal(visibleState(s, employee).mealTypes[0].pricePerUnit, 45);
  assert.ok(!(visibleState(s, owner).mealTypes || []).some((m) => m.pricePerUnit));
  assert.match(readFileSync("firestore.rules", "utf8"), /match \/mealTypes\/\{[^}]+\} \{[^}]*allow read: if isEmployee\(sid\)/);
});
