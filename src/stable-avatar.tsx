import { useState } from "react";
import { BRAND } from "./brand";
import { monogram } from "./layer-links";

/** شعار الإسطبل، أو حرفه الأول إن لم يرفع شعاراً. زخرفي: اسم الإسطبل مكتوب بجانبه دائماً.
 *  `waiting`: لم يُعرف بعد هل له شعار؛ يتأخر الحرف لحظة فلا يظهر ثم يتبدل بالشعار، ويظهر إن طال الانتظار (شبكة بطيئة أو مقطوعة).
 *  وشعار لا يُفتح (ملف تالف): يظهر الحرف مكانه. */
export function StableAvatar({ name, logo, size = "", waiting = false }: { name: string; logo?: string; size?: "" | "small" | "large"; waiting?: boolean }) {
  const letter = monogram(name) || BRAND.name[0], [broken, setBroken] = useState("");
  return (
    <span className={`stable-avatar ${size}`} aria-hidden="true">
      {logo && logo !== broken ? <img src={logo} alt="" onError={() => setBroken(logo)} /> : logo ? letter : waiting ? <span className="late">{letter}</span> : letter}
    </span>
  );
}
