// إسطبلي (D-061، T-099، قرار أمجد ٢١ ديسمبر): «نخليها الاثنين»: «يكفي 12 يوم (لين 2 يناير)».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arabicDays, coverageText } from "../src/stock-overview";

const plain = (text: string) => text.replace(/[⁦-⁩]/g, "");

test("D-061: يكفي 12 يوم (لين 2 يناير): من 22 ديسمبر لين 2 يناير شاملة", () => {
  assert.equal(plain(coverageText("2026-12-22", "2027-01-02")), "يكفي 12 يوم (لين 2 يناير)");
  assert.equal(plain(coverageText("2026-12-05", "2026-12-16")), "يكفي 12 يوم (لين 16 ديسمبر)");
  assert.equal(plain(coverageText("2026-12-05", "2026-12-05")), "يكفي يوم واحد (لين 5 ديسمبر)");
  assert.equal(plain(coverageText("2026-12-05", "2026-12-14", true)), "يكفي 10 أيام (لين 14 ديسمبر) على الأقل");
  assert.deepEqual([1, 2, 3, 10, 11, 12, 103].map((n) => plain(arabicDays(n))), ["يوم واحد", "يومين", "3 أيام", "10 أيام", "11 يوم", "12 يوم", "103 أيام"]);
});

test("D-061: القائمة وشاشة الصنف تستعملان نفس النص (بدل «متوفر حتى» و«حتى» بالتاريخ بس)", () => {
  assert.match(readFileSync("src/stock-overview.tsx", "utf8"), /return coverageText\(runway!\.today,/);
  assert.match(readFileSync("src/inventory-dashboard.tsx", "utf8"), /\{name\} \{coverageText\(today,covered,/);
});
