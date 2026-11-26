// إسطبلي: شروط وأحكام الإسطبل في الواجهة.
// - TermsConsent: قبل طلب الإيواء أو الحجز أو قبول دعوة المالك. مربع غير مؤشَّر، والنص كاملاً قدّام العين قبل الموافقة.
// - TermsEditor: مدير الإسطبل يكتب النوعين (بنموذج جاهز يعدّله) ويرى سجل الموافقات.
// - TermsPublic: في صفحة الإسطبل العامة.
import { useEffect, useState } from "react";
import { BRAND } from "./brand";
import { errorText } from "./service";
import { stableTerms, saveStableTerms, termsAcceptances, type StableTerms, type TermsAcceptance } from "./layer-service";
import { TERMS_LABEL, TERMS_MAX, type TermsKind } from "../functions/src/layer-text";
import { TERMS_TEMPLATES } from "./terms-templates";
import { displayDate, displayDateTime, displayNumber } from "./format";
import "./terms.css";

export const PLATFORM_NOTE = `هذه شروط الإسطبل نفسه، والاتفاق بينك وبينه مباشرة. ${BRAND.name} منصة وسيطة وليست طرفًا فيه.`;
const AUDIENCE: Record<TermsKind, string> = { boarding: "لملاك الخيل", visit: "للزوار" };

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
    return <p className="notice" role="alert">تعذر تحميل شروط الإسطبل. <button type="button" className="text-link" onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button></p>;
  if (!entry) return <p className="muted small" role="status">جارٍ تحميل شروط الإسطبل…</p>;
  if (!entry.text) return null;
  return (
    <section className="terms-consent" aria-label={TERMS_LABEL[kind]}>
      <b>{TERMS_LABEL[kind]}</b>
      <div className="terms-text" tabIndex={0} dir="auto">{entry.text}</div>
      <p className="muted small">{PLATFORM_NOTE}</p>
      <label className="terms-check">
        <input type="checkbox" checked={checked}
          onChange={(event) => { setChecked(event.target.checked); onChange({ ready: event.target.checked, version: entry.version }); }} />
        <span>قرأت {TERMS_LABEL[kind]} وأوافق عليها</span>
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
    <section className="card" aria-label="الشروط والأحكام">
      <h2>الشروط والأحكام</h2>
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

const ACTION: Record<string, string> = { "request.create": "طلب إيواء", "booking.create": "حجز", "invite.accept": "قبول دعوة" };
export function TermsEditor() {
  const [terms, setTerms] = useState<StableTerms | null>(null), [draft, setDraft] = useState<Record<TermsKind, string>>({ boarding: "", visit: "" });
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [done, setDone] = useState("");
  const [log, setLog] = useState<TermsAcceptance[] | null>(null);
  const load = async () => { const next = await stableTerms(); setTerms(next); setDraft({ boarding: next.boarding.text, visit: next.visit.text }); };
  useEffect(() => { load().catch((e) => setError(errorText(e))); }, []);
  if (!terms) return error ? <p className="notice" role="alert">{error}</p> : <p className="muted" role="status">جارٍ التحميل…</p>;
  const save = async (kind: TermsKind) => {
    if (busy) return;
    setBusy(kind); setError(""); setDone("");
    try {
      const result = await saveStableTerms(kind, draft[kind]);
      await load();
      setDone(!result.changed ? "لا تغيير في النص" : draft[kind].trim() ? `حُفظت ${TERMS_LABEL[kind]} (النسخة ${displayNumber(result.version)}). تُطلب الموافقة عليها من الآن.` : `أُزيلت ${TERMS_LABEL[kind]}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  return (
    <div dir="rtl" className="terms-editor">
      <p className="muted">اكتب شروط إسطبلك مرة واحدة. تظهر في صفحتك العامة، ولا يُرسل طلب إيواء ولا حجز زائر إلا بعد التأشير على «قرأت الشروط وأوافق»، وتُحفظ موافقة كل شخص بتاريخها.</p>
      {(["boarding", "visit"] as const).map((kind) => (
        <section className="card" key={kind} aria-label={TERMS_LABEL[kind]}>
          <h2>{TERMS_LABEL[kind]} <small className="muted">{AUDIENCE[kind]}</small></h2>
          <p className="muted small">
            {terms[kind].text ? `النسخة ${displayNumber(terms[kind].version)} · آخر تعديل ${displayDate(terms[kind].updatedAt.slice(0, 10))}` : "لم تُكتب بعد. بدونها لا تُطلب موافقة."}
          </p>
          <textarea className="terms-input" value={draft[kind]} maxLength={TERMS_MAX} dir="auto" aria-label={TERMS_LABEL[kind]}
            placeholder="اكتب البنود، كل بند في سطر. أو ابدأ من النموذج الجاهز وعدّله."
            onChange={(event) => setDraft({ ...draft, [kind]: event.target.value })} />
          <div className="actions">
            <button type="button" className="button gold" disabled={!!busy || draft[kind].trim() === terms[kind].text} onClick={() => void save(kind)}>{busy === kind ? "جارٍ الحفظ…" : "حفظ"}</button>
            {!draft[kind].trim() && <button type="button" className="button outline" onClick={() => setDraft({ ...draft, [kind]: TERMS_TEMPLATES[kind] })}>ابدأ من النموذج الجاهز</button>}
          </div>
        </section>
      ))}
      {error && <p className="notice" role="alert">{error}</p>}
      {done && <p className="notice" role="status">{done}</p>}
      <p className="notice">
        النموذج الجاهز استرشادي وليس استشارة قانونية. تنبيه مهم: عند تأخر السداد يحق لك نظامًا <b>حبس الخيل</b> حتى تستوفي حقك، لكن <b>بيعه أو التصرف فيه يحتاج إذن الجهة القضائية</b>؛ بند يعطيك التصرف مباشرة قد لا يُعتد به. راجع محاميًا في البنود الحساسة.
      </p>
      <section className="card" aria-label="سجل الموافقات">
        <h2>سجل الموافقات</h2>
        {!log ? (
          <button type="button" className="button outline" onClick={() => void termsAcceptances().then((result) => setLog(result.items)).catch((e) => setError(errorText(e)))}>عرض آخر الموافقات</button>
        ) : log.length ? (
          <ul className="terms-log">
            {log.map((row) => (
              <li key={row.id}>
                <span><b><bdi dir="auto">{row.name || row.email || "حساب"}</bdi></b><small>{ACTION[row.action] || "موافقة"} · {TERMS_LABEL[row.kind as TermsKind] || ""} · النسخة {displayNumber(row.version)}</small></span>
                <small>{displayDateTime(row.acceptedAt)}</small>
              </li>
            ))}
          </ul>
        ) : <p className="muted">لا موافقات بعد.</p>}
      </section>
    </div>
  );
}
