import { t } from "./i18n";
import { ReportKindSelect, reportKindLabel } from "./report-kind";
import { BADGES_VISIBLE, type ReportKind } from "../functions/src/layer-text";
// إسطبلي (المرحلة ٣): لوحة مشرف المنصة (/platform).
// المشرف يعمل عبر وظيفة خادم واحدة تعيد حقولاً تشغيلية محددة: الاسم والمدينة وتاريخ التسجيل وأعداد إجمالية.
// لا تُقرأ هنا قاعدة البيانات مباشرة، ولا يظهر خيل ولا ملاك ولا حسابات.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BRAND } from "./brand";
import { errorText } from "./service";
import { platformCommand, platformControls, savePlatformControls } from "./layer-service";
import { MemberControls, type ControlsSource } from "./member-controls";
import { whatsappChatUrl } from "./layer-links";
import { navigate } from "./router";
import { displayAmount, displayDateTime, displayDate, displayNumber } from "./format";
import { PLATFORM_ACCOUNT, Sheet } from "./layers-ui";
import { LanguageChoice } from "./i18n/language-choice";

type Counts = { stables: number; published?: number; pages: number; reports: number };
type InboxItem = { pending?: boolean; published?: boolean; change?: "new" | "edit"; id: string; type: string; stableId: string; name: string; city: string; tracking: string; version: number; read: boolean; createdAtMs: number | null };
type StableRow = {
  id: string; name: string; city: string; district: string; createdAt: string; suspended: boolean; suspensionReason: string;
  page: string; pagePending: boolean; badges: string[]; horses: number; members: number;
};
type ReviewRow = { stableId: string; version: number; name: string; city: string; submittedAtMs: number | null };
import {receptionLabel} from "../functions/src/layer-text";
type Shown = { boardingPrice?:number|null; reception?:string; receptionDate?:string; name: string; city: string; district: string; description: string; mapUrl?: string; whatsapp: string; website: string };
type Review = { stableId: string; version: number; content: Shown; logo: string; cover: string; live: (Shown & { version: number }) | null };
type Report = { kind?: ReportKind; id: string; tracking: string; text: string; path: string; email: string; status: string; resolution: string; createdAtMs: number | null };

const PAGE_STATE: Record<string, string> = { draft: t("unpublished2"), pending: t("awaitingReview"), published: t("published"), hidden: t("hidden") };
const EVENT: Record<string, string> = { stable: t("newStable"), page: t("pageAwaitingReview"), report: t("report2") };
const TABS = [["inbox", t("inbox")], ["reviews", t("review")], ["stables", t("stables")], ["controls", t("mcTitle")], ["reports", t("reports2")], ["about", t("transparencyStatement")]] as const;
type Tab = (typeof TABS)[number][0];
const platformControlsSource: ControlsSource = { load: platformControls, save: savePlatformControls };

