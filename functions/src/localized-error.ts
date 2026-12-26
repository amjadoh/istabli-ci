import { HttpsError as FirebaseError } from "firebase-functions/v2/https";
import { describeServerMessage } from "./server-messages";
/** Keep the existing Arabic message and structured recovery details for older clients. */
export class HttpsError extends FirebaseError {
  constructor(...[code,message,details]: ConstructorParameters<typeof FirebaseError>) {
    const localized = describeServerMessage(message);
    super(code,message,localized && (details == null || typeof details === "object" && !Array.isArray(details))
      ? {...details,...localized} : details);
  }
}
const ARABIC = /[\u0600-\u06ff]/;
/**
 * رموز قاعدة البيانات (gRPC) التي لا يُعرف معها أحُفظت العملية أم لا: هي نفسها التي تعيد مكتبة Firestore المعاملة عليها (isRetryableTransactionError في transaction.js)
 * ثم ترجع خطأ آخر محاولة، وقد تكون محاولة قبلها حُفظت وضاع ردها. CANCELLED 1، UNKNOWN 2، DEADLINE_EXCEEDED 4، RESOURCE_EXHAUSTED 8، ABORTED 10، INTERNAL 13،
 * UNAVAILABLE 14، UNAUTHENTICATED 16. ومعها INVALID_ARGUMENT 3 حين تنتهي مدة المعاملة وحدها.
 */
const UNSURE = new Set<unknown>([1, 2, 4, 8, 10, 13, 14, 16]);
const unsure = (e: unknown) => {
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  return UNSURE.has(code) || code === 3 && /transaction has expired/.test(String(message));
};
/** لا بريد ولا رقم من سبع خانات متتابعة فأكثر (جوال أو هوية، بأرقام عربية أو لاتينية) في السجل. */
export const maskPrivate = (text: string) => text.replace(/[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, "<بريد>").replace(/[0-9٠-٩۰-۹]{7,}/g, "<رقم>");
/** إسطبلي (T-136): سطر عطل بدرجة ERROR مكتوبة صريحة. السطر النصي من console.error قد يُسجَّل بلا درجة (الوظائف على Cloud Run)، فلا تراه أداة التنبيه. */
export function logFailure(where: string, e: unknown) {
  console.error(JSON.stringify({ severity: "ERROR", message: maskPrivate(`unexpected ${where}: ${e instanceof Error ? e.stack || e.message : String(e)}`) }));
}
/**
 * إسطبلي (T-136، وT-084 I7): الرفض المتوقع (نص عربي من ensure أو InputError) يصل لصاحبه بنصه. وأي خطأ غيره برمجي أو من قاعدة البيانات: يُكتب في سجل
 * الخادم، ويرى صاحبه رسالة عامة. كان نصه الإنجليزي يظهر للمستخدم ولا يُسجَّل. و`code` رمز الرفض، ويغيّر رمز رفض بصيغته إن كُتب.
 * والعطل الذي لا يُعرف معه أحُفظت العملية يصل برمز unavailable بلا تفاصيل: يعرض التطبيق نص الانقطاع (D-133)، ويعيد المحاولة بمعرّف الطلب نفسه فلا تتكرر.
 */
export function serverFailure(e: unknown, fallback: string, where: string, code?: ConstructorParameters<typeof FirebaseError>[0]): FirebaseError {
  if (e instanceof FirebaseError) return code ? new HttpsError(code, e.message) : e;
  // TypeError وSyntaxError وغيرهما عطل برمجي ولو اقتبس نصًا عربيًا من البيانات.
  if (e instanceof Error && e.name === "Error" && (e as { code?: unknown }).code === undefined && ARABIC.test(e.message))
    return new HttpsError(code ?? "failed-precondition", e.message);
  logFailure(where, e);
  return unsure(e) ? new FirebaseError("unavailable", fallback) : new HttpsError(code ?? "failed-precondition", fallback);
}
