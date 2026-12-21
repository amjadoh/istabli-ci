// إسطبلي (D-062، T-046، قرار أمجد ٢١ ديسمبر): كلمة «المستحق» بالإنجليزي «Due date» («Due date without to»). ينراجع مع أحمد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FINANCE, FINANCE_EN } from "../functions/src/finance-terms";
import { en } from "../src/i18n/en";

test("D-062: «المستحق حتى اليوم» بالإنجليزي «Due date»، و«استحق» يبقى Due", () => {
  assert.equal(FINANCE.due, "المستحق حتى اليوم");
  assert.equal(FINANCE_EN.due, "Due date");
  assert.equal(en.due, "Due");
  assert.ok(!en.onHomeOpenDueToDateFor.includes("Due to date"));
});
