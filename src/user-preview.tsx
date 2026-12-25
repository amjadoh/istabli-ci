import { countPhrase } from "./format";
import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
/**
 * مؤقت: تبديل المستخدم لمدير الإسطبل (طلب أمجد 2026-11-09) — يُحذف بعد التجربة.
 * The manager sees the app exactly as an owner or a visitor would, built from
 * data the manager already holds and filtered by the same visibleState the
 * portals use. Nothing changes on the server; every write is refused locally.
 * To remove: delete this file, scripts/user-preview-check.cjs and its CI step,
 * tests/user-preview.test.ts, and the lines marked «مؤقت: تبديل المستخدم» in App.tsx.
 */
import { visibleState, type Actor, type Row, type State } from "../functions/src/domain";

// إسطبلي (أمر أمجد ٥ ديسمبر): «تبديل المستخدم المؤقت يبقا فقط للقراءة ابدل بين المستخدمين اللي موجودين لما ادخل انا كمدير منصة».
// مُفعَّل لمشرف المنصة وحده (canPreview)، وكل كتابة مرفوضة أثناء العرض. كان مطفأً منذ ٢٨ نوفمبر (b4280d5).
export const USER_PREVIEW_ENABLED = true;
export const PREVIEW_BLOCKED = t("demoPreviewNoActionWasPerformed");
export type PreviewTarget =
  | { kind: "owner"; ownerId: string; name: string }
  | { kind: "visitor"; visitorId: string; name: string };

/** إسطبلي: لمشرف المنصة وحده (بطلب أمجد)، وهو مدير في الإسطبل المفتوح. عرض فقط: لا يُنفَّذ شيء أثناء التبديل. */
export const canPreview = (a: Actor | null | undefined, platformAdmin = false) =>
  USER_PREVIEW_ENABLED && platformAdmin && !!a && a.role === "admin" && !a.disabled;

/** The actor the portal would see; never the manager's identity or role. */
export function previewActor(real: Actor, t: PreviewTarget): Actor {
  return t.kind === "owner"
    ? { uid: "preview_owner_" + t.ownerId, role: "owner", displayName: t.name, ownerRecordId: t.ownerId, dataReady: real.dataReady }
    : { uid: t.visitorId, role: "visitor", displayName: t.name, dataReady: real.dataReady };
}
export function previewState(full: State, real: Actor, t: PreviewTarget) {
  const actor = previewActor(real, t);
  return { actor, state: visibleState(full, actor) };
}
/** Owners from the owners register, plus legacy accounts that own horses directly. */
export function previewOwners(s: State) {
  const count = (id: string) => s.horses.filter((h) => h.ownerId === id && h.status !== "archived").length;
  const rows = s.owners.map((o) => ({ ownerId: o.id, name: o.displayName || t("horseOwner3"), horses: count(o.id) }));
  for (const h of s.horses)
    if (h.ownerId && !rows.some((r) => r.ownerId === h.ownerId))
      rows.push({ ownerId: h.ownerId, name: h.ownerName || t("horseOwner3"), horses: count(h.ownerId) });
  return rows.sort((a, b) => b.horses - a.horses || a.name.localeCompare(b.name, "ar"));
}
export const previewVisitors = (s: State) =>
  (s.visitorAccounts || []).map((v: Row) => ({ visitorId: v.visitorId || v.id, name: v.displayName || t("visitor2") }));

export function PreviewSwitcher({ state, current, onPick, onBack, role }: {
  /** نوع عضوية صاحب الحساب نفسه (نائب مالك الإسطبل يرى اسمه لا «مالك الإسطبل»). */
  role: string; state: State; current: PreviewTarget | null; onPick: (t: PreviewTarget) => void; onBack: () => void;
}) {
  const owners = previewOwners(state), visitors = previewVisitors(state);
  return (
    <div dir={interfaceDirection} className="preview-switcher">
      <p className="muted small">{t("viewOnlyActionsAreDisabledDuringThis")}</p>
      <button type="button" className="list-link" onClick={onBack}><span>{t("myAccountAs", { type: role })}</span>{!current && <b className="pill">{t("current")}</b>}</button>
      <h3>{t("owners2")}</h3>
      {owners.length ? owners.map((o) => (
        <button type="button" key={o.ownerId} data-owner={o.ownerId} className="list-link" onClick={() => onPick({ kind: "owner", ownerId: o.ownerId, name: o.name })}>
          <span><bdi dir="auto">{o.name}</bdi></span><small>{countPhrase(o.horses, "horse")}</small>
          {current?.kind === "owner" && current.ownerId === o.ownerId && <b className="pill">{t("current")}</b>}
        </button>
      )) : <p className="muted small">{t("noRegisteredOwners")}</p>}
      <h3>{t("visitors2")}</h3>
      <button type="button" className="list-link" onClick={() => onPick({ kind: "visitor", visitorId: "preview_new_visitor", name: t("newVisitor") })}>
        <span>{t("newVisitor")}</span>{current?.kind === "visitor" && current.visitorId === "preview_new_visitor" && <b className="pill">{t("current")}</b>}
      </button>
      {visitors.map((v) => (
        <button type="button" key={v.visitorId} className="list-link" onClick={() => onPick({ kind: "visitor", visitorId: v.visitorId, name: v.name })}>
          <span><bdi dir="auto">{v.name}</bdi></span><small>{t("visitor2")}</small>
          {current?.kind === "visitor" && current.visitorId === v.visitorId && <b className="pill">{t("current")}</b>}
        </button>
      ))}
    </div>
  );
}

export function PreviewBanner({ target, onBack }: { target: PreviewTarget; onBack: () => void }) {
  return (
    <div className="preview-banner" role="status" dir={interfaceDirection}>
      <span>{t("viewingAs")} <b><bdi dir="auto">{target.name}</bdi></b></span>
      <button type="button" onClick={onBack}>{t("backToMyAccount")}</button>
    </div>
  );
}
