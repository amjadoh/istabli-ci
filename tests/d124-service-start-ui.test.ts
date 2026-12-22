// إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): «تاريخ بدء الخدمة» على الشاشة: عند الموافقة (الافتراضي اليوم، ومعاينة رسوم الشهر)، ومع العرض عند المالك.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Actor, Row } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { ServiceRequestCard } = await import("../src/service-requests");
const { ServiceStartLine, serviceStartPreview } = await import("../src/service-start-ui");
const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" }, owner: Actor = { uid: "o", role: "owner", displayName: "فهد" };
const today = businessDay(new Date().toISOString());
const act = async () => true;
const request = (extra: Partial<Row> = {}): Row => ({ id: "r", requestType: "service_add", status: "pending", horseId: "h", horseName: "ريح", serviceName: "تمشية",
  billing: "monthly", requestedPrice: 620, ...extra });
const horse: Row = { id: "h", status: "boarding", entryDate: "2026-12-11", billingPolicy: "per_day" };

test("D-124: المعاينة بأرقام مثال أمجد: من 22/12 = 200 ومن 25/12 = 140", () => {
  assert.equal(serviceStartPreview(horse, 620, "2026-12-22", "2026-12-22"), 200);
  assert.equal(serviceStartPreview(horse, 620, "2026-12-25", "2026-12-22"), 140);
});
test("D-124: بطاقة الطلب: حقل التاريخ لمن يوافق على خدمة شهرية، واليوم افتراضيًا، ولا يظهر لخدمة بالمرة ولا للمالك", () => {
  const card = (r: Row, actor: Actor) => renderToStaticMarkup(createElement(ServiceRequestCard, { request: r, actor, act, horse }));
  assert.match(card(request(), admin), new RegExp(`تاريخ بدء الخدمة[\\s\\S]*value="${today}"[\\s\\S]*موافقة وتفعيل`));
  assert.doesNotMatch(card(request({ billing: "per_use" }), admin), /تاريخ بدء الخدمة/);
  assert.doesNotMatch(card(request(), owner), /تاريخ بدء الخدمة/);
  assert.match(card(request({ status: "awaiting_owner_approval", offeredPrice: 600, offeredStartDate: "2026-12-25" }), owner), /تاريخ بدء الخدمة: .?25\/12\/2026/);
});
test("D-124: سطر البدء تحت الخدمة في شهر بدئها أو قبله، ولا يظهر بعده ولا لسجل قديم", () => {
  const line = (month: string, startDate?: string) => renderToStaticMarkup(createElement(ServiceStartLine, { month,
    entry: { id: "", billing: "monthly", history: [{ month: "2026-12", price: 620, ...(startDate ? { startDate } : {}) }] } }));
  assert.match(line("2026-12", "2026-12-25"), /25\/12\/2026/);
  assert.match(line("2026-11", "2026-12-25"), /25\/12\/2026/);
  assert.equal(line("2027-01", "2026-12-25"), "");
  assert.equal(line("2026-12"), "");
});
