// إسطبلي (D-018، T-095، قرار أمجد ٢١ ديسمبر): «انا افضل تكتب حتى تاريخ…ويكون نفس اليوم اللي هو يطالع فيه التقرير ويطبعه».
import { test } from "node:test";
import assert from "node:assert/strict";
import { reportTitle } from "../src/report-data";

test("D-018: تقرير الشهر الحالي يكتب «حتى تاريخ» يوم العرض بالعربي والإنجليزي", () => {
  assert.equal(reportTitle("2026-12", "2026-12-21", false, undefined, "ar"), "تقرير ديسمبر 2026 · حتى تاريخ 21 ديسمبر");
  assert.match(reportTitle("2026-12", "2026-12-21", false, undefined, "en"), / · as of December 21$/);
  assert.ok(!reportTitle("2026-12", "2026-12-21", false, undefined, "ar").includes("عُرض"));
});
