// تجربة الحجم (scripts/trial): المنطق الخالص للسكربت — معرّفات الطلبات الثابتة، التأخير بين المحاولات، والإحصاء.
// لا اتصال بأي شيء هنا؛ تختبره tests/trial-harness.test.ts.
import { createHash } from "node:crypto";

/**
 * معرّف طلب ثابت من أجزاء معروفة (الحساب + الخطوة): إعادة تشغيل السكربت ترسل المعرّف نفسه،
 * فيتجاهل الخادم الطلب المكرر ولا تتكرر السجلات. الصيغة المقبولة في الخادم: [A-Za-z0-9_-]{6,100}.
 */
export function requestId(...parts: (string | number)[]): string {
  const raw = parts.map(String).join("-");
  const readable = raw.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60);
  const hash = createHash("sha256").update(raw).digest("hex").slice(0, 10);
  return `tr-${readable}-${hash}`;
}

/** مولّد أرقام ثابت من بذرة نصية (mulberry32): نفس البذرة تعطي نفس التسلسل في كل تشغيل. */
export function seeded(seed: string): () => number {
  let a = Number.parseInt(createHash("sha256").update(seed).digest("hex").slice(0, 8), 16) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_RETRIES = 4;
/** تأخير المحاولة رقم attempt (تبدأ من 1): أسّي من ثانية حتى 16 ثانية، مع تذبذب حتى 30٪. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(16000, 1000 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (1 + 0.3 * random()));
}

/** هل يستحق الرد إعادة المحاولة؟ ضغط مؤقت أو انقطاع أو تزاحم معاملات، لا رفض منطقي. */
export function retryable(http: number, status: string, message: string): boolean {
  if (http === 429 || http === 503 || http === 504 || http === 0) return true;
  if (/^(UNAVAILABLE|DEADLINE_EXCEEDED|RESOURCE_EXHAUSTED|ABORTED)$/.test(status)) return true;
  // وظائف الخادم تعيد رسالة قاعدة البيانات كما هي عند تزاحم المعاملات (failed-precondition بنص إنجليزي).
  return /ABORTED|contention|DEADLINE_EXCEEDED|UNAVAILABLE|deadline exceeded|socket hang up|ECONNRESET|ETIMEDOUT/i.test(message);
}
/** أخطاء الحصة أو الفوترة توقف التجربة فوراً. */
export const quotaProblem = (http: number, status: string, message: string) =>
  /quota|billing|exceeded.*limit|Daily Limit/i.test(message) && (http === 429 || http === 403 || status === "RESOURCE_EXHAUSTED");

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}
export function latencyStats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return { n: sorted.length, p50: percentile(sorted, 50), p95: percentile(sorted, 95), max: sorted[sorted.length - 1] || 0 };
}

/** محدِّد تزامن بسيط: لا أكثر من max طلباً في اللحظة الواحدة. */
export function limiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => { if (active < max && queue.length) { active++; queue.shift()!(); } };
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    await new Promise<void>((resolve) => { queue.push(resolve); next(); });
    try { return await task(); }
    finally { active--; next(); }
  };
}

/** توزيع الإسطبلات على المديرين: ثلاثة لكل مدير بالترتيب. */
export const stableOwner = (stableIndex: number) => ({ manager: Math.floor(stableIndex / 3) + 1, slot: stableIndex % 3 });

/** تحويل قيمة Firestore REST إلى قيمة عادية، بنفس تطبيع الخادم (الوقت نصاً ISO). */
export function decodeValue(v: any): any {
  if (v == null) return null;
  if ("nullValue" in v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) return new Date(v.timestampValue).toISOString();
  if ("bytesValue" in v) return { bytes: v.bytesValue };
  if ("referenceValue" in v) return v.referenceValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in v) return decodeFields(v.mapValue.fields);
  return null;
}
export function decodeFields(fields: Record<string, any> | undefined): Record<string, any> {
  return Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, decodeValue(v)]));
}

/** يحذف من بيانات الطلب ما لا يُكتب في التقرير: الصور والرموز. */
export function sanitize(value: any, depth = 0): any {
  if (depth > 6) return "…";
  if (Array.isArray(value)) return value.slice(0, 20).map((x) => sanitize(x, depth + 1));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) =>
      [k, /^(logo|image|token|password|idToken|base64)$/i.test(k) && typeof v === "string" ? `<${k}:${v.length}>` : sanitize(v, depth + 1)]));
  if (typeof value === "string" && value.length > 300) return value.slice(0, 300) + "…";
  return value;
}

export function assertFinanceTrialPorts(ports: Record<string, {port:number}>) {
  for (const name of ["auth","firestore","functions"]) {
    const port = ports[name]?.port;
    if (!Number.isInteger(port) || port < 24000 || port >= 25000)
      throw Error("التدقيق يحتاج منافذ الاختبار ٢٤xxx. اضبط EMULATOR_CONFIG على ../firebase.json");
  }
}
