import { ChevronDown } from "lucide-react";
import { StableAvatar } from "./stable-avatar";
import { t } from "./i18n";

/**
 * إسطبلي (D-135، قرار أمجد ٢٤ ديسمبر «اعتمده»): الإسطبل المفتوح في نهاية الرأس، وشعار إسطبلي وحده في بدايته، فلا يتجاور الشعاران.
 * شعار الإسطبل داخل مربع بحد (أو أول حرف من اسمه)، ومعه اسمه، وتحته العضو وعضويته. والزر نفسه يفتح قائمة الحساب.
 */
export function StableButton({ name, logo, ready, member, membership, open, onToggle }: {
  /** اسم الإسطبل المفتوح، أو فارغ قبل أن يصل. */
  name: string;
  logo: string;
  /** وصلت بطاقة الإسطبل، فيُعرف هل له شعار. */
  ready: boolean;
  member: string;
  membership: string;
  open: boolean;
  onToggle: () => void;
}) {
  const account = [member, membership].filter(Boolean).join(t("label"));
  return (
    <button type="button" className="account-menu-toggle" aria-expanded={open} onClick={onToggle}
      aria-label={name ? t("stableAccountMenu", { stable: name, member: account }) : t("AppText17", { value1: account })}>
      <span className="stable-id">
        <span className="stable-line">{name && <b className="stable-name"><bdi dir="auto">{name}</bdi></b>}<ChevronDown size={15} strokeWidth={2.6} aria-hidden="true" /></span>
        <small><bdi dir="auto">{member.trim().split(/\s+/)[0]}</bdi>{membership && " · " + membership}</small>
      </span>
      <StableAvatar name={name} logo={logo} size="small" waiting={!ready} />
    </button>
  );
}
