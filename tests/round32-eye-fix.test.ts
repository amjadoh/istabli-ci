// إسطبلي (الجولة ٣٢، فحص العين): بطاقة «خيلي» للمالك ووكيله بخانتين («تم السداد هذا الشهر» و«رسوم الإيواء المتوقعة هذا الشهر»).
// كانتا تُرصّان في ثلثَي الشبكة الثلاثية ويتجاوز المبلغ حافة خانته عند ٣٩٠ (V-05 جعل المبلغ و«ر.س» سطرًا واحدًا).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("src/home-finance.css", "utf8");
const style = readFileSync("src/style.css", "utf8");
const owner = readFileSync("src/owner-collection.tsx", "utf8");

test("V-05: خانتا «خيلي» تتقاسمان عرض البطاقة ولا تضيق خانة عن مبلغها، وتنزل الثانية تحت الأولى حين لا تتسعان", () => {
  assert.match(owner, /<div className="hf-tiles"><div><small>\{t\("paidThisMonth"\)\}<\/small><b>\{rial\(paid\)\}<\/b><\/div><div><small>\{t\("expectedBoardingFeesThisMonth"\)\}/);
  assert.match(css, /\.hf-tiles:not\(:has\(> :nth-child\(3\)\)\)\{display:flex;flex-wrap:wrap\}/);
  assert.match(css, /\.hf-tiles:not\(:has\(> :nth-child\(3\)\)\)>div\{flex:1 1 0;min-width:min-content\}/);
  // الشبكة الثلاثية لبطاقة مالك الإسطبل كما هي، والمبلغ مع «ر.س» سطر واحد (V-05) لم يُلغَ.
  assert.match(css, /\.hf-tiles\{display:grid;grid-template-columns:repeat\(3,1fr\)/);
  assert.match(style, /\.hf-tiles b, [^{]*\{ white-space: nowrap; \}/);
});
