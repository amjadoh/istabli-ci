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
  // إسطبلي (العطل 80، D-133): قاعدة واحدة لكل البطاقات، بخانتين أو ثلاث: لا تضيق خانة عن مبلغها كاملًا.
  assert.match(css, /\.hf-tiles\{display:flex;flex-wrap:wrap;/);
  assert.match(css, /\.hf-tiles div\{[^}]*flex:1 1 30%;min-width:min-content\}/);
  assert.match(style, /\.hf-tiles b, [^{]*\{ white-space: nowrap; \}/);
});
