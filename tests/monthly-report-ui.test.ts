import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState } from "../functions/src/domain";
import { MonthlyReports } from "../src/monthly-dashboard";

test("إسطبلي: تعرض النسخة المحفوظة مجموعها الأصلي وتمنع تكرار الحفظ في الشهر المفتوح", () => {
  const month = "2026-11", state = emptyState();
  const render = () => renderToStaticMarkup(createElement(MonthlyReports, {
    state, month, admin: true, onHorse() {}, onSave() {},
  }));
  state.financialReports.push({ id: "2026-10", summary: { plannedPayments: 250 } });
  assert.match(render(), /حفظ تقرير الشهر/);
  state.financialReports.push({ id: month, summary: { plannedPayments: 125.75 } });
  const saved = render();
  assert.match(saved, /125\.75/);
  assert.doesNotMatch(saved, /حفظ تقرير الشهر|وقت الإغلاق/);
});
