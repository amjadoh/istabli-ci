import { ReportKindSelect } from "./report-kind";
import { REPORT_KINDS, type ReportKind } from "../functions/src/layer-text";
// إسطبلي (المرحلة ٣): لوحة مشرف المنصة (/platform).
// المشرف يعمل عبر وظيفة خادم واحدة تعيد حقولاً تشغيلية محددة: الاسم والمدينة وتاريخ التسجيل وأعداد إجمالية.
// لا تُقرأ هنا قاعدة البيانات مباشرة، ولا يظهر خيل ولا ملاك ولا حسابات.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BRAND } from "./brand";
import { errorText } from "./service";
import { platformCommand } from "./layer-service";
import { whatsappChatUrl } from "./layer-links";
import { navigate } from "./router";
import { displayDateTime, displayDate, displayNumber } from "./format";
import { Sheet } from "./layers-ui";

type Counts = { stables: number; pages: number; reports: number };
type InboxItem = { id: string; type: string; stableId: string; name: string; city: string; tracking: string; version: number; read: boolean; createdAtMs: number | null };
type StableRow = {
  id: string; name: string; city: string; district: string; createdAt: string; suspended: boolean; suspensionReason: string;
  page: string; pagePending: boolean; badges: string[]; horses: number; members: number;
};
type ReviewRow = { stableId: string; version: number; name: string; city: string; submittedAtMs: number | null };
import {receptionLabel} from "../functions/src/layer-text";
type Shown = { boardingPrice?:number|null; reception?:string; receptionDate?:string; name: string; city: string; district: string; description: string; whatsapp: string; website: string };
type Review = { stableId: string; version: number; content: Shown; logo: string; cover: string; live: (Shown & { version: number }) | null };
type Report = { kind?: ReportKind; id: string; tracking: string; text: string; path: string; email: string; status: string; resolution: string; createdAtMs: number | null };

const PAGE_STATE: Record<string, string> = { draft: "لم تُنشر", pending: "بانتظار المراجعة", published: "منشورة", hidden: "مخفية" };
const EVENT: Record<string, string> = { stable: "إسطبل جديد", page: "صفحة بانتظار المراجعة", report: "بلاغ" };
const TABS = [["inbox", "الوارد"], ["reviews", "المراجعة"], ["stables", "الإسطبلات"], ["reports", "البلاغات"], ["about", "سطر الشفافية"]] as const;
type Tab = (typeof TABS)[number][0];

/** سؤال بسبب مكتوب (رفض، إخفاء، تعليق، ملاحظة حل). */
function ReasonSheet({ title, label, action, close, run }: { title: string; label: string; action: string; close: () => void; run: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return (
    <Sheet title={title} close={() => { if (!busy) close(); }}>
      <label className="field"><span>{label}</span><textarea value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} /></label>
      {error && <p className="notice" role="alert">{error}</p>}
      <button type="button" className="button gold" disabled={busy} onClick={async () => {
        if (reason.trim().length < 3) { setError(`اكتب ${label}`); return; }
        setBusy(true); setError("");
        try { await run(reason.trim()); close(); } catch (e) { setError(errorText(e)); setBusy(false); }
      }}>{busy ? "لحظة…" : action}</button>
    </Sheet>
  );
}
const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="facts">{rows.filter(([, value]) => value !== "" && value != null).map(([label, value]) => <div key={label} style={{ display: "contents" }}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);
const shownRows = (c: Shown): [string, ReactNode][] => [
  ["الاسم", c.name], ["المدينة", c.city], ["الحي", c.district], ["الوصف", c.description], ["سعر الإيواء الشهري",c.boardingPrice!=null?String(c.boardingPrice)+" ر.س":""],["حالة الاستقبال",receptionLabel(c.reception)],["تاريخ الحالة",c.receptionDate || ""],
  ["واتساب", c.whatsapp ? <a href={whatsappChatUrl(c.whatsapp)} target="_blank" rel="noopener noreferrer" dir="ltr">{c.whatsapp}</a> : "غير منشور"],
  ["الموقع", c.website ? <span dir="ltr">{c.website}</span> : ""],
];

// من فتح اللوحة بنجاح يُحفظ له في متصفحه أن يظهر رابط «إدارة المنصة» في حسابه. رابط فقط: الخادم يتحقق في كل طلب.
const knownKey = (uid: string) => "stables.platform." + uid;
export const platformKnown = (uid?: string) => { try { return !!uid && localStorage.getItem(knownKey(uid)) === "1"; } catch { return false; } };
const listeners = new Set<() => void>();
const rememberPlatform = (uid: string, yes: boolean) => {
  try { if (yes) localStorage.setItem(knownKey(uid), "1"); else localStorage.removeItem(knownKey(uid)); } catch {}
  listeners.forEach((fn) => fn());
};
// يسأل الخادم مرة لكل حساب في كل فتح للتطبيق: المشرف يرى رابط «إدارة المنصة» من أول دخول بلا حاجة لفتح /platform يدوياً.
const asked = new Set<string>();
export function usePlatformKnown(uid?: string) {
  const known = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => platformKnown(uid));
  useEffect(() => {
    if (!uid || asked.has(uid)) return;
    asked.add(uid);
    platformCommand<{ admin?: boolean }>("whoami").then((r) => rememberPlatform(uid, r?.admin !== false), (e) => {
      if ((e as { code?: string }).code === "functions/permission-denied") rememberPlatform(uid, false);
      else asked.delete(uid);
    });
  }, [uid]);
  return known;
}

