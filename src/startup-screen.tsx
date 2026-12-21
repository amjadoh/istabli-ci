import { direction, t } from "./i18n";
import { BrandLogo } from "./brand-logo";
import { BRAND } from "./brand";
export function StartupScreen({
  progress,
  issue,
  onRetry,
  onLogout,
  onSwitch,
}: {
  progress: number;
  issue?: string;
  onRetry?: () => void;
  onLogout?: () => void;
  /** لصاحب أكثر من إسطبل تعذر فتح أحدها: يرجع لاختيار إسطبل آخر. */
  onSwitch?: () => void;
}) {
  const brand = direction === "rtl" ? BRAND.name : BRAND.latinName;
  return (
    <main className="startup-screen" dir={direction} aria-label={t("opening",{brand})}>
      <section className="startup-content">
        <BrandLogo className="startup-logo" alt={t("seal",{brand})} width={132} height={132} />
        {/* إسطبلي (الجولة ٢٨): الشعار الكامل فيه «إسطبلي» و«STABLY»، فالعنوان مخفي بصريًا حتى لا يتكرر الاسم، ويبقى لقارئ الشاشة. */}
        <h1 className="visually-hidden">{brand}</h1>
        <p hidden={direction==="ltr"} className="startup-english visually-hidden" lang="en" dir="ltr">{BRAND.latinName}</p>
        <div className="startup-track" role="progressbar" aria-label={t("openingProgress",{brand})} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, Math.round(progress)))}>
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
        <p className="startup-caption" role="status">{issue ? t("unableToFinishOpeningTheApp") : t("openingNow",{brand})}</p>
        {issue && <div className="startup-recovery">
          <p className="notice error" role="alert">{issue}</p>
          {onRetry && <button className="button gold" onClick={onRetry}>{t("retry")}</button>}
          {onSwitch && <button className="button outline" onClick={onSwitch}>{t("switchStable")}</button>}
          {/* إسطبلي (الجولة ٣٢، V-02): «إعادة المحاولة» الفعل الرئيسي، و«تسجيل الخروج» ثانوي. */}
          {onLogout && <button className="button outline" onClick={onLogout}>{t("signOut")}</button>}
        </div>}
      </section>
    </main>
  );
}
