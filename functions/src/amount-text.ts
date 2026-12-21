// إسطبلي (الجولة ٣٢، N-11): المبالغ في رسائل الخادم بالشكل نفسه الذي يعرضه التطبيق (displayAmount في src/format.ts):
// أرقام لاتينية، وفاصل الآلاف، ومنزلتان («1,500.00»). الخادم لا يستورد من src، فالقاعدة نفسها هنا بلا عزل الاتجاه.
const formatter = new Intl.NumberFormat("en-US-u-nu-latn", { useGrouping: true, minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** «1,500.00» لمبلغ 1500؛ وصفر سالب يُعرض «0.00». */
export function amountText(value: number): string {
  const text = formatter.format(Number(value) || 0);
  return /^-0(?:\.0+)?$/.test(text) ? text.slice(1) : text;
}
/** نمط المبلغ داخل رسائل الخادم ذات القيمتين (twoValue): «600.00» أو «1,500.00». */
export const AMOUNT_PATTERN = "[0-9]{1,3}(?:,[0-9]{3})*\\.[0-9]{2}";
