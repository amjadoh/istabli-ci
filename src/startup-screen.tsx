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
  return (
    <main className="startup-screen" dir="rtl" aria-label={`فتح ${BRAND.name}`}>
      <section className="startup-content">
        <img className="startup-logo" src="/brand/seal-512.png" alt={`ختم ${BRAND.name}`} width="132" height="132" />
        <h1>{BRAND.name}</h1>
        <p className="startup-english" lang="en" dir="ltr">{BRAND.latinName}</p>
        <div className="startup-track" role="progressbar" aria-label={`تقدم فتح ${BRAND.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, Math.round(progress)))}>
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
        <p className="startup-caption" role="status">{issue ? "تعذر إكمال الفتح" : `جارٍ فتح ${BRAND.name}…`}</p>
        {issue && <div className="startup-recovery">
          <p className="notice error" role="alert">{issue}</p>
          {onRetry && <button className="button gold" onClick={onRetry}>إعادة المحاولة</button>}
          {onSwitch && <button className="button outline" onClick={onSwitch}>تبديل الإسطبل</button>}
          {onLogout && <button className="button" onClick={onLogout}>تسجيل الخروج</button>}
        </div>}
      </section>
    </main>
  );
}
