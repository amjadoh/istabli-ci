import { BRAND } from "./brand";
import { monogram } from "./layer-links";

/** شعار الإسطبل، أو حرفه الأول إن لم يرفع شعاراً. زخرفي: اسم الإسطبل مكتوب بجانبه دائماً.
 *  `waiting`: لم يُعرف بعد هل له شعار؛ يتأخر الحرف لحظة فلا يظهر ثم يتبدل بالشعار، ويظهر إن طال الانتظار (شبكة بطيئة أو مقطوعة). */
export function StableAvatar({ name, logo, size = "", waiting = false }: { name: string; logo?: string; size?: "" | "small" | "large"; waiting?: boolean }) {
  const letter = monogram(name) || BRAND.name[0];
  return (
    <span className={`stable-avatar ${size}`} aria-hidden="true">
      {logo ? <img src={logo} alt="" /> : waiting ? <span className="late">{letter}</span> : letter}
    </span>
  );
}
