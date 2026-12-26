// إسطبلي (T-139، B-22): الملف المطبوع جدول بأعمدة: الطويل ينزل سطرًا ولا ينضغط، وكل صف في صفحة واحدة، والمبالغ كما في الكشف.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutPrint, wrapText, PRINT, type PrintMark } from "../src/print-table";
import { statementBlocks } from "../src/statement-export";
import { FINANCE } from "../src/i18n/finance";
import { displayAmount } from "../src/format";
import { t } from "../src/i18n";

const measure = (text: string, font: string) => text.length * Number(/(\d+)px/.exec(font)![1]) * 0.55;
const words = (page: PrintMark[]) => page.flatMap((m) => (m.kind === "text" ? [m.text] : []));

test("النص الأطول من عموده ينزل لسطر ثانٍ، وكلمة أطول من العمود تنقسم ولا يضيع منها حرف", () => {
  const font = "400 24px x", long = "رسوم الإيواء لشهر ديسمبر 2026 كاملة", id = "63729913-6fea-4b1c-9d2e-0a1b2c3d4e5f", lines = wrapText(long, 200, font, measure);
  assert.ok(lines.length > 1 && lines.every((line) => measure(line, font) <= 200));
  assert.equal(lines.join(" "), long);
  assert.equal(wrapText(id, 200, font, measure).join(""), id);
});
test("كل صف كامل في صفحة واحدة مع مبلغه، والعنوان والأعمدة تتكرر أعلى كل صفحة، ولا شيء تحت حد التذييل", () => {
  const columns = [{ title: "البيان", share: 0.7 }, { title: "المبلغ", share: 0.3, end: true }];
  const pages = layoutPrint([{ title: "برق", columns, rows: Array.from({ length: 60 }, (_, i) => [`بند ${i}`, `${i}.00`]) }], measure);
  assert.ok(pages.length > 1);
  for (const page of pages) {
    assert.equal(words(page).filter((x) => x === "برق").length, 1); assert.equal(words(page).filter((x) => x === "البيان").length, 1);
    assert.ok(page.every((m) => m.y <= PRINT.bottom));
  }
  for (let i = 0; i < 60; i++) { const on = pages.filter((page) => words(page).includes(`بند ${i}`)); assert.equal(on.length, 1, String(i)); assert.ok(words(on[0]).includes(`${i}.00`), String(i)); }
});
test("الكشف: كل خيل بأرقامه ثم بنوده ثم دفعاته، ومجموع كل الخيل بالهللات (0.10 + 0.20 = 0.30)، واسمان متطابقان لا يندمجان", () => {
  const rows = [[["برق", FINANCE.horseBalance, "2026-12-24", 0.1], ["برق", FINANCE.late, "2026-12-24", 0.1], ["برق", FINANCE.next, "2027-01-31", 1500],
    ["برق", "رسوم الإيواء", "2026-12-01", 1500, 1499.9, 0.1], ["برق", "سند 1", "2026-12-02", 1499.9, "", "", "مسجلة"]], [["برق", FINANCE.horseBalance, "2026-12-24", 0.2]]];
  const blocks = statementBlocks(rows, false), sar = (n: number) => displayAmount(n) + t("sar2");
  assert.deepEqual(blocks.map((b) => b.title), [undefined, "برق", `برق · ${t("paymentsReceived")}`, "برق"]);
  assert.deepEqual(blocks[0].figures, [{ label: FINANCE.due, value: sar(0.3) }]);
  assert.deepEqual(blocks[1].figures, [{ label: FINANCE.horseBalance, value: sar(0.1) }, { label: FINANCE.late, value: sar(0.1), tone: "bad" }, { label: `${FINANCE.next} · 2027-01-31`, value: sar(1500) }]);
  assert.deepEqual(blocks[1].rows, [["رسوم الإيواء", "2026-12-01", displayAmount(1500), displayAmount(1499.9), displayAmount(0.1)]]);
  assert.deepEqual(blocks[2].rows, [["سند 1", "2026-12-02", displayAmount(1499.9), "مسجلة"]]);
  assert.equal(statementBlocks([], false).length, 0);
  assert.doesNotMatch(JSON.stringify(blocks), /undefined/);
});
test("تكلفة التغذية ملف الإسطبل وحده: مجموعها سطر أخير، وليس فيها «المتبقي»", () => {
  const [block] = statementBlocks([[["برق", "تغذية", "2026-12-24", 10.1], ["نجمة", "تغذية", "2026-12-24", 0.2]]], true);
  assert.equal(block.total!.value, displayAmount(10.3) + t("sar2"));
  assert.doesNotMatch(JSON.stringify(block), new RegExp(FINANCE.remaining));
});
