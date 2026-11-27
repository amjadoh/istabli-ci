import { reportKind } from "./layer-text";
// حدود بلاغات التطبيق والتحقق من بياناتها قبل الحفظ.
// إسطبلي: البلاغ ومرفقاته يبقون داخل التطبيق؛ لا جسر إلى GitHub ولا مفاتيح توقيع ولا بريد.
/** إسطبلي: حد الحساب الواحد في اليوم عبر كل إسطبلاته: عدد الملاحظات وإجمالي حجم مرفقاتها. */
export const FEEDBACK_ACCOUNT_DAY = { notes: 20, bytes: 40 * 1024 * 1024 };
export const FEEDBACK_LIMITS = { files: 5, fileBytes: 10 * 1024 * 1024, totalBytes: 20 * 1024 * 1024, chunkBytes: 384 * 1024, text: 6000 };
const extensions = new Set("jpg jpeg png webp gif heic heif pdf txt csv doc docx xls xlsx ppt pptx zip mp4 mp3 m4a wav".split(" "));
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
export function feedbackManifest(input: any) {
  const text = String(input.text || "").trim();
  check(text.length <= FEEDBACK_LIMITS.text, "الملاحظة أطول من الحد المسموح");
  check(Array.isArray(input.files) && input.files.length <= FEEDBACK_LIMITS.files, "الحد خمسة مرفقات لكل ملاحظة");
  const files = input.files.map((f: any, index: number) => {
    const name = String(f.name || "").replace(/[\u0000-\u001f/\\]/g, "_").slice(0, 160);
    const extension = name.split(".").at(-1)?.toLowerCase() || "";
    check(name && extensions.has(extension), "نوع المرفق غير مدعوم؛ استخدم صورة أو مستندًا أو ملفًا مضغوطًا أو مقطعًا");
    check(Number.isSafeInteger(f.size) && f.size > 0 && f.size <= FEEDBACK_LIMITS.fileBytes, "حجم المرفق يجب ألا يتجاوز 10 ميجابايت");
    check(/^[a-f0-9]{64}$/.test(String(f.sha256)), "بصمة المرفق غير صحيحة");
    return { index, name, extension, size: f.size, sha256: f.sha256,
      mime: String(f.mime || "application/octet-stream").slice(0, 100), chunks: Math.ceil(f.size / FEEDBACK_LIMITS.chunkBytes) };
  });
  check(text || files.length, "اكتب ملاحظة أو أرفق ملفًا");
  check(files.reduce((n: number, f: any) => n + f.size, 0) <= FEEDBACK_LIMITS.totalBytes, "إجمالي المرفقات يجب ألا يتجاوز 20 ميجابايت");
  check(/^\d+\.\d+\.\d+$/.test(String(input.version)), "إصدار التطبيق غير صحيح");
  return { kind: reportKind(input.kind === undefined ? "problem" : input.kind), title:String(input.title||text.split("\n")[0]||"بلاغ مرفقات").trim().slice(0,160),text, files, version: String(input.version) };
}
