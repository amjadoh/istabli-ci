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
  const card = (r: Row, actor: Actor) => renderToStaticMarkup(createElement(ServiceRequestCard, { request: r, actor, act, ask: () => {}, horse }));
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
test("T-123: معاينة الرجوع تشمل أيام الفترة السابقة، ومعاينة الإيقاف تذكر رسوم الشهر بعده، والكشف يذكر فترتي الخدمة", async () => {
  const { serviceStopPreview } = await import("../src/service-start-ui");
  const stopped: Row = { ...horse, entryDate: "2026-12-01", services: [{ serviceId: "walk", billing: "monthly", name: "تمشية",
    history: [{ month: "2026-12", price: null, served: [{ price: 620, until: "2026-12-10" }] }] }] };
  assert.equal(serviceStartPreview(stopped, 620, "2026-12-22", "2026-12-22", "walk"), 380);
  const running: Row = { id: "", serviceId: "walk", billing: "monthly", history: [{ month: "2026-12", price: 620, startDate: "2026-12-01", startSetOn: "2026-12-01" }] };
  assert.equal(serviceStopPreview({ ...stopped, services: [running] }, running, "2026-12-22"), 420);
  const { HorseAccount } = await import("../src/account-ui");
  const { emptyState } = await import("../functions/src/domain");
  const month = today.slice(0, 7), state = emptyState();
  state.horses = [{ id: "h", name: "ريح", ownerId: "o", status: "boarding", entryDate: month + "-01", dueDate: month + "-01", boardingFee: 0, billingPolicy: "per_day", feeding: [],
    services: [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month, price: null, served: [{ price: 620, until: month + "-10" }, { price: 620, from: month + "-12", until: month + "-20", setOn: month + "-12" }] }] }] }];
  const html = renderToStaticMarkup(createElement(HorseAccount, { state, horse: state.horses[0], canPay: false, onPay: async () => {} })).replace(/[⁦-⁩]/g, "");
  const d = (day: string) => `${day}/${month.slice(5)}/${month.slice(0, 4)}`;
  assert.ok(html.includes(`فترة تقديم الخدمة: من ${d("01")} إلى ${d("09")}، ومن ${d("12")} إلى ${d("19")}`), html.slice(0, 3000));
});
