import { useState } from "react";
import { BRAND } from "./brand";
import { drawnLetter, monogram } from "./layer-links";

/** إسطبلي (العطل 94): حروف حبرها تحت السطر (بخط التطبيق: 0.16 إلى 0.31 من مقاسه)، فتُرفع لتتوسط المربع. كانت نازلة، و«ج» تُقص من تحت مع تكبير خط الجوال. */
const LOW = /^[بجحرسصعمنويى]$/;
/** شعار الإسطبل، أو حرفه الأول إن لم يرفع شعاراً. زخرفي: اسم الإسطبل مكتوب بجانبه دائماً.
 *  `waiting`: لم يُعرف بعد هل له شعار؛ يتأخر الحرف لحظة فلا يظهر ثم يتبدل بالشعار، ويظهر إن طال الانتظار (شبكة بطيئة أو مقطوعة).
 *  وشعار لا يُفتح (ملف تالف): يظهر الحرف مكانه. */
export function StableAvatar({ name, logo, size = "", waiting = false }: { name: string; logo?: string; size?: "" | "small" | "large"; waiting?: boolean }) {
  const first = monogram(name) || BRAND.name[0], [broken, setBroken] = useState("");
  const letter = LOW.test(first) ? <span className="low">{first}</span> : drawnLetter(first);
  return (
    <span className={`stable-avatar ${size}`} aria-hidden="true">
      {logo && logo !== broken ? <img src={logo} alt="" onError={() => setBroken(logo)} /> : logo ? letter : waiting ? <span className="late">{letter}</span> : letter}
    </span>
  );
}
