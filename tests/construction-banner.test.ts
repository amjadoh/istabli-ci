import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { underConstruction } from "../src/construction";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

test("شريط «الموقع تحت الإنشاء» يظهر في المتصفح فقط حين يكون الإعداد مفعّلًا", () => {
  assert.equal(underConstruction(true, false), true);
  assert.equal(underConstruction(true, true), false, "لا يظهر داخل تطبيق أندرويد");
  assert.equal(underConstruction(false, false), false);
  assert.equal(underConstruction(undefined, false), false);
  assert.equal(underConstruction("true", false), false, "القيمة النصية لا تفعّله");
});

test("نص الشريط موجود باللغتين، والإعداد قيمة منطقية", () => {
  assert.equal(ar.siteUnderConstruction, "الموقع تحت الإنشاء · نسخة تجريبية");
  assert.match(en.siteUnderConstruction, /under construction/i);
  const settings = JSON.parse(readFileSync("store-settings.json", "utf8"));
  assert.equal(typeof settings.underConstruction, "boolean");
});
