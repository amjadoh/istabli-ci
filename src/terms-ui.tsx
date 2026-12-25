import { direction as interfaceDirection } from "./i18n";
import { windowsSaved } from "./open-windows";
import { termsDraftAfterSave } from "./app-rules";
import { t } from "./i18n";
// إسطبلي: شروط وأحكام الإسطبل في الواجهة.
// - TermsConsent: قبل طلب الإيواء أو الحجز أو قبول دعوة المالك. مربع غير مؤشَّر، والنص كاملاً قدّام العين قبل الموافقة.
// - TermsEditor: مدير الإسطبل يكتب النوعين (بنموذج جاهز يعدّله) ويرى سجل الموافقات.
// - TermsPublic: في صفحة الإسطبل العامة.
import { useEffect, useRef, useState } from "react";
import { BRAND } from "./brand";
import { errorText } from "./service";
import { stableTerms, saveStableTerms, termsAcceptances, type StableTerms, type TermsAcceptance } from "./layer-service";
import { TERMS_MAX, type TermsKind } from "../functions/src/layer-text";
import { termsTemplate } from "./terms-templates";
import { displayDate, displayDateTime, displayNumber } from "./format";
import "./terms.css";

export const PLATFORM_NOTE = t("termsuiText4", {value1: BRAND.name});
const TERMS_LABEL:Record<TermsKind,string>={boarding:t("boardingTerms"),visit:t("visitTerms")};
const AUDIENCE: Record<TermsKind, string> = { boarding: t("forHorseOwners2"), visit: t("forVisitors2") };

/** حالة الموافقة كما يحتاجها النموذج: هل يلزم شيء، وهل وافق، وأي نسخة تُرسل مع الطلب. */
export type Consent = { ready: boolean; version: number };
export const NO_TERMS: Consent = { ready: true, version: 0 };

