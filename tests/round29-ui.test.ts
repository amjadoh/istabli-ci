// إسطبلي (الجولة ٢٩): بطاقة مالك الخيل («مستحق اليوم»)، و«صافي كل خيل» بعملته، ومبلغ riyals بمنزلتين.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type Row } from "../functions/src/domain";
import { OwnerDueCard } from "../src/owner-collection";
import { collectionStatements, ownerTotals } from "../src/owner-statement";
import { HorseNetReport } from "../src/horse-net-report";

const plain = (html: string) => html.replace(/<span class="sj-dec">(.*?)<\/span>/g, "$1").replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");

function ownerState(day: string) {
  const s = emptyState();
  const horse = (id: string, entryDate: string, fee: number): Row => ({ id, name: id === "a" ? "نجمة" : "برق", ownerId: "o", ownerName: "مالك",
    status: "boarding", entryDate, dueDate: entryDate, paymentTiming: "start", boardingFee: fee, billingPolicy: "full_month" });
  // «نجمة» متأخر عليه أكتوبر ونوفمبر، و«برق» دخل اليوم فرسومه مستحقة اليوم.
  s.horses = [horse("a", "2026-10-01", 1000), horse("b", day, 600)];
  return s;
}

test("بطاقة مالك الخيل: سطر «مستحق اليوم» في المجموع وفي تفصيل كل خيل (قبل: كان يظهر «متأخر» و«القادم» فقط)", () => {
  const day = "2026-11-27", rows = collectionStatements(ownerState(day), day), totals = ownerTotals(rows);
  assert.equal(totals.dueToday, 600);
  assert.equal(totals.late, 2000);
  assert.equal(totals.due, 2600);
  const html = plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows, onStatement: () => {}, day })));
  // إسطبلي (D-025، قرار أمجد ٢١ ديسمبر، يحل محل «المستحق حتى اليوم» و«مستحق اليوم» في البطاقة): «المتبقي حتى نهاية الشهر»، ثم «متأخر»
  // و«مستحق {الشهر}». ورسوم ديسمبر (موعدها ١ ديسمبر) برا.
  assert.match(html, /المتبقي حتى نهاية الشهر 2,600\.00 ر\.س/);
  assert.match(html, /متأخر 2,000\.00 ر\.س مستحق نوفمبر 600\.00 ر\.س/);
  // تفصيل «برق»: مستحق نوفمبر 600.
  assert.match(html, /برق · 600\.00 ر\.س مستحق نوفمبر 600\.00 ر\.س/);
  // ولا سطر «مستحق نوفمبر» حين ما بقي شي موعده في الشهر.
  const quiet = collectionStatements(ownerState(day), "2026-11-28");
  assert.equal(ownerTotals(quiet).dueToday, 0);
  assert.doesNotMatch(plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows: quiet, onStatement: () => {}, day: "2026-11-28" }))), /مستحق نوفمبر/);
});

test("بطاقة مالك الخيل: العنوان والمبلغ كلٌّ في سطر واحد، والمبلغ ينزل كاملًا تحت العنوان إن ضاق العرض", () => {
  const css = readFileSync("src/home-finance.css", "utf8");
  assert.match(css, /\.owner-due summary \.spread\{flex-wrap:wrap;row-gap:0\}/);
  assert.match(css, /\.owner-due summary \.spread>b,\.owner-due summary \.spread>strong\{white-space:nowrap\}/);
  // ولوحة «مستحقات ملاك الخيل»: كل اسم ومبلغه في سطر واحد بجانب الحلقة أو تحتها.
  // إسطبلي (الجولة ٢٩، مراجعة ن-5): المبلغ لا ينكسر أبدًا، والعمود لا يتجاوز مكانه، فالاسم وحده ينزل سطرًا ثانيًا مع مبلغ من 7 أرقام.
  // أن يبقى الاسم سطرًا واحدًا ببيانات العرض يقيسه المتصفح (mobile-design-check) من 320 إلى 430، ومعه البطاقة داخل حاويتها بمبلغ كبير.
  assert.match(css, /\.hf-ring dd\{white-space:nowrap\}/);
  assert.match(css, /\.hf-ring\{grid-template-columns:124px minmax\(0,1fr\)\}\.hf-ring dl\{grid-template-columns:minmax\(0,1fr\) auto\}/);
  assert.match(css, /@media\(max-width:400px\)\{\.hf-ring\{grid-template-columns:104px minmax\(0,1fr\)\}/);
  assert.doesNotMatch(css, /\.hf-ring dt[^{]*\{white-space:nowrap/);
  assert.match(css, /@media\(max-width:374\.98px\)\{\.hf-ring\{grid-template-columns:1fr;/);
});

test("«صافي كل خيل»: سطر «ملك الإسطبل · … التكلفة» وتفصيل الخيل كلها بعملتها «ر.س»", () => {
  const s = emptyState();
  s.horses = [{ id: "p", name: "خيل الإسطبل", status: "private", entryDate: "2026-10-01", boardingFee: 0, feeding: [] }];
  s.expenses = [{ id: "vet", name: "بيطري", frequency: "once", cost: 911.79, incurredAt: "2026-11-03", allocations: { p: 911.79 }, horseIds: ["p"] }];
  const html = plain(renderToStaticMarkup(createElement(HorseNetReport, { state: s, month: "2026-11" })));
  assert.match(html, /ملك الإسطبل · 1 التكلفة 911\.79 ر\.س/);
  const source = readFileSync("src/horse-net-report.tsx", "utf8");
  // كل مبلغ معروض بعده عملته: في كل سطر عدد «sar2» يساوي عدد amount(...).
  for (const line of source.split("\n").filter(l => /\bamount\(/.test(l) && !/import/.test(l)))
    assert.equal((line.match(/t\("sar2"\)/g) || []).length, (line.match(/\bamount\(/g) || []).length, line.trim());
});
