// إسطبلي (الجولة الخامسة، البند 19): الأسماء التي يركّبها الخادم بالعربية ويحفظها تظهر بالإنجليزية في الواجهة الإنجليزية، بلا تغيير البيانات.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فاضي.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
fake("window", {}); fake("localStorage", { getItem: (key: string) => (key === "stables.language" ? "en" : null) }); fake("document", { documentElement: {} });
// اللغة تُقرأ مرة عند تحميل i18n؛ وبقية الملفات تُحمَّل بلا متصفح كبقية الاختبارات.
await import("../src/i18n");
for (const key of ["window", "localStorage", "document"]) delete (globalThis as any)[key];
const arabic = /[؀-ۿ]/;
const clean = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
const account = { id: "v1", visitorId: "v1", displayName: "Sara", payments: [], charges: [
  { id: "no_show_a", kind: "no_show", name: "رسوم عدم حضور: Stable tour", amount: 75.65, date: "2026-12-22" },
  { id: "late_cancel_b", kind: "late_cancel", name: "رسوم إلغاء متأخر: Stable tour", amount: 37.83, date: "2026-12-21" }] };

test("19: «بنود» حساب الزائر بالإنجليزية: رسوم عدم الحضور والإلغاء المتأخر، والمحفوظ كما هو", async () => {
  const { VisitorOwnAccount } = await import("../src/services-ui");
  const { emptyState } = await import("../functions/src/domain");
  const state = { ...emptyState(), visitorAccounts: [structuredClone(account)] } as any;
  const html = clean(renderToStaticMarkup(createElement(VisitorOwnAccount, { state, actor: { uid: "v1", role: "visitor", displayName: "Sara" } as any })));
  assert.match(html, /No-show fee ?: Stable tour/); assert.match(html, /Late cancellation fee ?: Stable tour/);
  // إسطبلي (العطل 66): اسم أوله إنجليزي وآخره عربي يُرسم من اليسار، فلا يظهر «جولة :Late cancellation fee».
  const { Bidi } = await import("../src/bidi");
  assert.match(renderToStaticMarkup(createElement(Bidi, { text: "Late cancellation fee: جولة في الإسطبل" })), /^<bdi dir="ltr">/);
  assert.match(renderToStaticMarkup(createElement(Bidi, { text: "جولة في الإسطبل" })), /^<bdi dir="auto">/);
  assert.doesNotMatch(html, arabic);
  assert.deepEqual(state.visitorAccounts[0], account);
});
test("19: كشف الخيل والتصدير ومكوّنات المتبقي والعدد المحفوظ بالإنجليزية", async () => {
  const { savedName } = await import("../src/item-names");
  const { chargeLabel } = await import("../src/service-copy");
  const { statementRows } = await import("../src/statement-export");
  const { splitStatement } = await import("../src/owner-statement");
  const { horseAccount } = await import("../functions/src/accounts");
  const { emptyState } = await import("../functions/src/domain");
  const plain = (s: string) => s.replace(/[⁦-⁩‎‏]/g, "");
  assert.deepEqual(["Walk (3 جلسات)", "Walk (جلستان)", "Walk (11 مرة)", "Walk (مرتان)", "Stay (12 يومًا)", "Stay (100 يوم)"].map((x) => plain(savedName(x))),
    ["Walk (3 sessions)", "Walk (2 sessions)", "Walk (11 times)", "Walk (2 times)", "Stay (12 days)", "Stay (100 days)"]);
  assert.equal(savedName("إيواء 2026-12"), "Boarding 2026-12");
  assert.equal(savedName("شراء Barley", { stockTransactionId: "t" } as any), "Purchase of Barley");
  assert.equal(savedName("تسوية شراء Barley", { stockTransactionId: "t" } as any), "Purchase adjustment for Barley");
  assert.equal(savedName("شراء سرج", { id: "e" } as any), "شراء سرج", "اسم كتبه المستخدم يبقى كما هو");
  assert.equal(savedName("بيطري (زيارة)"), "بيطري (زيارة)");
  const charges = [{ id: "booking_no_show_b", bookingId: "b", serviceId: "s", name: "رسوم عدم حضور: Lesson", amount: 40, date: "2026-12-05", unit: "session", quantity: 1 },
    { id: "w", serviceId: "w", name: "Walk", amount: 90, date: "2026-12-06", unit: "session", quantity: 3 }];
  assert.equal(chargeLabel(charges[0] as any), "No-show fee: Lesson");
  const s = { ...emptyState(), horses: [{ id: "h", name: "Barq", ownerId: "o", ownerName: "Fahd", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start",
    boardingFee: 1000, feeding: [], serviceCharges: charges }] } as any;
  const rows = statementRows(s, "o", "2026-12-31");
  for (const row of rows) assert.doesNotMatch(String(row[1]), arabic, String(row[1]));
  assert.ok(rows.some((r) => plain(String(r[1])) === "Walk (3 sessions)") && rows.some((r) => r[1] === "No-show fee: Lesson"));
  assert.ok(splitStatement(horseAccount(s, s.horses[0], "2026-12-31", "2027-01-31").items, s.horses[0], "2026-12-31", "2027-01-31").components.some((x) => x.name === "No-show fee: Lesson"));
});
test("20 و23 و17 بالإنجليزية", async () => {
  const { activeHorsesText } = await import("../src/format");
  const { activityLabel } = await import("../src/action-labels");
  const plain = (s: string) => s.replace(/[⁦-⁩‎‏]/g, "");
  assert.deepEqual([1, 3].map((n) => plain(activeHorsesText(n))), ["1 active horse", "3 active horses"]);
  assert.equal(activityLabel({ action: "horse.save", ownerTransferred: true } as any), "Transfer horse ownership");
});
