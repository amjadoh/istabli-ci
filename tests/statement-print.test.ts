// إسطبلي (T-139، مراجعة سرج): الملف المطبوع من حالة حقيقية: اسم مصروف يطابق أي عنوان في الكشف لا يبدأ خيلًا جديدًا ولا يضاعف المستحق،
// وصفحة تبدأ بسندات خيل يُكتب فيها اسمه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { dueInMonthLabel } from "../src/account-labels";
import { displayAmount } from "../src/format";
import { t } from "../src/i18n";
import { FINANCE } from "../src/i18n/finance";
import { layoutPrint, PRINT, type PrintMark } from "../src/print-table";
import * as exported from "../src/statement-export";

// المصروف في فبراير، والكشف بعد أن حلّ موعده.
const SPENT = "2026-02-08", DAY = "2026-03-20", admin = { uid: "manager", displayName: "مدير", role: "admin" as const };
/** كما تصدّره export.ts. */
const blocksOf = (s: State) => exported.statementBlocks(exported.statementGroups(s, "owner", DAY), false);
const horses = (...names: string[]) => names.map((name, i) => ({ id: "h" + i, ownerId: "owner", name, status: "boarding", dueDate: "2026-02-01", entryDate: "2026-02-01", boardingFee: 0, paymentTiming: "start" }));
const spend = (s: State, name: string, cost: number, id: string) => applyCommand(s, admin, { action: "expense.save", id: "", requestId: "expense_" + id, data: { name, chargedTo: "owner", frequency: "once", horseIds: ["h0"], cost } }, SPENT + "T12:00:00Z");

test("مصروف باسم أي عنوان من عناوين الكشف: خيل واحد، والمبلغ مرة واحدة", () => {
  const titles = [...new Set([...Object.values(FINANCE).filter((x): x is string => typeof x === "string"), dueInMonthLabel("2026-03"), t("paymentsReceived"), t("description2"), t("receipt2").trim()])];
  assert.ok(titles.includes(FINANCE.horseBalance) && titles.length > 10);
  for (const title of titles) for (const count of [1, 2]) {
    let s = emptyState();
    s.horses.push(...(horses("برق", "وهج").slice(0, count) as any[]));
    s = spend(s, title, 100, "e1");
    const due = horseAccount(s, s.horses[0], DAY).outstanding, blocks = blocksOf(s);
    assert.equal(due, 100, title);
    assert.deepEqual(blocks.map((b) => b.title), count === 1 ? ["برق"] : [undefined, "برق", "وهج"], title);
    if (count === 2) assert.equal(blocks[0].figures![0].value, displayAmount(due) + t("sar2"), title);
    const own = blocks[count - 1];
    assert.equal(own.figures![0].value, displayAmount(due) + t("sar2"), title);
    assert.equal(own.rows!.filter((r) => r[0] === title).length, 1, title);
  }
});
test("سندات خيل بدأت صفحة جديدة: اسمه في كل صفحة فيها شيء له", () => {
  const measure = (text: string, font: string) => text.length * Number(/(\d+)px/.exec(font)![1]) * 0.55;
  const words = (page: PrintMark[]) => page.flatMap((m) => (m.kind === "text" ? [m.text] : []));
  let checked = 0;
  for (let count = 12; count <= 24; count++) {
    let s = emptyState();
    s.horses.push(...(horses("برق", "وهج") as any[]));
    for (let i = 0; i < count; i++) s = spend(s, "بند " + i, 10, "e" + i);
    s.income.push({ id: "r1", horseId: "h0", ownerId: "owner", collectedAt: DAY, amount: 5, status: "collected", accountVersion: 1 } as any);
    for (const page of layoutPrint(blocksOf(s), measure)) {
      assert.ok(page.every((m) => m.y <= PRINT.bottom));
      const at = words(page).findIndex((x) => x.includes("r1"));
      if (at < 0) continue;
      checked++;
      assert.ok(words(page).slice(0, at).some((x) => x.includes("برق")), `${count} بندًا: سند برق بلا اسمه`);
    }
  }
  assert.equal(checked, 13);
});
