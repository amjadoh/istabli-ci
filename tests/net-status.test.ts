// إسطبلي (الجولة ٢٥، قرار أمجد د٢): حالة الصافي «فائض» و«عجز» و«توازن» في الرئيسية وتقرير صافي الخيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { netState, netWords } from "../src/net-status";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const amount = (value: number) => value.toFixed(2);

test("الحالات الثلاث بالهللة، و«توازن» بلا مبلغ، باللغتين", () => {
  assert.deepEqual([1200, -300, 0, 0.004, -0.004, 0.005, -0.006].map(netState),
    ["surplus", "shortfall", "balanced", "balanced", "balanced", "surplus", "shortfall"]);
  assert.equal(netWords(1200, v => amount(v) + " ر.س", "ar"), "فائض 1200.00 ر.س");
  assert.equal(netWords(-300, v => amount(v) + " ر.س", "ar"), "عجز 300.00 ر.س");
  assert.equal(netWords(0, v => amount(v) + " ر.س", "ar"), "توازن");
  assert.equal(netWords(0.001, v => amount(v), "en"), "Balanced");
  assert.equal(netWords(-5, v => amount(v), "en"), "Shortfall 5.00");
  assert.equal(netWords(5, v => amount(v), "en"), "Surplus 5.00");
});

test("الموضعان يستعملان الدالة نفسها، و«تعادل» ممنوعة", () => {
  const home = readFileSync("src/home-finance.tsx", "utf8");
  const report = readFileSync("src/horse-net-report.tsx", "utf8");
  assert.match(home, /\{t\("net"\)\} \{netWords\(net, /);
  assert.match(report, /const result=\(n:number\)=>netWords\(n,/);
  // لا يُختار «فائض» أو «عجز» للصافي بشرط مباشر يتجاوز الصفر.
  assert.doesNotMatch(home, /net < 0 \? t\("shortfall"\) : t\("surplus"\)/);
  assert.deepEqual([ar.breakEven, en.breakEven], ["توازن", "Balanced"]);
  for (const [key, value] of Object.entries(ar)) assert.doesNotMatch(value, /تعادل/, key);
  for (const [key, value] of Object.entries(en)) assert.doesNotMatch(value, /break-even/i, key);
});
