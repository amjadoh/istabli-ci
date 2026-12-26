import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { BRAND } from "./brand";
import { direction, t } from "./i18n";
import { ARTICLES, articleAnchor } from "./knowledge-data";
import { scrollToElement } from "./public-site";
import { navigate } from "./router";
import "./knowledge.css";
// إسطبلي: صفحة «معرفة الخيل» العامة (‎/knowledge‎)، تعمل على الجوال عمودًا واحدًا وعلى الحاسب بفهرس جانبي.
// مقالات قصيرة عامة (src/knowledge-data.ts والنصوص في القاموسين)، وروابط الفهرس تنقل داخل الصفحة.

export function KnowledgePage() {
  const brand = direction === "rtl" ? BRAND.name : BRAND.latinName;
  // رابط مباشر لمقال (‎/knowledge#kn-…‎) يفتح الصفحة عند المقال.
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id && ARTICLES.some((item) => articleAnchor(item.id) === id)) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);
  const open = (id: string) => {
    history.replaceState(history.state, "", `#${id}`);
    scrollToElement(id);
  };
  return (
    <>
    <button type="button" className="text-link layer-back" onClick={() => navigate("/")}><ArrowRight size={15} /> {t("home")}</button>
    <div className="section-heading" id="kn-top"><div>
      <p className="eyebrow"><bdi dir="auto">{brand}</bdi></p>
      <h1>{t("knTitle")}</h1>
    </div></div>
    <div className="kn-page">
      <p className="kn-lead">{t("knLead")}</p>
      <nav className="kn-index" aria-label={t("knTopics")}>
        <h2>{t("knTopics")}</h2>
        <ol>
          {ARTICLES.map((item) => (
            <li key={item.id}>
              <a href={`#${articleAnchor(item.id)}`} onClick={(event) => { event.preventDefault(); open(articleAnchor(item.id)); }}>
                <b>{t(item.title)}</b>
                <small>{t(item.summary)}</small>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="kn-articles">
        {ARTICLES.map((item) => (
          <article key={item.id} className="card kn-article" id={articleAnchor(item.id)} aria-labelledby={`${articleAnchor(item.id)}-title`}>
            <h2 id={`${articleAnchor(item.id)}-title`}>{t(item.title)}</h2>
            {item.paragraphs.map((key) => <p key={key}>{t(key, { brand })}</p>)}
            {item.note && <p className="kn-note">{t(item.note)}</p>}
            <a className="text-link kn-up" href="#kn-top" onClick={(event) => { event.preventDefault(); open("kn-top"); }}>{t("knTop")}</a>
          </article>
        ))}
      </div>
    </div>
    </>
  );
}
