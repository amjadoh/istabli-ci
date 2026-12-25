/** إسطبلي (T-147): Firestore يرفض وثيقة فوق 1 ميجابايت. لقطة الشهر فيها سجل خدمات كل خيل من أول يوم: 1,480 سجلًا في الإسطبل كله (20 خيلًا بخدمة
 *  يومية، 74 يومًا) كانت توقف حفظ كل أمر مالي. الحقل الكبير يُحفظ مضغوطًا ويُقرأ كما كان حرفًا بحرف، فلا يتغير رقم في كشف ولا تقرير. */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

import { serviceHistoryFull } from "./service-history";

type Doc = Record<string, any>;
/** الحقول التي تكبر مع الأيام. الاسم يبقى (استعلام orderBy("basis") في index.ts يحتاجه)، والقيمة تصير `{ packed }`. */
const GROWING: Record<string, readonly string[]> = { horses: ["serviceCharges"], financialPeriods: ["basis", "summary"] };
/** ما دونه يُحفظ كما هو: تبقى وثائق الإسطبل العادي مقروءة في Firestore. */
export const PACK_FROM = 100_000;
/** سجل الخيل يُضغط أبكر: المزامنة تكتب وثائق خيل الإسطبل كلها في معاملة واحدة، وحدها 10 ميجابايت. */
export const PACK_HORSE_FROM = 30_000;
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
  const packed = packFields(name, value, name === "horses" ? PACK_HORSE_FROM : PACK_FROM);
  return jsonBytes(packed) < MAX_PLAIN ? packed : packFields(name, packed, 0);
}
export const HISTORY_FULL_NAMELESS = "حجم السجل يتجاوز حد الحفظ؛ تواصل مع الدعم";
/** حجم القيمة كما يحسبه Firestore: الرقم 8 بايت، والنص وكل اسم حقل بايت زيادة. قوائم الأرقام القصيرة أكبر فيه من JSON. */
const firestoreBytes = (value: any): number => typeof value === "string" ? strToU8(value).length + 1
  : typeof value === "number" ? 8 : !value || typeof value !== "object" ? 1
  : Array.isArray(value) ? value.reduce((n: number, x) => n + firestoreBytes(x), 0)
  : Object.entries(value).reduce((n, [k, x]) => n + strToU8(k).length + 1 + firestoreBytes(x), 32);
/** صور الخيل داخل وثيقته، إلى 200 ألف بايت: لا تُعاد كتابتها مع كل موعد خدمة، وإلا تجاوزت 50 خيلًا مصورة حد المعاملة.
 *  تعيد ما يُحدَّث وأسماء الحقول التي أُزيلت، أو undefined إن كانت الوثيقة تُكتب كاملة. */
export function withoutSamePhotos(name: string, before: Doc | undefined, stored: Doc): { fields: Doc; removed: string[] } | undefined {
  const same = name === "horses" && before ? ["photoURL", "imageUrl", "imageURL"].filter((k) => stored[k] && stored[k] === before[k]) : [];
  if (!same.length) return undefined;
  return { fields: Object.fromEntries(Object.entries(stored).filter(([k, x]) => !same.includes(k) && x !== undefined)), removed: Object.keys(before!).filter((k) => k !== "id" && stored[k] === undefined) };
}
/** الوثيقة كما تُكتب، بعد التأكد أن Firestore يقبلها: كل كاتب للسجلات يمر من هنا، فلا تفشل المعاملة برسالة غير مفهومة. */
export function storedRow<T extends Doc>(name: string, value: T): T {
  const row = packStored(name, value);
  const size = jsonBytes(row);
  if (size >= MAX_PACKED || (size > MAX_PACKED / 2 && firestoreBytes(row) >= MAX_PACKED)) throw new Error(name === "horses" ? serviceHistoryFull(value.name) : HISTORY_FULL_NAMELESS);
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
