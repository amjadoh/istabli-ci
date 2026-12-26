// إسطبلي (الجولة ٣١، الإصلاح الخامس، حكم المدير ١ / E): بصمة نموذج الخيل. تجزئة للقيم المحفوظة في الحقول التي يرسلها نموذج الخيل
// وحدها، دالة خالصة واحدة يستعملها التطبيق (عند فتح النموذج) والخادم (horse.save). أي أمر يغيّر حقلًا من النموذج (ومنه قبول طلب
// موعد الدفع، وتغيير المالك) يُفشل النموذج القديم؛ والقيود الآلية التي لا تمس حقلًا منه (تسجيل الخدمة المجدولة) لا تمنع الحفظ؛
// وإعادة فتح النموذج تحمل بصمة الحالة الحالية فتفك المنع دائمًا. كانت البصمة `updatedAt`، وتلمسه القيود الآلية.

/** الحقول المحفوظة التي يرسلها نموذج الخيل (App.tsx: horseForm، والتغذية والصورة، و«رصيد سابق» المحفوظ في openingBalance). */
export const HORSE_FORM_FIELDS = ["name", "ownerId", "status", "boardingFee", "billingPolicy", "paymentTiming", "entryDate", "dueDate",
  "registrationNum", "notes", "feeding", "photoURL", "openingBalance"] as const;

/** نص ثابت للقيمة: مفاتيح الكائنات مرتبة، والغائب = null (ترتيب مفاتيح الوثيقة قد يختلف بين التطبيق والخادم). */
function canonical(value: unknown): string {
  if (value === undefined || value === null) return "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (typeof value === "object") return "{" + Object.keys(value as object).sort()
    .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
    .map((k) => JSON.stringify(k) + ":" + canonical((value as Record<string, unknown>)[k])).join(",") + "}";
  return JSON.stringify(value);
}

/** بصمة الخيل: تجزئة cyrb53 (53 بت) للقيم المحفوظة في حقول النموذج، نصًا سداسيًا. */
export function horseFormRevision(h: Record<string, unknown>): string {
  // إسطبلي (T-153): ورقم نسخة الملكية: خيل بيع ورجع لمالكه نفسه حقوله كما كانت، والنموذج المفتوح قبلهما قديم.
  const text = canonical(HORSE_FORM_FIELDS.map((k) => h[k] ?? null)) + (h.ownershipVersion ? "#" + h.ownershipVersion : "");
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