export function PlatformAdmin({ email, uid }: { email: string; uid: string }) {
  const [tab, setTab] = useState<Tab>("inbox");
  const [denied, setDenied] = useState(""), [error, setError] = useState(""), [toast, setToast] = useState("");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [inbox, setInbox] = useState<InboxItem[] | null>(null), [reviews, setReviews] = useState<ReviewRow[] | null>(null);
  const [stables, setStables] = useState<{ items: StableRow[]; more: boolean; before: string } | null>(null);
  const stablesShown = useRef(0);
  stablesShown.current = stables?.items.length || 0;
  const [kindFilter,setKindFilter] = useState<ReportKind | "">("");
  const [reports, setReports] = useState<Report[] | null>(null);
  const visibleReports = reports?.filter(r => !kindFilter || (r.kind || "problem") === kindFilter);
  const [review, setReview] = useState<Review | null>(null);
  const [ask, setAsk] = useState<{ title: string; label: string; action: string; run: (reason: string) => Promise<void> } | null>(null);
  const [about, setAbout] = useState<{ transparency: string; fallback: string } | null>(null), [line, setLine] = useState("");
  const [badgeFor, setBadgeFor] = useState<StableRow | null>(null), [badgeText, setBadgeText] = useState("");
  const [busy, setBusy] = useState(false);

  const guard = async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    setError("");
    try { return await work(); }
    catch (e) {
      if ((e as { code?: string }).code === "functions/permission-denied") { setDenied(errorText(e)); if (uid) rememberPlatform(uid, false); }
      else setError(errorText(e));
      return undefined;
    }
  };
  const loadCounts = () => guard(async () => { setCounts(await platformCommand<Counts>("overview")); if (uid) rememberPlatform(uid, true); });
  const load = (which: Tab) => guard(async () => {
    if (which === "inbox") setInbox((await platformCommand<{ items: InboxItem[] }>("inbox")).items);
    if (which === "reviews") setReviews((await platformCommand<{ items: ReviewRow[] }>("reviews")).items);
    // إسطبلي: بعد إجراء على صف من صفحة لاحقة تُعاد الصفحات المحمّلة كلها (كانت تعود الأولى فيختفي الصف).
    if (which === "stables") {
      const shown = stablesShown.current;
      let page = await platformCommand<{ items: StableRow[]; more: boolean; before: string }>("stables");
      const items = [...page.items];
      while (page.more && items.length < shown) {
        page = await platformCommand<{ items: StableRow[]; more: boolean; before: string }>("stables", { before: page.before });
        items.push(...page.items);
      }
      setStables({ items, more: page.more, before: page.before });
    }
    if (which === "reports") setReports((await platformCommand<{ items: Report[] }>("reports")).items);
    if (which === "about") { const saved = await platformCommand<{ transparency: string; fallback: string }>("about"); setAbout(saved); setLine(saved.transparency); }
  });
  useEffect(() => { void loadCounts(); }, []);
  useEffect(() => { void load(tab); }, [tab]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);
  const done = async (message: string, ...refresh: Tab[]) => { setToast(message); await Promise.all([loadCounts(), ...refresh.map(load)]); };
  const act = async (action: string, data: Record<string, unknown>, message: string, ...refresh: Tab[]) => {
    if (busy) return false;
    setBusy(true);
    try {
      if (await guard(() => platformCommand(action, data)) === undefined) return false;
      await done(message, ...refresh);
      return true;
    }
    finally { setBusy(false); }
  };
  const openReview = (stableId: string) => guard(async () => { setReview(await platformCommand<Review>("review", { stableId })); setTab("reviews"); });

  if (denied)
    return (
      <div className="empty-state">
        <b>{denied}</b>حسابك <bdi dir="ltr">{email}</bdi> ليس حساب مشرف.
        <button type="button" className="button gold" onClick={() => navigate("/")}>الصفحة الرئيسية</button>
      </div>
    );
  return (
    <>
      <p className="eyebrow">{BRAND.name}</p>
      <h1>إدارة المنصة</h1>
      <p className="muted small">تظهر هنا بيانات تشغيلية وأعداد فقط. البيانات الداخلية للإسطبلات لا تُعرض.</p>
      <div className="platform-tabs" role="tablist" aria-label="أقسام لوحة المشرف">
        {TABS.map(([key, label]) => {
          const n = counts ? (key === "inbox" ? counts.stables : key === "reviews" ? counts.pages : key === "reports" ? counts.reports : 0) : 0;
          return <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setReview(null); setTab(key); }}>{label}{n > 0 && <i>{displayNumber(n)}</i>}</button>;
        })}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {toast && <p className="notice" role="status">{toast}</p>}

      {tab === "inbox" && (
        <>
          {counts && (
            <div className="counts" aria-label="عدادات الوارد">
              <button type="button" onClick={() => setTab("stables")}><b>{displayNumber(counts.stables)}</b><small>إسطبلات جديدة</small></button>
              <button type="button" onClick={() => setTab("reviews")}><b>{displayNumber(counts.pages)}</b><small>صفحات للمراجعة</small></button>
              <button type="button" onClick={() => setTab("reports")}><b>{displayNumber(counts.reports)}</b><small>بلاغات جديدة</small></button>
            </div>
          )}
          {inbox === null && <p className="empty-state" role="status">جارٍ التحميل…</p>}
          {inbox && inbox.length === 0 && <p className="empty-state"><b>لا جديد</b>تظهر هنا الإسطبلات الجديدة والصفحات المرسلة للمراجعة والبلاغات.</p>}
          {inbox && inbox.length > 0 && inbox.some((item) => !item.read) && (
            <button type="button" className="button outline" disabled={busy} onClick={() => void act("markRead", { all: true }, "عُلّم الكل مقروءًا", "inbox")}>تعليم الكل مقروءًا</button>
          )}
          {inbox?.map((item) => (
            <section className="card" key={item.id}>
              <div className="spread">
                <h2>{!item.read && <span className="unread-dot" aria-label="جديد" />}{EVENT[item.type] || "حدث"}</h2>
                <span className="muted">{item.createdAtMs ? displayDateTime(new Date(item.createdAtMs).toISOString()) : ""}</span>
              </div>
              <p>{item.type === "report" ? <>رقم المتابعة <bdi dir="ltr">{item.tracking}</bdi></> : <><bdi dir="auto">{item.name}</bdi>{item.city ? ` · ${item.city}` : ""}</>}</p>
              <div className="actions">
                {item.type === "page" && <button type="button" className="button outline" onClick={() => void openReview(item.stableId)}>راجع الصفحة</button>}
                {item.type === "stable" && <button type="button" className="button outline" onClick={() => setTab("stables")}>قائمة الإسطبلات</button>}
                {item.type === "report" && <button type="button" className="button outline" onClick={() => setTab("reports")}>افتح البلاغات</button>}
                {!item.read && <button type="button" className="button outline" disabled={busy} onClick={() => void act("markRead", { eventId: item.id }, "عُلّم مقروءًا", "inbox")}>تمت القراءة</button>}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === "reviews" && !review && (
        <>
          {reviews === null && <p className="empty-state" role="status">جارٍ التحميل…</p>}
          {reviews && reviews.length === 0 && <p className="empty-state"><b>لا صفحات بانتظار المراجعة</b>عندما يرسل مدير إسطبل صفحته تظهر هنا.</p>}
          {reviews?.map((row) => (
            <section className="card" key={row.stableId}>
              <div className="spread"><h2><bdi dir="auto">{row.name}</bdi></h2><span className="pill">نسخة {displayNumber(row.version)}</span></div>
              <p className="muted">{row.city}{row.submittedAtMs ? ` · ${displayDateTime(new Date(row.submittedAtMs).toISOString())}` : ""}</p>
              <button type="button" className="button gold" onClick={() => void openReview(row.stableId)}>راجع الصفحة</button>
            </section>
          ))}
        </>
      )}
      {tab === "reviews" && review && (
        <section className="card" aria-label="مراجعة الصفحة">
          <div className="spread"><h2><bdi dir="auto">{review.content.name}</bdi></h2><span className="pill">نسخة {displayNumber(review.version)}</span></div>
          {review.cover && <img className="cover-preview" src={review.cover} alt="صورة الغلاف المرسلة" />}
          {review.logo && <img className="welcome-seal" src={review.logo} alt="الشعار المرسل" style={{ background: "#fff" }} />}
          <Facts rows={shownRows(review.content)} />
          {review.live && (
            <details>
              <summary>المنشور حاليًا (نسخة {displayNumber(review.live.version)})</summary>
              <Facts rows={shownRows(review.live)} />
            </details>
          )}
          <p className="muted small">الموافقة تنشر هذه النسخة بالذات. إن عدّلها المدير أو سحبها أثناء المراجعة تُرفض العملية.</p>
          <button type="button" className="button gold" disabled={busy} onClick={async () => { await act("decide", { stableId: review.stableId, version: review.version, approve: true }, "نُشرت الصفحة", "reviews"); setReview(null); }}>موافقة ونشر</button>
          <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
            title: "رفض الصفحة", label: "سبب الرفض", action: "رفض مع السبب",
            run: async (reason) => { await platformCommand("decide", { stableId: review.stableId, version: review.version, approve: false, reason }); setReview(null); await done("رُفضت الصفحة ووصل السبب للمدير", "reviews"); },
          })}>رفض مع سبب</button>
          <button type="button" className="text-link" onClick={() => setReview(null)}>رجوع للقائمة</button>
        </section>
      )}

      {tab === "stables" && (
        <>
          {stables === null && <p className="empty-state" role="status">جارٍ التحميل…</p>}
          {stables && stables.items.length === 0 && <p className="empty-state"><b>لا إسطبلات مسجلة بعد</b>أول إسطبل يُسجَّل يظهر هنا.</p>}
          {stables?.items.map((row) => (
            <section className="card" key={row.id} data-stable={row.id}>
              <div className="spread">
                <h2><bdi dir="auto">{row.name}</bdi></h2>
                <span className={`pill ${row.suspended ? "red" : ""}`}>{row.suspended ? "معلّق" : PAGE_STATE[row.page] || PAGE_STATE.draft}</span>
              </div>
              <Facts rows={[
                ["المدينة", [row.city, row.district].filter(Boolean).join(" · ")],
                ["تاريخ التسجيل", row.createdAt ? displayDate(row.createdAt) : ""],
                ["الخيل", displayNumber(row.horses)], ["الأعضاء", displayNumber(row.members)],
                ["طلب تعديل", row.pagePending && row.page !== "pending" ? "بانتظار المراجعة" : ""],
                ["سبب التعليق", row.suspended ? row.suspensionReason : ""],
              ]} />
              {row.badges.length > 0 && <div className="badges">{row.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</div>}
              <div className="actions">
                {row.page === "published" && <button type="button" className="button outline" onClick={() => navigate(`/s/${row.id}`)}>الصفحة العامة</button>}
                {row.page === "published" && <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
                  title: `إخفاء صفحة ${row.name}`, label: "سبب الإخفاء", action: "إخفاء الصفحة",
                  run: async (reason) => { await platformCommand("hide", { stableId: row.id, reason }); await done("أُخفيت الصفحة", "stables"); },
                })}>إخفاء الصفحة</button>}
                <button type="button" className="button outline" onClick={() => { setBadgeFor(row); setBadgeText(row.badges.join("، ")); }}>الشارات</button>
                {row.suspended ? (
                  <button type="button" className="button outline" disabled={busy} onClick={() => void act("restore", { stableId: row.id }, "أُرجع الإسطبل", "stables")}>إرجاع الإسطبل</button>
                ) : (
                  <button type="button" className="button danger" disabled={busy} onClick={() => setAsk({
                    title: `تعليق ${row.name}`, label: "سبب التعليق", action: "تعليق الإسطبل",
                    run: async (reason) => { await platformCommand("suspend", { stableId: row.id, reason }); await done("عُلّق الإسطبل: توقفت صفحته ودعواته وانضمام الزوار", "stables"); },
                  })}>تعليق الإسطبل</button>
                )}
              </div>
            </section>
          ))}
          {stables?.more && (
            <button type="button" className="button outline" disabled={busy} onClick={() => void guard(async () => {
              const page = await platformCommand<{ items: StableRow[]; more: boolean; before: string }>("stables", { before: stables.before });
              setStables({ items: [...stables.items, ...page.items], more: page.more, before: page.before });
            })}>عرض المزيد</button>
          )}
        </>
      )}

      {tab === "reports" && (
        <>
          <ReportKindSelect filter value={kindFilter} onChange={setKindFilter}/>
          {reports === null && <p className="empty-state" role="status">جارٍ التحميل…</p>}
          {visibleReports?.length === 0 && <p className="empty-state"><b>لا بلاغات</b>لا توجد بلاغات معروضة لهذا الاختيار.</p>}
          {visibleReports?.map((report) => (
            <section className="card" key={report.id}>
              <div className="spread">
                <h2 dir="ltr">{report.tracking}</h2>
                <span className={`pill ${report.status === "new" ? "red" : ""}`}>{report.status === "new" ? "جديد" : "حُلّ"}</span>
              </div>
              <small>{REPORT_KINDS[report.kind || "problem"]}</small><p className="public-description">{report.text}</p>
              <Facts rows={[
                ["من", <bdi dir="ltr">{report.email}</bdi>], ["الصفحة", report.path ? <bdi dir="ltr">{report.path}</bdi> : ""],
                ["التاريخ", report.createdAtMs ? displayDateTime(new Date(report.createdAtMs).toISOString()) : ""], ["ملاحظة الحل", report.resolution],
              ]} />
              {report.status === "new" && <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
                title: `حل البلاغ ${report.tracking}`, label: "ملاحظة الحل", action: "تم الحل",
                run: async (resolution) => { await platformCommand("resolveReport", { reportId: report.id, resolution }); await done("أُقفل البلاغ", "reports"); },
              })}>تم الحل</button>}
            </section>
          ))}
        </>
      )}

      {tab === "about" && (
        <section className="card" aria-label="سطر الشفافية">
          <h2>سطر الشفافية</h2>
          <p className="muted small">يظهر في صفحة «عن {BRAND.name}». إن تركته فارغًا يظهر النص الافتراضي.</p>
          <label className="field"><span>النص</span>
            <textarea value={line} maxLength={400} placeholder={about?.fallback || ""} onChange={(event) => setLine(event.target.value)} /></label>
          <button type="button" className="button gold" disabled={busy || !about} onClick={() => void act("about", { transparency: line.trim() }, "حُفظ سطر الشفافية", "about")}>حفظ</button>
          <button type="button" className="text-link" onClick={() => navigate("/about")}>افتح صفحة «عن {BRAND.name}»</button>
        </section>
      )}

      {ask && <ReasonSheet {...ask} close={() => setAsk(null)} />}
      {badgeFor && (
        <Sheet title={`شارات ${badgeFor.name}`} close={() => setBadgeFor(null)}>
          <p className="muted">نص تعريفي قصير يظهر على صفحة الإسطبل، مثل «شريك التجربة». لا يؤثر في الترتيب. حتى ثلاث شارات، افصل بينها بفاصلة.</p>
          <label className="field"><span>الشارات</span><input value={badgeText} maxLength={90} onChange={(event) => setBadgeText(event.target.value)} /></label>
          {error && <p className="notice" role="alert">{error}</p>}
          <button type="button" className="button gold" disabled={busy} onClick={async () => {
            // إسطبلي: الورقة تبقى مفتوحة بنصها إن رُفض الحفظ (كانت تُغلق ويضيع النص).
            if (await act("badges", { stableId: badgeFor.id, badges: badgeText.split(/[،,]/).map((x) => x.trim()).filter(Boolean) }, "حُفظت الشارات", "stables")) setBadgeFor(null);
          }}>حفظ الشارات</button>
        </Sheet>
      )}
    </>
  );
}
