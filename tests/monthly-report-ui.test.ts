import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState } from "../functions/src/domain";
import { MonthlyReports } from "../src/monthly-dashboard";

test("إسطبلي: تعرض النسخة المحفوظة مجموعها الأصلي وتمنع تكرار الحفظ في الشهر المفتوح", () => {
  const month = "2026-11", state = emptyState();
  const render = () => renderToStaticMarkup(createElement(MonthlyReports, {
    // إسطبلي: صافي كل خيل أصبح تقريرًا مستقلًا، وحفظ تقرير الشهر بقي هنا.
    state, month, admin: true, onSave() {},
  }));
  state.financialReports.push({ id: "2026-10", summary: { plannedPayments: 250 } });
  assert.match(render(), /حفظ تقرير الشهر/);
  state.financialReports.push({ id: month, summary: { plannedPayments: 125.75 } });
  const saved = render();
  assert.match(saved, /125\.75/);
  assert.doesNotMatch(saved, /حفظ تقرير الشهر|وقت الإغلاق/);

  // إسطبلي: عند حفظ صافي الشهر يبقى مجموع الالتزامات الأصلي ظاهرًا معه بالهللة.
  state.financialReports[1].summary.movement = { net: 83.50 };
  const withMovement = render();
  assert.match(withMovement, /صافي الشهر عند الحفظ[^<]*83\.50/);
  assert.match(withMovement, /مجموع الالتزامات المقدرة عند الحفظ <b>[^<]*125\.75/);
  assert.doesNotMatch(withMovement, /حفظ تقرير الشهر/);
});
