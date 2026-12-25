/** إسطبلي (T-147): Firestore يرفض وثيقة فوق 1 ميجابايت. لقطة الشهر فيها سجل خدمات كل خيل من أول يوم: 1,480 سجلًا في الإسطبل كله (20 خيلًا بخدمة
 *  يومية، 74 يومًا) كانت توقف حفظ كل أمر مالي. الحقل الكبير يُحفظ مضغوطًا ويُقرأ كما كان حرفًا بحرف، فلا يتغير رقم في كشف ولا تقرير. */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

import { serviceHistoryFull } from "./service-history";

type Doc = Record<string, any>;
/** الحقول التي تكبر مع الأيام. الاسم يبقى (استعلام orderBy("basis") في index.ts يحتاجه)، والقيمة تصير `{ packed }`. */
const GROWING: Record<string, readonly string[]> = { horses: ["serviceCharges"], financialPeriods: ["basis", "summary"] };
/** ما دونه يُحفظ كما هو: تبقى وثائق الإسطبل العادي مقروءة في Firestore. */
export const PACK_FROM = 100_000;
/** أكبر حجم لوثيقة بلا ضغط (تقدير بحجم JSON)، ولوثيقة مضغوطة (نص واحد، حجمه معروف). حد Firestore‏ 1,048,576. */
export const MAX_PLAIN = 850_000;
export const MAX_PACKED = 1_000_000;

export const jsonBytes = (value: unknown) => strToU8(JSON.stringify(value) ?? "").length;
const isPacked = (value: any) => !!value && typeof value === "object" && typeof value.packed === "string" && Object.keys(value).length === 1;
function toText(bytes: Uint8Array) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const packFields = <T extends Doc>(name: string, value: T, from: number): T => {
  const fields = (GROWING[name] || []).filter((f) => value[f] && !isPacked(value[f]) && jsonBytes(value[f]) >= from);
  if (!fields.length) return value;
  return { ...value, ...Object.fromEntries(fields.map((f) => [f, { packed: toText(deflateSync(strToU8(JSON.stringify(value[f])), { level: 6 })) }])) };
};
/** قبل كل كتابة لوثيقة `name`. حقل أصغر من العتبة يُضغط كذلك إن لم تكفِ الوثيقة بدونه (ملخص الشهر مع أساسه). */
export function packStored<T extends Doc>(name: string, value: T): T {
  const packed = packFields(name, value, PACK_FROM);
  return jsonBytes(packed) < MAX_PLAIN ? packed : packFields(name, packed, 0);
}
export const HISTORY_FULL_NAMELESS = "حجم السجل يتجاوز حد الحفظ؛ تواصل مع الدعم";
/** الوثيقة كما تُكتب، بعد التأكد أن Firestore يقبلها: كل كاتب للسجلات يمر من هنا، فلا تفشل المعاملة برسالة غير مفهومة. */
export function storedRow<T extends Doc>(name: string, value: T): T {
  const row = packStored(name, value);
  if (GROWING[name] && jsonBytes(row) >= MAX_PACKED) throw new Error(name === "horses" ? serviceHistoryFull(value.name) : HISTORY_FULL_NAMELESS);
  return row;
}
/** بعد كل قراءة (normalizeRecord). وثيقة لم تُضغط تعود كما هي. */
export function unpackStored<T extends Doc>(name: string, value: T): T {
  const fields = (GROWING[name] || []).filter((f) => isPacked(value[f]));
  if (!fields.length) return value;
  return { ...value, ...Object.fromEntries(fields.map((f) => [f, JSON.parse(strFromU8(inflateSync(toBytes(value[f].packed))))])) };
}
/** هل تكفي الوثيقة كما ستُحفظ؟ الضغط يُجرَّب فقط لو لم تكفِ بلا ضغط، فلا يبطئ المعاينة في الجوال. */
export const fitsStored = (name: string, value: Doc) => jsonBytes(value) < MAX_PLAIN || jsonBytes(packStored(name, value)) < MAX_PACKED;