export function TermsConsent({ stableId, kind, onChange, given }: {
  stableId?: string; kind: TermsKind; onChange: (consent: Consent) => void;
  /** نص جاء جاهزاً من الخادم (معاينة الدعوة): لا يُقرأ شيء هنا. */
  given?: { text: string; version: number };
}) {
  const [entry, setEntry] = useState<StableTerms[TermsKind] | null>(null), [checked, setChecked] = useState(false), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setEntry(null); setChecked(false); setFailed(false);
    // حتى تُقرأ الشروط لا يُرسل شيء: الخادم يرفض الطلب بلا موافقة إن كان للإسطبل شروط.
    onChange({ ready: false, version: 0 });
    if (given) { setEntry({ ...given, updatedAt: "" }); onChange({ ready: false, version: given.version }); return; }
    stableTerms(stableId).then((terms) => {
      if (!alive) return;
      setEntry(terms[kind]);
      onChange(terms[kind].text ? { ready: false, version: terms[kind].version } : NO_TERMS);
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [stableId, kind, attempt, given?.version]);
  if (failed)
    return <p className="notice error" role="alert">{t("unableToLoadTheStableSTerms")} <button type="button" className="text-link" onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</button></p>;
  if (!entry) return <p className="muted small" role="status">{t("loadingStableTerms")}</p>;
  if (!entry.text) return null;
  return (
    <section className="terms-consent" aria-label={TERMS_LABEL[kind]}>
      <b>{TERMS_LABEL[kind]}</b>
      <div className="terms-text" tabIndex={0} dir="auto">{entry.text}</div>
      <p className="muted small">{PLATFORM_NOTE}</p>
      <label className="terms-check">
        <input type="checkbox" checked={checked}
          onChange={(event) => { setChecked(event.target.checked); onChange({ ready: event.target.checked, version: entry.version }); }} />
        <span>{t("iHaveRead")} {TERMS_LABEL[kind]} {t("andAgreeToThem")}</span>
      </label>
    </section>
  );
}

/** في صفحة الإسطبل العامة: النوعان قابلان للطي، ولا يظهر شيء إن لم يكتب الإسطبل شروطاً. */
export function TermsPublic({ stableId }: { stableId: string }) {
  const [terms, setTerms] = useState<StableTerms | null>(null);
  useEffect(() => { let alive = true; stableTerms(stableId).then((next) => { if (alive) setTerms(next); }).catch(() => {}); return () => { alive = false; }; }, [stableId]);
  const kinds = (["boarding", "visit"] as const).filter((kind) => terms?.[kind].text);
  if (!terms || !kinds.length) return null;
  return (
    <section className="card" aria-label={t("termsAndConditions")}>
      <h2>{t("termsAndConditions")}</h2>
      {kinds.map((kind) => (
        <details className="terms-details" key={kind}>
          <summary>{TERMS_LABEL[kind]} <small>{AUDIENCE[kind]}</small></summary>
          <div className="terms-text" dir="auto">{terms[kind].text}</div>
        </details>
      ))}
      <p className="muted small">{PLATFORM_NOTE}</p>
    </section>
  );
}

const ACTION: Record<string, string> = { "request.create": t("boardingRequest"), "booking.create": t("booking"), "invite.accept": t("acceptInvitation") };
export function TermsEditor({ dueTiming = "" }: { dueTiming?: Parameters<typeof termsTemplate>[1] }) {
  const [terms, setTerms] = useState<StableTerms | null>(null), [draft, setDraft] = useState<Record<TermsKind, string>>({ boarding: "", visit: "" });
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [done, setDone] = useState("");
  const [log, setLog] = useState<TermsAcceptance[] | null>(null);
  /** القسم الذي ضُغط حفظه: رسالته تحت زره. فارغ: خطأ التحميل أو السجل. */
  const [savedAt, setSavedAt] = useState<TermsKind | "">("");
  const written = useRef(draft);
  written.current = draft;
  const load = async (saved?: TermsKind) => {
    const next = await stableTerms();
    setTerms(next); setDraft((shown) => saved ? termsDraftAfterSave(shown, next, saved) : { boarding: next.boarding.text, visit: next.visit.text });
    return next;
  };
  useEffect(() => { load().catch((e) => setError(errorText(e))); }, []);
  if (!terms) return error ? <p className="notice error" role="alert">{error}</p> : <p className="muted" role="status">{t("loading")}</p>;
  const save = async (kind: TermsKind) => {
    if (busy) return;
    setBusy(kind); setSavedAt(kind); setError(""); setDone("");
    try {
      const result = await saveStableTerms(kind, draft[kind]);
      const next = await load(kind), other = kind === "boarding" ? "visit" : "boarding";
      // مسودة النوع الآخر لم تُحفظ: إغلاق النافذة ما زال يسأل عنها.
      if (written.current[other].trim() === next[other].text) windowsSaved();
      setDone(!result.changed ? t("textUnchanged") : draft[kind].trim() ? t("termsuiText3", {value1: TERMS_LABEL[kind], value2: displayNumber(result.version)}) : t("termsuiText2", {value1: TERMS_LABEL[kind]}));
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  const outcome = <>{error && <p className="notice error" role="alert">{error}</p>}{done && <p className="notice" role="status">{done}</p>}</>;
  return (
    <div dir={interfaceDirection} className="terms-editor">
      <p className="muted">{t("writeYourStableSTermsOnceFor")}</p>
      {(["boarding", "visit"] as const).map((kind) => (
        <section className="card" key={kind} aria-label={TERMS_LABEL[kind]}>
          <h2>{TERMS_LABEL[kind]} <small className="muted">{AUDIENCE[kind]}</small></h2>
          <p className="muted small">
            {terms[kind].text ? t("termsuiText1", {value1: displayNumber(terms[kind].version), value2: displayDate(terms[kind].updatedAt.slice(0, 10))}) : t("noTermsEnteredAcceptanceIsOptionalUntil")}
          </p>
          <textarea className="terms-input" value={draft[kind]} maxLength={TERMS_MAX} dir="auto" aria-label={TERMS_LABEL[kind]}
            placeholder={t("enterOneClausePerLineOrEdit")}
            onChange={(event) => setDraft({ ...draft, [kind]: event.target.value })} />
          <div className="actions">
            <button type="button" className="button gold" disabled={!!busy || draft[kind].trim() === terms[kind].text} onClick={() => void save(kind)}>{busy === kind ? t("saving") : t("save")}</button>
            {!draft[kind].trim() && <button type="button" className="button outline" onClick={() => setDraft({ ...draft, [kind]: termsTemplate(kind, dueTiming) })}>{t("startFromTemplate")}</button>}
          </div>
          {savedAt === kind && outcome}
        </section>
      ))}
      {!savedAt && outcome}
      <p className="notice">
        {t("theTemplateIsGuidanceSeekLegalAdvice")} <b>{t("retainTheHorse")}</b> {t("untilPaymentBut")} <b>{t("sellingOrOtherwiseDisposingOfItRequires")}</b>{t("aClauseAllowingImmediateDisposalMayBe")}
      </p>
      <section className="card" aria-label={t("acceptanceRecords")}>
        <h2>{t("acceptanceRecords")}</h2>
        {!log ? (
          <button type="button" className="button outline" onClick={() => void termsAcceptances().then((result) => setLog(result.items)).catch((e) => { setSavedAt(""); setDone(""); setError(errorText(e)); })}>{t("viewRecentAcceptances")}</button>
        ) : log.length ? (
          <ul className="terms-log">
            {log.map((row) => (
              <li key={row.id}>
                <span><b><bdi dir="auto">{row.name || row.email || t("account")}</bdi></b><small>{ACTION[row.action] || t("acceptance")} · {TERMS_LABEL[row.kind as TermsKind] || ""} {t("version2")} {displayNumber(row.version)}</small></span>
                <small>{displayDateTime(row.acceptedAt)}</small>
              </li>
            ))}
          </ul>
        ) : <p className="muted">{t("noAcceptancesYet")}</p>}
      </section>
    </div>
  );
}
