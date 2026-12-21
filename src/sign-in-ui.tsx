// إسطبلي: شاشة الدخول الواحدة (تُستعمل في نافذة الدخول الرئيسية وفي نافذة شاشات ما قبل الدخول):
// البريد وكلمة المرور، «إنشاء حساب جديد»، «نسيت كلمة المرور؟»، ثم «أو» والدخول بحساب Google، ثم البصمة إن توفرت.
// وشاشة «أكّد بريدك الإلكتروني» لمن دخل بحساب لم يؤكَّد بريده: لا يُفتح له شيء قبل التأكيد.
import { Capacitor } from "@capacitor/core";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { BRAND, brandAccentStyle } from "./brand";
import { DEMO_ACCOUNTS } from "./demo-accounts";
import {
  confirmEmailVerified, demoMode, errorText, login, loginWithPassword, logout, registerWithPassword, requestPasswordReset,
  resendVerification, verificationWaitSeconds,
} from "./service";
import { googleSignInAvailable, PASSWORD_MIN, NAME_MAX, RESET_SENT_TEXT, passwordStrength, registerProblem, resetProblem, signInProblem } from "./account-auth";
import { isInAppBrowser } from "./layer-links";
import { displayNumber } from "./format";
import "./stable-gate.css";
import "./sign-in.css";

type Mode = "signin" | "register" | "reset";
type DemoAccount = (typeof DEMO_ACCOUNTS)[number];

function PasswordField({ label, value, onChange, autoComplete, disabled, hint }: {
  label: string; value: string; onChange: (value: string) => void; autoComplete: "current-password" | "new-password"; disabled: boolean; hint?: ReactNode;
}) {
  const id = useId(), [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-box">
        <input
          id={id} type={shown ? "text" : "password"} value={value} autoComplete={autoComplete} dir="ltr" disabled={disabled}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={128}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" className="password-toggle" aria-label={shown ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {hint}
    </div>
  );
}

/**
 * محتوى نافذة الدخول. الأفعال من ./service؛ والنافذة الحاوية تمرّر ما يخصها:
 * biometric (زر البصمة في تطبيق أندرويد)، onDemo (حسابات العرض)، onDone (بعد نجاح الدخول)، onBusy (كي لا تُغلق أثناء التنفيذ).
 */
