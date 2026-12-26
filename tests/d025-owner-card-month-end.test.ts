// إسطبلي (D-025، T-097، قرار أمجد ٢١ ديسمبر): بطاقة مالك الخيل لين نهاية الشهر: «المتبقي حتى نهاية الشهر 1,500»، وتحته «متأخر 600»
// و«مستحق ديسمبر 900». والكشف ولوحة الإدارة يبقون «حتى اليوم» (D-109). ومبلغ موعده الشهر الجاي ما يدخل (D2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState } from "../functions/src/domain";
import { OwnerDueCard } from "../src/owner-collection";
import { collectionStatements, ownerMonthTotals, ownerTotals } from "../src/owner-statement";

const plain = (html: string) => html.replace(/<span class="sj-dec">(.*?)<\/span>/g, "$1").replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const day = "2026-12-21";
function state() {
  const s = emptyState();
  // رسوم 600 موعدها آخر الشهر: نوفمبر متأخر 600، وديسمبر موعده 31 ديسمبر، ويناير موعده 31 يناير (الشهر الجاي).
  // وفاتورة طبيب 300 على المالك يوم 5 ديسمبر، موعدها مع رسوم ديسمبر.
  s.horses = [{ id: "a", name: "نجمة", ownerId: "o", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01",
    paymentTiming: "end", boardingFee: 600, billingPolicy: "full_month",
    accountExtras: [{ id: "vet", name: "طبيب", amount: 300, incurredAt: "2026-12-05" }] }];
  return s;
}

test("D-025: المتبقي حتى نهاية الشهر 1,500 = متأخر 600 + مستحق ديسمبر 900، ويناير برا", () => {
  const rows = collectionStatements(state(), day);
  assert.deepEqual({ ...ownerMonthTotals(rows, day), upcoming: undefined }, { total: 1500, late: 600, due: 900, upcoming: undefined });
  assert.ok(ownerMonthTotals(rows, day).upcoming.every((x) => x.date > "2026-12-31"));
  // الكشف ولوحة الإدارة «حتى اليوم» مثل ما هم.
  assert.equal(ownerTotals(rows).due, 600);
});

test("D-025: البطاقة بالعنوان والسطرين", () => {
  const rows = collectionStatements(state(), day);
  const html = plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows, onStatement: () => {}, day })));
  assert.match(html, /المتبقي حتى نهاية الشهر 1,500\.00 ر\.س/);
  assert.match(html, /متأخر 600\.00 ر\.س مستحق ديسمبر 900\.00 ر\.س/);
  assert.match(html, /طبيب 300\.00 ر\.س/, "فاتورة الطبيب داخل المتبقي، مو تحت «القادم»");
});

test("D-025: «القادم» في البطاقة أول موعد بعد نهاية الشهر، ولو بقي على الشهر الحالي بند لم يحل موعده", () => {
  // كان «القادم» يُقرأ من قادم الكشف (أفقه آخر الشهر)، فيختفي لأن رسوم ديسمبر (31 ديسمبر) لم يحل موعدها بعد.
  const rows = collectionStatements(state(), day);
  assert.deepEqual(rows[0].monthCard.upcoming, [{ date: "2027-01-31", amount: 600 }]);
  const html = plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows, onStatement: () => {}, day })));
  assert.match(html, /القادم 600\.00 ر\.س في 31\/01\/2027/);
});
