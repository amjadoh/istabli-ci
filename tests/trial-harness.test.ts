import { assertFinanceTrialPorts } from "../scripts/trial/pure";
// تجربة الحجم: المنطق الخالص للسكربت (معرّفات الطلبات الثابتة، التأخير، الإحصاء، تحويل قيم قاعدة البيانات).
import test from "node:test";
import assert from "node:assert/strict";
import { requestId, seeded, backoffMs, retryable, quotaProblem, percentile, latencyStats, limiter, stableOwner, decodeFields, sanitize, MAX_RETRIES } from "../scripts/trial/pure";

test("معرّف الطلب ثابت لنفس الأجزاء ومقبول في الخادم", () => {
  const a = requestId("manager001", "stable", 2, "horse-extra-1");
  assert.equal(a, requestId("manager001", "stable", 2, "horse-extra-1"));
  assert.notEqual(a, requestId("manager001", "stable", 3, "horse-extra-1"));
  assert.match(a, /^[A-Za-z0-9_-]{6,100}$/);
  assert.match(requestId("زائر عربي", "x".repeat(300)), /^[A-Za-z0-9_-]{6,100}$/);
  // أجزاء تتشابه بعد التنظيف تبقى مختلفة بالبصمة.
  assert.notEqual(requestId("a b"), requestId("a_b"));
});

test("المولّد الثابت يعيد نفس التسلسل", () => {
  const x = seeded("s"), y = seeded("s"), z = seeded("t");
  const xs = [x(), x(), x()], ys = [y(), y(), y()];
  assert.deepEqual(xs, ys);
  assert.notDeepEqual(xs, [z(), z(), z()]);
  assert.ok(xs.every((n) => n >= 0 && n < 1));
});

test("التأخير أسّي بحد أعلى وتذبذب محدود", () => {
  assert.equal(backoffMs(1, () => 0), 1000);
  assert.equal(backoffMs(2, () => 0), 2000);
  assert.equal(backoffMs(4, () => 0), 8000);
  assert.equal(backoffMs(9, () => 0), 16000);
  assert.equal(backoffMs(1, () => 1), 1300);
  assert.equal(MAX_RETRIES, 4);
});

test("ما يُعاد وما لا يُعاد", () => {
  assert.equal(retryable(429, "RESOURCE_EXHAUSTED", ""), true);
  assert.equal(retryable(503, "UNAVAILABLE", ""), true);
  assert.equal(retryable(504, "DEADLINE_EXCEEDED", ""), true);
  assert.equal(retryable(0, "", "fetch failed"), true);
  assert.equal(retryable(400, "FAILED_PRECONDITION", "10 ABORTED: Too much contention on these documents"), true);
  assert.equal(retryable(400, "FAILED_PRECONDITION", "اكتمل هذا الموعد؛ اختر موعدًا آخر"), false);
  assert.equal(retryable(403, "PERMISSION_DENIED", "هذا البريد غير مسجل لدى الإسطبل"), false);
  assert.equal(quotaProblem(429, "RESOURCE_EXHAUSTED", "Quota exceeded for quota metric"), true);
  assert.equal(quotaProblem(400, "FAILED_PRECONDITION", "وصلت حد الحجوزات اليومي"), false);
});

test("الإحصاء", () => {
  assert.equal(percentile([], 95), 0);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
  assert.deepEqual(latencyStats([30, 10, 20]), { n: 3, p50: 20, p95: 30, max: 30 });
});

test("محدِّد التزامن لا يتجاوز الحد", async () => {
  const run = limiter(3);
  let active = 0, peak = 0;
  await Promise.all(Array.from({ length: 20 }, () => run(async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
  })));
  assert.equal(peak, 3);
});

test("توزيع الإسطبلات على المديرين", () => {
  assert.deepEqual(stableOwner(0), { manager: 1, slot: 0 });
  assert.deepEqual(stableOwner(2), { manager: 1, slot: 2 });
  assert.deepEqual(stableOwner(3), { manager: 2, slot: 0 });
  assert.deepEqual(stableOwner(49), { manager: 17, slot: 1 });
});

test("تحويل قيم قاعدة البيانات وتنظيف بيانات التقرير", () => {
  assert.deepEqual(decodeFields({
    a: { stringValue: "x" }, n: { integerValue: "1500" }, d: { doubleValue: 0.3 }, b: { booleanValue: false }, z: { nullValue: null },
    t: { timestampValue: "2026-11-22T10:00:00.123456Z" },
    list: { arrayValue: { values: [{ mapValue: { fields: { k: { stringValue: "v" } } } }] } }, empty: { arrayValue: {} },
  }), { a: "x", n: 1500, d: 0.3, b: false, z: null, t: "2026-11-22T10:00:00.123Z", list: [{ k: "v" }], empty: [] });
  assert.deepEqual(sanitize({ logo: "data:image/png;base64,AAAA", token: "secret-token", name: "إسطبل", nested: { image: "zzz" } }),
    { logo: "<logo:26>", token: "<token:12>", name: "إسطبل", nested: { image: "<image:3>" } });
});

test("إسطبلي: تجربة الأرقام ترفض منافذ العرض قبل تسجيل أي حساب", () => {
  const ports = {auth:{port:24099},firestore:{port:24080},functions:{port:24001}};
  assert.doesNotThrow(()=>assertFinanceTrialPorts(ports));
  for(const name of Object.keys(ports)) assert.throws(()=>assertFinanceTrialPorts({...ports,[name]:{port:25001}}),/منافذ الاختبار/);
});

test("إسطبلي: تقرير التجربة يأخذ كتابات التعبئة من رد المعاملة", async () => {
  const {writesOf}=await import("../scripts/trial/report");
  const record={callable:"sampleData",action:"fill",outcome:"ok",writes:497} as const;
  const input={...record,at:"",stage:"",feature:"sample",role:"anonymous",account:"",stable:"",expected:"ok",http:200,status:"",message:"",ms:0,attempts:1} as const;
  assert.equal(writesOf(input),497);
  assert.equal(writesOf({...input,writes:undefined}),75);
  assert.equal(writesOf({...input,action:"status"}),0);
});