export function SignInPanel({ intro, note, biometric, disabled = false, notice = "", onDemo, onDone, onBusy }: {
  intro: string; note?: ReactNode; biometric?: ReactNode; disabled?: boolean; notice?: string;
  onDemo?: (account: DemoAccount) => Promise<unknown>; onDone?: () => void; onBusy?: (busy: boolean) => void;
}) {
  const [mode, setMode] = useState<Mode>("signin"),
    [name, setName] = useState(""), [email, setEmail] = useState(""), [password, setPassword] = useState(""),
    [working, setWorking] = useState(false), [error, setError] = useState(""), [sent, setSent] = useState(false);
  const busy = working || disabled;
  const go = (next: Mode) => { setMode(next); setError(""); setSent(false); setPassword(""); };
  const act = async (problem: string, work: () => Promise<unknown>, done = true) => {
    if (busy) return;
    if (problem) { setError(problem); return; }
    setWorking(true); onBusy?.(true); setError("");
    try { await work(); if (done) onDone?.(); }
    catch (e) { setError(errorText(e)); }
    finally { setWorking(false); onBusy?.(false); }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === "signin") void act(signInProblem(email, password), () => loginWithPassword(email, password));
    else if (mode === "register") void act(registerProblem(name, email, password), () => registerWithPassword(name, email, password));
    else void act(resetProblem(email), async () => { await requestPasswordReset(email); setSent(true); }, false);
  };
  const strength = passwordStrength(password);
  const emailField = (
    <label className="field">
      <span>البريد الإلكتروني</span>
      <input
        type="email" inputMode="email" autoComplete="email" dir="ltr" value={email} disabled={busy} maxLength={254}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        onChange={(event) => setEmail(event.target.value)}
      />
    </label>
  );
  const shownError = error || notice;
  return (
    <div className="sign-in-panel" data-mode={mode}>
      <img className="login-logo" src="/brand/seal-512.png" alt={`ختم ${BRAND.name}`} />
      {mode === "signin" && (
        <>
          <p>{intro}</p>
          <form onSubmit={submit} noValidate aria-label="تسجيل الدخول بالبريد وكلمة المرور">
            {emailField}
            <PasswordField label="كلمة المرور" value={password} onChange={setPassword} autoComplete="current-password" disabled={busy} />
            {shownError && <p className="notice" role="alert">{shownError}</p>}
            <button type="submit" className="button gold" disabled={busy}>تسجيل الدخول</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("register")}>إنشاء حساب جديد</button>
            <button type="button" className="link-button" disabled={busy} onClick={() => go("reset")}>نسيت كلمة المرور؟</button>
          </div>
        </>
      )}
      {mode === "register" && (
        <>
          <h3>إنشاء حساب جديد</h3>
          <p className="muted small">بعد إنشاء الحساب نرسل إلى بريدك رابطًا لتأكيده، ولا يُفتح الحساب قبل التأكيد.</p>
          <form onSubmit={submit} noValidate aria-label="إنشاء حساب جديد">
            <label className="field">
              <span>الاسم</span>
              <input value={name} autoComplete="name" maxLength={NAME_MAX} disabled={busy} onChange={(event) => setName(event.target.value)} />
            </label>
            {emailField}
            <PasswordField
              label="كلمة المرور" value={password} onChange={setPassword} autoComplete="new-password" disabled={busy}
              hint={<small className={`password-hint level-${strength.level}`} aria-live="polite">{strength.label || `${displayNumber(PASSWORD_MIN)} أحرف على الأقل`}</small>}
            />
            {shownError && <p className="notice" role="alert">{shownError}</p>}
            <button type="submit" className="button gold" disabled={busy}>إنشاء الحساب</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("signin")}>لديّ حساب: تسجيل الدخول</button>
          </div>
        </>
      )}
      {mode === "reset" && (
        <>
          <h3>نسيت كلمة المرور؟</h3>
          <p className="muted small">اكتب بريدك الإلكتروني، ونرسل إليك رابطًا لتعيين كلمة مرور جديدة.</p>
          <form onSubmit={submit} noValidate aria-label="إعادة تعيين كلمة المرور">
            {emailField}
            {shownError && <p className="notice" role="alert">{shownError}</p>}
            {sent && <p className="notice" role="status">{RESET_SENT_TEXT}</p>}
            <button type="submit" className="button gold" disabled={busy}>{sent ? "إرسال الرابط مرة أخرى" : "إرسال رابط التعيين"}</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("signin")}>الرجوع إلى تسجيل الدخول</button>
          </div>
        </>
      )}
      {mode !== "reset" && (googleSignInAvailable(Capacitor) ?
        <>
          <p className="sign-in-divider" aria-hidden="true"><span>أو</span></p>
          <button type="button" className="button outline" disabled={busy} onClick={() => void act("", login)}>تسجيل الدخول باستخدام Google</button>
        </> : <p className="notice">الدخول بحساب Google غير متاح في هذه النسخة. ادخل بالبريد وكلمة المرور.</p>
      )}
      {mode === "signin" && (
        <>
          {biometric}
          {note && <p className="muted small">{note}</p>}
          {isInAppBrowser(navigator.userAgent, Capacitor.isNativePlatform()) && (
            <p className="notice">إذا لم يعمل الدخول بحساب Google من داخل هذا التطبيق، افتح الرابط في Safari أو Chrome، أو ادخل بالبريد وكلمة المرور.</p>
          )}
          {demoMode && onDemo && (
            <section className="demo-logins" aria-label="دخول تجريبي">
              <p className="eyebrow">عرض تجريبي: ادخل بحساب مصطنع</p>
              {DEMO_ACCOUNTS.map((account) => (
                <button type="button" key={account.sub} className="button outline" disabled={busy} onClick={() => void act("", () => onDemo(account))}>
                  {account.label} · <small>{account.note}</small>
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

/**
 * «أكّد بريدك الإلكتروني»: لمن أنشأ حسابًا للتو أو دخل بحساب لم يؤكَّد بريده. لا شيء من التطبيق يُفتح قبل التأكيد،
 * والخادم والقواعد يرفضان الحساب حتى يتأكد بريده. الرابط يُفتح في المتصفح، ثم يعود صاحبه ويضغط «تحققت من بريدي».
 */
export function VerifyEmailScreen({ email, theme, issue }: { email: string; theme: string; issue?: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [info, setInfo] = useState(""),
    [wait, setWait] = useState(verificationWaitSeconds);
  useEffect(() => {
    const timer = setInterval(() => setWait(verificationWaitSeconds()), 1000);
    return () => clearInterval(timer);
  }, []);
  const act = async (work: () => Promise<unknown>, done = "") => {
    if (busy) return;
    setBusy(true); setError(""); setInfo("");
    try { await work(); setInfo(done); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); setWait(verificationWaitSeconds()); }
  };
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir="rtl">
      <main className="stable-gate" aria-label="تأكيد البريد الإلكتروني">
        <section className="stable-gate-card verify-email">
          <MailCheck className="verify-email-icon" size={56} aria-hidden="true" />
          <h1>أكّد بريدك الإلكتروني</h1>
          <p className="muted">
            أرسلنا رابط التأكيد إلى <bdi dir="ltr" className="verify-email-address">{email}</bdi>. افتح الرابط من بريدك، ثم ارجع إلى هنا واضغط «تحققت من بريدي».
          </p>
          {(error || issue) && <p className="notice" role="alert">{error || issue}</p>}
          {info && <p className="notice" role="status">{info}</p>}
          <button type="button" className="button gold" disabled={busy} onClick={() => void act(confirmEmailVerified)}>تحققت من بريدي</button>
          <button type="button" className="button outline" disabled={busy || wait > 0} onClick={() => void act(resendVerification, "أرسلنا رابط التأكيد من جديد. تفقّد بريدك.")}>
            {wait > 0 ? `إعادة الإرسال بعد ${displayNumber(wait)} ثانية` : "إعادة إرسال رابط التأكيد"}
          </button>
          <p className="muted small">لم يصلك الرابط؟ تفقّد مجلد الرسائل غير المرغوب فيها، وتأكد أن البريد أعلاه مكتوب صحيحًا.</p>
          <button type="button" className="stable-gate-link" disabled={busy} onClick={() => void act(() => logout())}>تسجيل الخروج</button>
        </section>
      </main>
    </div>
  );
}
