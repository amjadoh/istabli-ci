import { DarkHeader } from "./dark-header";
import { LegalLinks } from "./legal-pages";
import { BrandSiteLogo } from "./brand-logo";
import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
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
        <button type="button" className="password-toggle" aria-label={shown ? t("hidePassword") : t("showPassword")} aria-pressed={shown} onClick={() => setShown(!shown)}>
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
export function SignInPanel({ intro, note, registerNote, biometric, disabled = false, notice = "", initialMode = "signin", onDemo, onDone, onBusy }: {
  /** note: ملاحظة وضع الدخول؛ registerNote: ملاحظة وضع «إنشاء حساب جديد» (الجولة ٣٣ الإصلاح: الملاحظة تتبع الوضع الظاهر). */
  intro: string; note?: ReactNode; registerNote?: ReactNode; biometric?: ReactNode; disabled?: boolean; notice?: string;
  /** إسطبلي (الجولة ٣٣، D-02): أزرار إنشاء الإسطبل قبل الدخول تفتح «إنشاء حساب جديد» مباشرة. */
  initialMode?: "signin" | "register";
  onDemo?: (account: DemoAccount) => Promise<unknown>; onDone?: () => void; onBusy?: (busy: boolean) => void;
}) {
  const [mode, setMode] = useState<Mode>(initialMode),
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
      <span>{t("emailAddress")}</span>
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
      {/* إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): الشعار المعتمد الكامل بدل العلامة المقصوصة. */}
      <BrandSiteLogo className="login-logo" alt={t("AppText18", {value1: BRAND.name})} width={76} height={96} theme="dark" />
      {mode !== "reset" && <LegalLinks />}
      {mode === "signin" && (
        <>
          <p>{intro}</p>
          <form onSubmit={submit} noValidate aria-label={t("signInWithEmailAndPassword")}>
            {emailField}
            <PasswordField label={t("password")} value={password} onChange={setPassword} autoComplete="current-password" disabled={busy} />
            {shownError && <p className="notice error" role="alert">{shownError}</p>}
            <button type="submit" className="button gold" disabled={busy}>{t("signIn2")}</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("register")}>{t("createANewAccount")}</button>
            <button type="button" className="link-button" disabled={busy} onClick={() => go("reset")}>{t("forgotPassword")}</button>
          </div>
        </>
      )}
      {mode === "register" && (
        <>
          <h3>{t("createANewAccount")}</h3>
          <p className="muted small">{t("afterYouCreateYourAccountOpenThe")}</p>
          {/* إسطبلي (الجولة ٣٣، D-02): من أزرار إنشاء الإسطبل: «أنشئ حسابك أولًا، ثم أنشئ إسطبلك.» */}
          {registerNote && <p className="muted small sign-in-note">{registerNote}</p>}
          <form onSubmit={submit} noValidate aria-label={t("createANewAccount")}>
            <label className="field">
              <span>{t("name")}</span>
              <input value={name} autoComplete="name" maxLength={NAME_MAX} disabled={busy} onChange={(event) => setName(event.target.value)} />
            </label>
            {emailField}
            <PasswordField
              label={t("password")} value={password} onChange={setPassword} autoComplete="new-password" disabled={busy}
              hint={<small className={`password-hint level-${strength.level}`} aria-live="polite">{strength.label || t("signinuiText2", {value1: displayNumber(PASSWORD_MIN)})}</small>}
            />
            {shownError && <p className="notice error" role="alert">{shownError}</p>}
            <button type="submit" className="button gold" disabled={busy}>{t("createAccount")}</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("signin")}>{t("alreadyHaveAnAccountSignIn")}</button>
          </div>
        </>
      )}
      {mode === "reset" && (
        <>
          <h3>{t("forgotPassword")}</h3>
          <p className="muted small">{t("enterYourEmailAddressToReceiveA")}</p>
          <form onSubmit={submit} noValidate aria-label={t("resetPassword")}>
            {emailField}
            {shownError && <p className="notice error" role="alert">{shownError}</p>}
            {sent && <p className="notice" role="status">{RESET_SENT_TEXT}</p>}
            <button type="submit" className="button gold" disabled={busy}>{sent ? t("sendLinkAgain") : t("sendResetLink")}</button>
          </form>
          <div className="sign-in-links">
            <button type="button" className="link-button" disabled={busy} onClick={() => go("signin")}>{t("backToSignIn")}</button>
          </div>
        </>
      )}
      {mode !== "reset" && (googleSignInAvailable(Capacitor) ?
        <>
          <p className="sign-in-divider" aria-hidden="true"><span>{t("or")}</span></p>
          <button type="button" className="button outline" disabled={busy} onClick={() => void act("", login)}>{t("signInWithGoogle")}</button>
        </> : <p className="notice">{t("googleSignInIsUnavailableInThis")}</p>
      )}
      {mode === "signin" && (
        <>
          {biometric}
          {note && <p className="muted small">{note}</p>}
          {isInAppBrowser(navigator.userAgent, Capacitor.isNativePlatform()) && (
            <p className="notice">{t("ifGoogleSignInFailsInThis")}</p>
          )}
          {demoMode && onDemo && (
            <section className="demo-logins" aria-label={t("demoSignIn")}>
              <p className="eyebrow">{t("demoSignInWithASampleAccount")}</p>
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
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={interfaceDirection}>
      <main className="stable-gate gate-photo" aria-label={t("emailVerification")}>
        <section className="stable-gate-card verify-email">
          <div className="gate-top gate-long">
            <DarkHeader />
            <BrandSiteLogo className="stable-gate-logo" alt={t("AppText18", {value1: BRAND.name})} width={76} height={96} theme="dark" />
            <h1>{t("verifyYourEmailAddress")}</h1>
          </div>
          <MailCheck className="verify-email-icon" size={56} aria-hidden="true" />
          <p className="muted">
            {t("weSentTheVerificationLinkTo")} <bdi dir="ltr" className="verify-email-address">{email}</bdi>{t("openTheLinkInYourEmailReturn")}
          </p>
          {(error || issue) && <p className="notice error" role="alert">{error || issue}</p>}
          {info && <p className="notice" role="status">{info}</p>}
          <button type="button" className="button gold" disabled={busy} onClick={() => void act(confirmEmailVerified)}>{t("iVerifiedMyEmail")}</button>
          <button type="button" className="button outline" disabled={busy || wait > 0} onClick={() => void act(resendVerification, t("weSentANewVerificationLinkCheck"))}>
            {wait > 0 ? t("signinuiText1", {value1: displayNumber(wait)}) : t("resendVerificationLink")}
          </button>
          <p className="muted small">{t("checkYourSpamFolderAndVerifyThe")}</p>
          <button type="button" className="stable-gate-link" disabled={busy} onClick={() => void act(() => logout())}>{t("signOut")}</button>
        </section>
      </main>
    </div>
  );
}
