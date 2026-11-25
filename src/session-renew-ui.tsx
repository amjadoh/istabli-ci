// واجهة الدخول بالبصمة (تطبيق أندرويد المستقل فقط؛ لا يظهر منها شيء في المتصفح):
// زر «الدخول بالبصمة» في نافذة الدخول، شاشة «جدّد دخولك ببصمتك» بعد انتهاء جلسة الأيام السبعة، وبطاقة الإعداد.
// لا تستورد ./service: كل الأفعال تصلها من App.tsx.
import { useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";
import { biometricPlatform, biometricStatus, type BiometricStatus } from "./session-renew-native";
import { maskEmail, type DeviceAccount } from "./session-renewal";

/** حالة البصمة في الجهاز (تُعاد قراءتها عند العودة للتطبيق، فقد يسجّل صاحبه بصمة من الإعدادات). في المتصفح: لا بصمة. */
export function useBiometricStatus(): BiometricStatus {
  const [status, setStatus] = useState<BiometricStatus>({ biometric: false, debuggable: false });
  useEffect(() => {
    if (!biometricPlatform) return;
    let active = true;
    const read = () => void biometricStatus().then(value => { if (active) setStatus(value); });
    const visible = () => { if (document.visibilityState === "visible") read(); };
    read();
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; document.removeEventListener("visibilitychange", visible); };
  }, []);
  return status;
}

function AccountLine({ account }: { account: DeviceAccount }) {
  return (
    <p className="biometric-account">
      {account.name && <strong><bdi dir="auto">{account.name}</bdi></strong>}
      <bdi dir="ltr">{maskEmail(account.email)}</bdi>
    </p>
  );
}

/** في نافذة الدخول: زر «الدخول بالبصمة» للحساب المحفوظ على الجهاز، بجانب أزرار الدخول العادية. */
export function BiometricLoginOption({ account, busy, onLogin, onOther }: {
  account: DeviceAccount; busy: boolean; onLogin: () => void; onOther: () => void;
}) {
  return (
    <section className="biometric-login" aria-label="الدخول بالبصمة">
      <AccountLine account={account} />
      <button type="button" className="biometric-button" disabled={busy} onClick={onLogin}>
        <Fingerprint size={30} aria-hidden="true" />
        <span>الدخول بالبصمة</span>
      </button>
      <button type="button" className="link-button" disabled={busy} onClick={onOther}>تسجيل الدخول بحساب آخر</button>
    </section>
  );
}

/** بعد انتهاء جلسة الأيام السبعة: يكفي تأكيد البصمة ليتجدد الدخول بالحساب نفسه. */
export function RenewSessionPanel({ account, busy, error, onRenew, onOther }: {
  account: DeviceAccount; busy: boolean; error: string; onRenew: () => void; onOther: () => void;
}) {
  return (
    <div className="biometric-renew">
      <Fingerprint className="biometric-renew-icon" size={56} aria-hidden="true" />
      <p>انتهت مدة الدخول (7 أيام). أكّد ببصمتك لتتابع بالحساب نفسه.</p>
      <AccountLine account={account} />
      <button type="button" className="button gold" disabled={busy} onClick={onRenew}>
        <Fingerprint size={18} aria-hidden="true" /> المتابعة بالبصمة
      </button>
      <button type="button" className="button outline" disabled={busy} onClick={onOther}>تسجيل الدخول بحساب آخر</button>
      {error && <p className="notice" role="alert">{error}</p>}
    </div>
  );
}

/** بطاقة الإعداد في «بيانات حسابي والإعدادات». لا تظهر في المتصفح. */
export function BiometricSettingCard({ status, enabled, busy, onChange, onSimulateExpiry }: {
  status: BiometricStatus; enabled: boolean; busy: boolean; onChange: (on: boolean) => void; onSimulateExpiry: () => void;
}) {
  if (!biometricPlatform) return null;
  return (
    <section className="card biometric-card" dir="rtl">
      <h3>تجديد الدخول بالبصمة</h3>
      <label className="check-field">
        <input type="checkbox" checked={enabled && status.biometric} disabled={busy || !status.biometric} onChange={e => onChange(e.target.checked)} />
        الدخول وتجديده ببصمتي على هذا الجهاز
      </label>
      {status.biometric ? (
        <p className="muted small">
          بعد انتهاء مدة الدخول (7 أيام) أو بعد تسجيل الخروج، تدخل ببصمتك دون اختيار الحساب من جديد.
          لا تُحفظ كلمة سر على الجهاز، والدخول يتم بحساب Google نفسه. إيقاف الخيار ينسى الحساب المحفوظ على هذا الجهاز.
        </p>
      ) : (
        <p className="muted small">سجّل بصمة الإصبع أو الوجه من إعدادات الجهاز أولًا لتستعمل هذه الميزة.</p>
      )}
      {status.debuggable && (
        <button type="button" className="button outline" disabled={busy} onClick={onSimulateExpiry}>
          نسخة التجربة: إنهاء الجلسة الآن
        </button>
      )}
    </section>
  );
}
