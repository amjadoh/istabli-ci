// إسطبلي (D-125، ٢٢ ديسمبر): التصدير يحفظ الملف فعلًا ويقول أين. كان تطبيق أندرويد يكتبه في ذاكرته المؤقتة ويفتح ورقة المشاركة فقط، فإن
// أُغلقت لم يبقَ ملف ولم تظهر أي رسالة. الآن: يُحفظ في «المستندات» على الجهاز، ثم تُفتح ورقة المشاركة، ثم رسالة بمكان الملف.
import { businessClock } from "../functions/src/dates";
import { t } from "./i18n";

export type FileOutput = {
  /** يكتب الملف في مجلد المستندات العام. يرمي إن تعذر (أندرويد أقدم من 11 بلا إذن التخزين). */
  keep: (path: string) => Promise<unknown>;
  /** هل في المجلد ملف بهذا الاسم؟ */
  exists?: (path: string) => Promise<boolean>;
  /** يفتح ورقة المشاركة بالاسم الذي حُفظ به الملف. يرمي إن أُغلقت بلا اختيار. */
  share: (name: string) => Promise<unknown>;
};
/** يحفظ ويشارك، ويعيد نص النتيجة للمستخدم. لا يقول «حُفظ» إلا بعد كتابة الملف، ويرمي إن لم يُحفظ ولم يُشارك. */
export async function deliverFile(name: string, folder: string, io: FileOutput, stamp = () => businessClock()) {
  let kept = "";
  const dot = name.lastIndexOf(".");
  // إسطبلي (العطل 29): لا يُكتب ملف فوق ملف موجود: يُحفظ باسم فيه الوقت، والرسالة تذكر الاسم الذي حُفظ به.
  // واسم موجود من تثبيت سابق لا يستطيع التطبيق استبداله كذلك.
  const timed = `${name.slice(0, dot)}-${stamp()}`;
  for (const file of [name, timed + name.slice(dot), ...[2, 3, 4].map((n) => `${timed}-${n}${name.slice(dot)}`)]) {
    if (await io.exists?.(`${folder}/${file}`).catch(() => false)) continue;
    try { await io.keep(`${folder}/${file}`); kept = file; break; } catch { /* المحاولة التالية، ثم المشاركة. */ }
  }
  const shared = await io.share(kept || name).then(() => true, () => false);
  if (kept) return t("fileSavedIn", { folder, name: kept });
  if (shared) return t("fileShared");
  throw new Error(t("fileNotSaved"));
}
