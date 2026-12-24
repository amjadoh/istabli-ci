import { BRAND } from "./brand";
import { monogram } from "./layer-links";

/** شعار الإسطبل، أو حرفه الأول إن لم يرفع شعاراً. زخرفي: اسم الإسطبل مكتوب بجانبه دائماً. */
export function StableAvatar({ name, logo, size = "" }: { name: string; logo?: string; size?: "" | "small" | "large" }) {
  return (
    <span className={`stable-avatar ${size}`} aria-hidden="true">
      {logo ? <img src={logo} alt="" /> : monogram(name) || BRAND.name[0]}
    </span>
  );
}