/** سؤال بسبب مكتوب (رفض، إخفاء، تعليق، ملاحظة حل). */
function ReasonSheet({ title, label, action, close, run }: { title: string; label: string; action: string; close: () => void; run: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return (
    <Sheet title={title} close={() => { if (!busy) close(); }}>
      <label className="field"><span>{label}</span><textarea value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} /></label>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button type="button" className="button gold" disabled={busy} onClick={async () => {
        if (reason.trim().length < 3) { setError(t("platformuiText5", {value1: label})); return; }
        setBusy(true); setError("");
        try { await run(reason.trim()); close(); } catch (e) { setError(errorText(e)); setBusy(false); }
      }}>{busy ? t("oneMoment") : action}</button>
    </Sheet>
  );
}
const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="facts">{rows.filter(([, value]) => value !== "" && value != null).map(([label, value]) => <div key={label} style={{ display: "contents" }}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);
const shownRows = (c: Shown): [string, ReactNode][] => [
  [t("name"), c.name], [t("city"), c.city], [t("district"), c.district], [t("description"), c.description], [t("monthlyBoardingPrice"),c.boardingPrice!=null? displayAmount(c.boardingPrice)+t("sar2"):""],[t("boardingAvailability"),receptionLabel(c.reception)],[t("statusDate"),c.receptionDate ? displayDate(c.receptionDate) : ""],
  [t("whatsapp"), c.whatsapp ? <a href={whatsappChatUrl(c.whatsapp)} target="_blank" rel="noopener noreferrer" dir="ltr">{c.whatsapp}</a> : t("unpublished")],
  [t("viewOnMap"), c.mapUrl ? <a href={c.mapUrl} target="_blank" rel="noopener noreferrer" dir="ltr">{c.mapUrl}</a> : ""],
  [t("stableWebsite"), c.website ? <span dir="ltr">{c.website}</span> : ""],
];

export function usePlatformKnown(uid?: string, attempt = 0) {
  const [result, setResult] = useState<{ uid: string; admin: boolean | "error" } | null>(null);
  useEffect(() => {
    let current = true;
    setResult(null);
    if (uid) void platformCommand<{ admin: boolean }>("whoami").then(
      result => { if (current) setResult({ uid, admin: result.admin === true }); },
      () => { if (current) setResult({ uid, admin: "error" }); },
    );
    return () => { current = false; };
  }, [uid, attempt]);
  return uid && result?.uid === uid ? result.admin : uid ? null : false;
}

export function PlatformAdmin({ email, uid, onStables, onLogout }: { email: string; uid: string; onStables?: () => void; onLogout?: () => void }) {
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
      if ((e as { code?: string }).code === "functions/permission-denied") { setDenied(errorText(e)); }
      else setError(errorText(e));
      return undefined;
    }
  };
  const loadCounts = () => guard(async () => { setCounts(await platformCommand<Counts>("overview")); });
  const load = (which: Tab) => guard(async () => {
    if (which === "inbox") setInbox((await platformCommand<{ items: InboxItem[] }>("inbox")).items);
    if (which === "reviews") setReviews((await platformCommand<{ items: ReviewRow[] }>("reviews")).items);
    // إسطبلي: بعد إجراء على صف من صفحة لاحقة تُعاد الصفحات المحمّلة كلها (كانت تعود الأولى فيختفي الصف).
    if (which === "stables" || which === "controls") {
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
  useEffect(() => { if (uid) void loadCounts(); }, [uid]);
  useEffect(() => { if (uid) void load(tab); }, [tab, uid]);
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
      <><div className="section-heading"><div><h1 className="is-long">{denied}</h1></div></div><div className="empty-state">
        {t("yourAccount")} <bdi dir="ltr">{email}</bdi> {t("doesNotHavePlatformAccess")}
        <button type="button" className="button gold" onClick={() => navigate("/")}>{t("homePage")}</button>
      </div></>
    );
  return (
    <>
      <div className="section-heading"><div>
        <p className="eyebrow"><bdi dir="auto">{BRAND.name}</bdi></p>
        <h1 className="is-long">{t("platformAdministration")}</h1>
      </div></div>
      {onStables && <button type="button" className="button outline" onClick={onStables}>{t("myStables")}</button>}
      <p className="muted small">{t("thisPageShowsOperationalInformationAndCounts")}</p>
      <div className="platform-tabs" role="tablist" aria-label={t("platformSections")}>
        {TABS.map(([key, label]) => {
          const n = counts ? (key === "inbox" ? counts.stables + (counts.published || 0) : key === "reviews" ? counts.pages : key === "reports" ? counts.reports : 0) : 0;
          return <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setReview(null); setTab(key); }}>{label}{n > 0 && <i>{displayNumber(n)}</i>}</button>;
        })}
      </div>
      {error && <div className="notice error" role="alert">{error} <button className="button outline" onClick={() => { void loadCounts(); void load(tab); }}>{t("retry")}</button></div>}
      {toast && <p className="notice" role="status">{toast}</p>}

      {tab === "inbox" && (
        <>
          {counts && (
            <div className="counts" aria-label={t("inboxCounts")}>
              <button type="button" onClick={() => setTab("stables")}><b>{displayNumber(counts.stables)}</b><small>{t("newStables")}</small></button>
              <button type="button" onClick={() => setTab("reviews")}><b>{displayNumber(counts.pages)}</b><small>{t("pagesForReview")}</small></button>
              <button type="button" onClick={() => setTab("reports")}><b>{displayNumber(counts.reports)}</b><small>{t("newReports")}</small></button>
            </div>
          )}
          {inbox === null && !error && <p className="empty-state" role="status">{t("loading")}</p>}
          {inbox && inbox.length === 0 && <p className="empty-state"><b>{t("nothingNew")}</b>{t("newStablesSubmittedPagesAndReportsAppear")}</p>}
          {inbox && inbox.length > 0 && inbox.some((item) => !item.read) && (
            <button type="button" className="button outline" disabled={busy} onClick={() => void act("markRead", { all: true }, t("allMarkedAsRead"), "inbox")}>{t("markAllAsRead")}</button>
          )}
          {inbox?.map((item) => (
            <section className="card" key={item.id}>
              <div className="spread">
                <h2>{!item.read && <span className="unread-dot" aria-label={t("new")} />}{item.published ? t(item.change === "new" ? "newPagePublished" : "publishedPageEdited") : EVENT[item.type] || t("event")}</h2>
                <span className="muted">{item.createdAtMs ? displayDateTime(new Date(item.createdAtMs).toISOString()) : ""}</span>
              </div>
              <p>{item.type === "report" ? <>{t("trackingNumber")} <bdi dir="ltr">{item.tracking}</bdi></> : <><bdi dir="auto">{item.name}</bdi>{item.city ? ` · ${item.city}` : ""}</>}</p>
              <div className="actions wrap">
                {/* إسطبلي (D-127): الطلب الذي رُوجع بلا زر مراجعة (كان الضغط عليه يعطي خطأ). */}
                {/* إسطبلي (D-128): صفحة نُشرت مباشرة: يفتحها كما يراها الناس، أو يخفيها بسبب (P-078). */}
                {item.type === "page" && item.published && <><button type="button" className="button outline" onClick={() => navigate(`/s/${item.stableId}`)}>{t("openPublicPage")}</button>
                  <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
                    title: t("platformuiText4", {value1: item.name}), label: t("reasonForHiding"), action: t("hidePage"),
                    run: async (reason) => { await platformCommand("hide", { stableId: item.stableId, reason }); await done(t("pageHidden"), "inbox"); },
                  })}>{t("hidePage")}</button></>}
                {item.type === "page" && !item.published && (item.pending === false ? <span className="muted small">{t("reviewDone")}</span> : <button type="button" className="button outline" onClick={() => void openReview(item.stableId)}>{t("reviewPage2")}</button>)}
                {item.type === "stable" && <button type="button" className="button outline" onClick={() => setTab("stables")}>{t("stableList")}</button>}
                {item.type === "report" && <button type="button" className="button outline" onClick={() => setTab("reports")}>{t("openReports")}</button>}
                {!item.read && <button type="button" className="button outline" disabled={busy} onClick={() => void act("markRead", { eventId: item.id }, t("markedAsRead"), "inbox")}>{t("read")}</button>}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === "reviews" && !review && (
        <>
          {reviews === null && !error && <p className="empty-state" role="status">{t("loading")}</p>}
          {reviews && reviews.length === 0 && <p className="empty-state"><b>{t("noPagesAwaitingReview")}</b>{t("pagesAppearHereWhenAStableSubmits")}</p>}
          {reviews?.map((row) => (
            <section className="card" key={row.stableId}>
              <div className="spread"><h2><bdi dir="auto">{row.name}</bdi></h2><span className="pill">{t("version")} {displayNumber(row.version)}</span></div>
              <p className="muted">{row.city}{row.submittedAtMs ? ` · ${displayDateTime(new Date(row.submittedAtMs).toISOString())}` : ""}</p>
              <button type="button" className="button gold" onClick={() => void openReview(row.stableId)}>{t("reviewPage2")}</button>
            </section>
          ))}
        </>
      )}
      {tab === "reviews" && review && (
        <section className="card" aria-label={t("reviewPage")}>
          <div className="spread"><h2><bdi dir="auto">{review.content.name}</bdi></h2><span className="pill">{t("version")} {displayNumber(review.version)}</span></div>
          {review.cover && <img className="cover-preview" src={review.cover} alt={t("submittedCoverImage")} />}
          {review.logo && <img className="welcome-seal" src={review.logo} alt={t("submittedLogo")} style={{ background: "#fff" }} />}
          <Facts rows={shownRows(review.content)} />
          {review.live && (
            <details>
              <summary>{t("currentlyPublishedVersion")} {displayNumber(review.live.version)})</summary>
              <Facts rows={shownRows(review.live)} />
            </details>
          )}
          <p className="muted small">{t("approvalPublishesThisSpecificVersionIfThe")}</p>
          <button type="button" className="button gold" disabled={busy} onClick={async () => { await act("decide", { stableId: review.stableId, version: review.version, approve: true }, t("pagePublished"), "reviews"); setReview(null); }}>{t("approveAndPublish")}</button>
          <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
            title: t("declinePage"), label: t("reasonForDeclining"), action: t("declineWithReason2"),
            run: async (reason) => { await platformCommand("decide", { stableId: review.stableId, version: review.version, approve: false, reason }); setReview(null); await done(t("pageDeclinedTheStableOwnerReceivedThe"), "reviews"); },
          })}>{t("declineWithReason")}</button>
          <button type="button" className="text-link" onClick={() => setReview(null)}>{t("backToList")}</button>
        </section>
      )}

      {tab === "stables" && (
        <>
          {stables === null && !error && <p className="empty-state" role="status">{t("loading")}</p>}
          {stables && stables.items.length === 0 && <p className="empty-state"><b>{t("noRegisteredStablesYet")}</b>{t("theFirstRegisteredStableWillAppearHere")}</p>}
          {stables?.items.map((row) => (
            <section className="card" key={row.id} data-stable={row.id}>
              <div className="spread">
                <h2><bdi dir="auto">{row.name}</bdi></h2>
                <span className={`pill ${row.suspended ? "red" : ""}`}>{row.suspended ? t("suspended") : PAGE_STATE[row.page] || PAGE_STATE.draft}</span>
              </div>
              <Facts rows={[
                [t("city"), [row.city, row.district].filter(Boolean).join(" · ")],
                [t("registrationDate"), row.createdAt ? displayDate(row.createdAt) : ""],
                [t("horses"), displayNumber(row.horses)], [t("members"), displayNumber(row.members)],
                [t("changeRequest"), row.pagePending && row.page !== "pending" ? t("awaitingReview") : ""],
                [t("reasonForSuspension"), row.suspended ? row.suspensionReason : ""],
              ]} />
              {BADGES_VISIBLE && row.badges.length > 0 && <div className="badges">{row.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</div>}
              {/* إسطبلي (الجولة ٣٣، V-18): الأزرار تلتف أزرارًا كاملة على الجوال (كانت تنكسر حرفًا حرفًا).
                  إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): platform-stable-actions: عمود تحت 360px وزران في الصف فوقه. */}
              <div className="actions wrap platform-stable-actions">
                {row.page === "published" && <button type="button" className="button outline" onClick={() => navigate(`/s/${row.id}`)}>{t("publicPage")}</button>}
                {row.page === "published" && <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
                  title: t("platformuiText4", {value1: row.name}), label: t("reasonForHiding"), action: t("hidePage"),
                  run: async (reason) => { await platformCommand("hide", { stableId: row.id, reason }); await done(t("pageHidden"), "stables"); },
                })}>{t("hidePage")}</button>}
                {BADGES_VISIBLE && <button type="button" className="button outline" onClick={() => { setBadgeFor(row); setBadgeText(row.badges.join(t("label"))); }}>{t("badges")}</button>}
                {row.suspended ? (
                  <button type="button" className="button outline" disabled={busy} onClick={() => void act("restore", { stableId: row.id }, t("stableRestored"), "stables")}>{t("restoreStable")}</button>
                ) : (
                  <button type="button" className="button danger" disabled={busy} onClick={() => setAsk({
                    title: t("platformuiText3", {value1: row.name}), label: t("reasonForSuspension"), action: t("suspendStable"),
                    run: async (reason) => { await platformCommand("suspend", { stableId: row.id, reason }); await done(t("stableSuspendedItsPageInvitationsAndVisitor"), "stables"); },
                  })}>{t("suspendStable")}</button>
                )}
              </div>
            </section>
          ))}
          {stables?.more && (
            <button type="button" className="button outline" disabled={busy} onClick={() => void guard(async () => {
              const page = await platformCommand<{ items: StableRow[]; more: boolean; before: string }>("stables", { before: stables.before });
              setStables({ items: [...stables.items, ...page.items], more: page.more, before: page.before });
            })}>{t("showMore")}</button>
          )}
        </>
      )}

      {tab === "controls" && <MemberControls heading={false} viewer="platform" source={platformControlsSource}
        stables={(stables?.items || []).map((row) => ({ id: row.id, name: row.name }))} />}
      {tab === "reports" && (
        <>
          <ReportKindSelect filter value={kindFilter} onChange={setKindFilter}/>
          {reports === null && !error && <p className="empty-state" role="status">{t("loading")}</p>}
          {visibleReports?.length === 0 && <p className="empty-state"><b>{t("noReports")}</b>{t("noReportsForThisSelection")}</p>}
          {visibleReports?.map((report) => (
            <section className="card" key={report.id}>
              <div className="spread">
                <h2 dir="ltr">{report.tracking}</h2>
                <span className={`pill ${report.status === "new" ? "red" : ""}`}>{report.status === "new" ? t("new") : t("resolved2")}</span>
              </div>
              <small>{reportKindLabel(report.kind)}</small><p className="public-description"><bdi dir="auto">{report.text}</bdi></p>
              <Facts rows={[
                [t("from2"), <bdi dir="ltr">{report.email}</bdi>], [t("page"), report.path ? <bdi dir="ltr">{report.path}</bdi> : ""],
                [t("date"), report.createdAtMs ? displayDateTime(new Date(report.createdAtMs).toISOString()) : ""], [t("resolutionNote2"), report.resolution],
              ]} />
              {report.status === "new" && <button type="button" className="button outline" disabled={busy} onClick={() => setAsk({
                title: t("platformuiText2", {value1: report.tracking}), label: t("resolutionNote2"), action: t("resolved"),
                run: async (resolution) => { await platformCommand("resolveReport", { reportId: report.id, resolution }); await done(t("reportClosed"), "reports"); },
              })}>{t("resolved")}</button>}
            </section>
          ))}
        </>
      )}

      {tab === "about" && (
        <section className="card" aria-label={t("transparencyStatement")}>
          <h2>{t("transparencyStatement")}</h2>
          <p className="muted small">{t("shownOnTheAbout")} <bdi dir="auto">{BRAND.name}</bdi>{t("pageLeaveBlankToUseTheDefault")}</p>
          <label className="field"><span>{t("text")}</span>
            <textarea value={line} maxLength={400} placeholder={about?.fallback || ""} onChange={(event) => setLine(event.target.value)} /></label>
          <button type="button" className="button gold" disabled={busy || !about} onClick={() => void act("about", { transparency: line.trim() }, t("transparencyStatementSaved"), "about")}>{t("save")}</button>
          <button type="button" className="text-link" onClick={() => navigate("/about")}>{t("aboutPageLink", {brand: BRAND.name})}</button>
        </section>
      )}

      {/* إسطبلي (العطل 11، ٢٢ ديسمبر): حساب المشرف في صفحته: مشرف بلا إسطبل يعيده «حسابي» إلى هنا، ولم يكن في الصفحة تسجيل خروج ولا لغة. */}
      <section className="card" id={PLATFORM_ACCOUNT} aria-label={t("myAccount")}>
        <h2>{t("myAccount")}</h2>
        <p className="muted small">{t("platformAccountHint")} <bdi dir="ltr">{email}</bdi></p>
        <div className="svc-acts"><LanguageChoice />
          {onLogout && <button type="button" className="button outline" onClick={onLogout}>{t("signOut")}</button>}</div>
        <a className="danger-text" href="/delete-account">{t("deleteAccount")}</a>
      </section>

      {ask && <ReasonSheet {...ask} close={() => setAsk(null)} />}
      {badgeFor && (
        <Sheet title={t("platformuiText1", {value1: badgeFor.name})} close={() => setBadgeFor(null)}>
          <p className="muted">{t("shortLabelsForTheStableSPage")}</p>
          <label className="field"><span>{t("badges")}</span><input value={badgeText} maxLength={90} onChange={(event) => setBadgeText(event.target.value)} /></label>
          {error && <p className="notice error" role="alert">{error}</p>}
          <button type="button" className="button gold" disabled={busy} onClick={async () => {
            // إسطبلي: الورقة تبقى مفتوحة بنصها إن رُفض الحفظ (كانت تُغلق ويضيع النص).
            if (await act("badges", { stableId: badgeFor.id, badges: badgeText.split(/[،,]/).map((x) => x.trim()).filter(Boolean) }, t("badgesSaved"), "stables")) setBadgeFor(null);
          }}>{t("saveBadges")}</button>
        </Sheet>
      )}
    </>
  );
}
