import { navigate } from "./router";
import { scrollToElement } from "./public-site";
import { Fragment, type MouseEvent } from "react";
import { BRAND } from "./brand";
import { t } from "./i18n";
import { legalLayout } from "./i18n/legal-layout";
import settings from "../store-settings.json";

function followLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(event.currentTarget.pathname);
}

export function LegalLinks({ retentionLabel = false }: { retentionLabel?: boolean }) {
  return <nav className="legal-links">
    <a onClick={followLink} href="/privacy">{t(retentionLabel ? "privacyAndRecordRetention" : "privacyPolicy")}</a>
    <a onClick={followLink} href="/terms">{t("appTermsTitle")}</a>
  </nav>;
}

/** toc: فهرس «في هذه الصفحة» لتخطيط الموقع على الحاسب قبل الدخول فقط؛ بدونه الصفحة كما هي على الجوال. */
export function LegalPage({ page, toc = false }: { page: keyof typeof legalLayout; toc?: boolean }) {
  const pending = t("storePending");
  const params = {
    brand: BRAND.name, owner: settings.owner || pending, support: settings.support || pending,
    effective: settings.effective || pending, deleteWord: t("delete"), deleteLink: "/delete-account",
  };
  function copy(key: Parameters<typeof t>[0]) {
    const text = t(key, params);
    const at = text.indexOf(params.deleteLink);
    if (at === -1) return text;
    return <>{text.slice(0, at)}<a onClick={followLink} href="/delete-account">{t("deleteAccount")}</a>{text.slice(at + params.deleteLink.length)}</>;
  }
  const headings = toc ? legalLayout[page].flatMap((block, index) => block.kind === "h2" && "key" in block ? [{ id: `legal-${index}`, key: block.key }] : []) : [];
  const heading = <div className="section-heading"><div><h1>{t(page === "privacy" ? "privacyPolicy" : "appTermsTitle")}</h1></div></div>;
  const article = <article className="card legal-page">
    {legalLayout[page].map((block, index) => {
      if (block.kind === "data") return <div key={index}>{block.rows.map(row =>
        <dl key={row[0]}>{row.map((key, column) => <Fragment key={key}>
          <dt>{copy(block.labels[column])}</dt><dd>{copy(key)}</dd>
        </Fragment>)}</dl>)}</div>;
      if ("items" in block) {
        const List = block.kind;
        return <List key={index}>{block.items.map(key => <li key={key}>{copy(key)}</li>)}</List>;
      }
      const Tag = block.kind;
      return <Tag key={index} id={toc && block.kind === "h2" ? `legal-${index}` : undefined}>{copy(block.key)}</Tag>;
    })}
    {page === "privacy" && <><h2>{t("retentionAfterAccountDeletion")}</h2><p>{t("theAppDeletesYourSignInAccount")}</p></>}
    <LegalLinks />
  </article>;
  if (!toc) return <>{heading}{article}</>;
  return <>
    {heading}
    <nav className="legal-toc" aria-label={t("lwToc")}>
      <h2>{t("lwToc")}</h2>
      <ol>{headings.map((item) => <li key={item.id}><a href={`#${item.id}`} onClick={(event) => { event.preventDefault(); scrollToElement(item.id); }}>{copy(item.key)}</a></li>)}</ol>
    </nav>
    {article}
  </>;
}
