import { useEffect, useRef, useState } from "react";
import { BrandSiteLogo, useDrawnTheme } from "./brand-logo";
import { ArrowLeft, BadgeCheck, Check, EyeOff, Globe, Lock, ReceiptText, Smartphone, UserX } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { BRAND } from "./brand";
import { direction, language, t } from "./i18n";
import { ARTICLES, KNOWLEDGE_STRIP, articleHref } from "./knowledge-data";
import type { Audience } from "./landing";
import { LandingExplorer } from "./landing-explorer";
import { PHONE_SCREENS, heroWebImage, phoneImage, type ExplorerAudience } from "./landing-explorer-data";
import { listPublicStables, type PublicStable } from "./layer-service";
import { PublicLogo } from "./layers-ui";
import { LegalLinks } from "./legal-pages";
import { SECTION_EVENT, followSiteLink, scrollToElement } from "./public-site";
import { CLOSING_HORSE, GALLERY_HORSES, HERO_HORSE, SECTION_TITLES, homeSection, horseSrc, horseSrcSet } from "./public-site-data";
import { playStoreUrl } from "./wide-web";
import settings from "../store-settings.json";
import "./landing-wide.css";
// إسطبلي: الصفحة الرئيسية قبل الدخول على الحاسب (نسخة المتصفح العريضة)، بترتيب المواقع المحلية المشابهة:
// تعريف بشاشة التطبيق الحقيقية ← «مستكشف التطبيق» (src/landing-explorer.tsx) ← إسطبلات من الدليل العام
// ← الخصوصية وفصل البيانات ← شريط «معرفة الخيل» ← «إسطبلي على جوالك» ← أسئلة شائعة ← دعوة ختامية. ثم التذييل الغني (src/public-site.tsx).
// شاشة الجوال (src/landing.tsx) لا تتغير. فعل رئيسي واحد (زر التعريف)، وباقي الأزرار ثانوية.
// اختيار الفئة لا يمنح شيئاً: التطبيق يقرر ما يفتحه (تسجيل الدخول أو دليل الإسطبلات).
// صور الموقع صور نسخة المتصفح (التعريف والمستكشف)، وشاشات الجوال في قسمها وحده؛ كلها من scripts/tour-shots.mjs إلى public/landing/<اللغة>/.

type Key = Parameters<typeof t>[0];
const FAQ: { q: Key; a: Key }[] = [
  { q: "lwFaq1Q", a: "lwFaq1A" },
  { q: "lwFaq2Q", a: "lwFaq2A" },
  { q: "lwFaq3Q", a: "lwFaq3A" },
  { q: "lwFaq4Q", a: "lwFaq4A" },
  { q: "lwFaq5Q", a: "lwFaq5A" },
];
// الخصوصية: ما يطبّقه التطبيق فعلًا فقط (العزل، ما يراه كل حساب، الصفحة العامة، لا إعلانات، حذف الحساب، المبالغ سجلات).
const PRIVACY: { icon: typeof Lock; title: Key; text: Key }[] = [
  { icon: Lock, title: "lwPrivacy1Title", text: "lwPrivacy1Text" },
  { icon: BadgeCheck, title: "lwPrivacy2Title", text: "lwPrivacy2Text" },
  { icon: Globe, title: "lwPrivacy3Title", text: "lwPrivacy3Text" },
  { icon: EyeOff, title: "lwPrivacy4Title", text: "lwPrivacy4Text" },
  { icon: UserX, title: "lwPrivacy5Title", text: "lwPrivacy5Text" },
  { icon: ReceiptText, title: "lwPrivacy6Title", text: "lwPrivacy6Text" },
];
const place = (stable: { city: string; district: string }) => [stable.city, stable.district].filter(Boolean).join(" · ");

/**
 * إسطبلات حقيقية من الدليل العام (النداء نفسه الذي تستعمله صفحة الدليل)، حتى ستة.
 * إن لم يوجد إسطبل منشور أو تعذر النداء يُحذف القسم كله: لا إسطبلات مصطنعة ولا أمثلة.
 */
function DirectoryPreview() {
  const [items, setItems] = useState<PublicStable[]>([]);
  useEffect(() => {
    let alive = true;
    listPublicStables("").then((page) => { if (alive) setItems(page.items.slice(0, 6)); }).catch(() => { if (alive) setItems([]); });
    return () => { alive = false; };
  }, []);
  if (!items.length) return null;
  return (
    <section className="lw-section lw-directory" id="lw-directory" aria-labelledby="lw-directory-title">
      <div className="lw-section-head">
        <p className="lw-kicker">{t("lwDirKicker")}</p>
        <h2 id="lw-directory-title">{t(SECTION_TITLES.directory)}</h2>
        <p>{t("lwDirLead")}</p>
      </div>
      <ul className="lw-stable-grid">
        {items.map((stable) => (
          <li key={stable.id}>
            <a className="lw-stable" href={`/s/${stable.id}`} data-stable={stable.id} onClick={followSiteLink}>
              <PublicLogo stable={stable} />
              <span className="lw-stable-copy">
                <b><bdi dir="auto">{stable.name}</bdi></b>
                {place(stable) && <span className="pill"><bdi dir="auto">{place(stable)}</bdi></span>}
                {stable.description && <span className="lw-stable-text"><bdi dir="auto">{stable.description}</bdi></span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="lw-section-more"><a className="button outline" href="/stables" onClick={followSiteLink}>{t("lwDirAll")}</a></p>
    </section>
  );
}

export function LandingWide({ onStart, onAbout: _onAbout, mobile = false }: {
  /** موقع الجوال: عمود واحد، وفي التعريف شاشة الجوال بدل إطار المتصفح. */
  mobile?: boolean;
  /** زر البدء لكل فئة: التطبيق يقرر ما يفتحه. */
  onStart: (audience: Audience) => void;
  /** «عن إسطبلي» صار رابطًا في التذييل الغني؛ الخاصية باقية لتطابق شاشة الجوال. */
  onAbout: () => void;
}) {
  const brand = direction === "rtl" ? BRAND.name : BRAND.latinName;
  const tagline = direction === "rtl" ? BRAND.tagline : (BRAND as { latinTagline?: string }).latinTagline || "";
  const playUrl = playStoreUrl((settings as { playUrl?: unknown }).playUrl);
  const root = useRef<HTMLDivElement>(null);
  // إسطبلي (الجولة ٢٨): لقطات التعريف وقسم الجوال بمظهر الزائر («كريمي» للفاتح و«قهوة» للداكن)، وتتبدل فورًا معه كالشعار.
  const theme = useDrawnTheme();
  // رابط إلى قسم من الصفحة (‎/#faq‎، ‎/#explore-owner‎ …): من الرأس أو التذييل أو من صفحة أخرى.
  const [request, setRequest] = useState<{ audience: ExplorerAudience; turn: number } | null>(null);
  useEffect(() => {
    let turn = 0;
    const show = () => {
      const section = homeSection(location.hash);
      const main = root.current?.closest("main");
      // العودة إلى أعلى الصفحة ناعمة مثل روابط الأقسام (وتلغي أي انتقال ناعم ما زال جاريًا)، وفورية مع تقليل الحركة.
      if (!section) { main?.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
      const audience = section.startsWith("explore-") ? (section.slice(8) as ExplorerAudience) : null;
      if (audience) setRequest({ audience, turn: ++turn });
      // القسم الذي ينتظر بياناته (إسطبلات الدليل) قد لا يكون ظهر بعد؛ عندها تبقى الصفحة في مكانها.
      requestAnimationFrame(() => scrollToElement(audience ? "lw-explore" : `lw-${section}`));
    };
    show();
    window.addEventListener(SECTION_EVENT, show);
    window.addEventListener("popstate", show);
    return () => { window.removeEventListener(SECTION_EVENT, show); window.removeEventListener("popstate", show); };
  }, []);
  // ظهور هادئ للأقسام عند الوصول إليها (لا يعمل مع تقليل الحركة). الأقسام ظاهرة أصلًا؛ يُخفى ما تحت الشاشة ثم يظهر عند بلوغه.
  useEffect(() => {
    const node = root.current;
    if (!node || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { (entry.target as HTMLElement).dataset.reveal = "in"; observer.unobserve(entry.target); }
    }, { threshold: 0.08 });
    for (const item of node.querySelectorAll<HTMLElement>("[data-reveal]")) {
      if (item.getBoundingClientRect().top > window.innerHeight) item.dataset.reveal = "wait";
      observer.observe(item);
    }
    return () => observer.disconnect();
  }, []);
  return (
    <div className="landing-wide" ref={root}>
      <section className="lw-hero" aria-labelledby="lw-hero-title">
        <div className="lw-hero-copy">
          {/* إسطبلي (الجولة ٣٠، طلب أمجد): الشعار المعتمد الكامل كبيرًا فوق العبارة، بدل العلامة الصغيرة داخل شارتها. */}
          <BrandSiteLogo className="lw-hero-logo" alt={brand} width={150} height={190} />
          <p className="lw-eyebrow">{tagline}</p>
          <h1 id="lw-hero-title">{t("lwHeroTitle")}</h1>
          <p className="lw-lead">{t("lwHeroLead", { brand })}</p>
          <div className="lw-hero-actions">
            <button type="button" className="button gold" onClick={() => onStart("stable")}>{t("lwHeroPrimary")} {/* السهم مرسوم للعربية، والقاعدة العامة في style.css تعكسه في الإنجليزية. */}<ArrowLeft size={19} aria-hidden="true" /></button>
            <button type="button" className="button outline" onClick={() => onStart("visitor")}>{t("browseStables")}</button>
          </div>
          <ul className="lw-note">
            {t("lwHeroNote").split(" · ").map((item) => <li key={item}><Check size={15} aria-hidden="true" /><span>{item}</span></li>)}
          </ul>
        </div>
        {/* شاشة نسخة المتصفح الحقيقية (رئيسية مالك الإسطبل بالبيانات التجريبية) داخل إطار متصفح؛ لا إطار جوال هنا. */}
        <div className="lw-devices">
          {/* إسطبلي (الجولة ٢٨): رأس الحصان الذي رُسم منه الشعار، في إطار على شكل الحذوة (كالشعار)، تطل الشاشة عليه من أمامه. */}
          <figure className="lw-hero-photo"><img src={horseSrc(HERO_HORSE)} srcSet={horseSrcSet(HERO_HORSE)} sizes={mobile ? "180px" : "(min-width: 1440px) 300px, 21vw"} alt={HERO_HORSE.alt[language]} width={HERO_HORSE.width} height={HERO_HORSE.height} /></figure>
          {mobile ? (
            // من يفتح الموقع من جوال يرى في التعريف شاشة الجوال (لقطة واحدة خفيفة)، وتحتها تسمية صريحة أنها من التطبيق:
            // صور الموقع للموقع، وصور التطبيق معنونة أنها للتطبيق (قاعدة أمجد).
            <figure className="lw-hero-shot">
              <div className="lw-hero-phone"><img src={phoneImage("home", language, theme)} alt={t("lwS1Title")} width="585" height="1266" /></div>
              <figcaption>{t("lwHeroAppShot", { brand })}</figcaption>
            </figure>
          ) : (
            <div className="lw-browser">
              <div className="lw-browser-bar" aria-hidden="true"><i /><i /><i /><span /></div>
              <img src={heroWebImage(language, theme)} alt={t("lwHeroScreenAlt")} width="1280" height="800" />
            </div>
          )}
        </div>
      </section>

      <LandingExplorer brand={brand} onStart={onStart} request={request} compact={mobile} />

      <DirectoryPreview />

      {/* إسطبلي (الجولة ٢٨): «من إسطبلنا»: شريط صور من خيل الإسطبل بين الأقسام، بلا نص فوقها (والنص البديل لكل صورة). */}
      <div className="lw-gallery">
        <ul className="lw-gallery-list" data-reveal="">
          {GALLERY_HORSES.map((photo) => (
            <li key={photo.file} data-photo={photo.file}>
              <img src={horseSrc(photo)} srcSet={horseSrcSet(photo)} sizes={mobile ? "50vw" : photo === GALLERY_HORSES[0] ? "36vw" : "22vw"} alt={photo.alt[language]} width={photo.width} height={photo.height} loading="lazy" />
            </li>
          ))}
        </ul>
      </div>

      <section className="lw-section lw-privacy" id="lw-privacy" aria-labelledby="lw-privacy-title">
        <div className="lw-privacy-head" data-reveal="">
          <p className="lw-kicker">{t("lwPrivacyKicker")}</p>
          <h2 id="lw-privacy-title">{t(SECTION_TITLES.privacy)}</h2>
          <p>{t("lwPrivacyLead")}</p>
          <LegalLinks />
        </div>
        <ul className="lw-privacy-list" data-reveal="">
          {PRIVACY.map(({ icon: Icon, title, text }) => (
            <li key={title} className="lw-fact">
              <span className="lw-fact-icon" aria-hidden="true"><Icon size={20} /></span>
              <h3>{t(title)}</h3>
              <p>{t(text)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* شريط «معرفة الخيل»: ثلاث مقالات من صفحة ‎/knowledge‎ ورابط لكل المواضيع. */}
      <section className="lw-section lw-knowledge" id="lw-knowledge" aria-labelledby="lw-knowledge-title">
        <div className="lw-section-head" data-reveal="">
          <p className="lw-kicker">{t("lwKnowKicker")}</p>
          <h2 id="lw-knowledge-title">{t(SECTION_TITLES.knowledge)}</h2>
          <p>{t("lwKnowLead")}</p>
        </div>
        <ul className="lw-know-grid" data-reveal="">
          {KNOWLEDGE_STRIP.map((id) => {
            const item = ARTICLES.find((entry) => entry.id === id)!;
            return (
              <li key={id}>
                <a className="lw-know" href={articleHref(id)} data-article={id} onClick={followSiteLink}>
                  <h3>{t(item.title)}</h3>
                  <p>{t(item.summary)}</p>
                  <span className="lw-know-more">{t("knRead")} <ArrowLeft size={16} aria-hidden="true" /></span>
                </a>
              </li>
            );
          })}
        </ul>
        <p className="lw-section-more"><a className="button outline" href="/knowledge" onClick={followSiteLink}>{t("knAll")}</a></p>
      </section>

      {/* «إسطبلي على جوالك»: المكان الوحيد لشاشات الجوال، وسطر واحد عن الحساب نفسه والبيانات نفسها.
          رابط المتجر ورمزه يظهران فقط بعد كتابة رابط التطبيق الصحيح في store-settings.json؛ لا ذكر للتوفر قبل ذلك. */}
      <section className="lw-section lw-mobile" id="lw-phone" aria-labelledby="lw-phone-title">
        <div className="lw-section-head" data-reveal="">
          <p className="lw-kicker">{t("lwAppTitle")}</p>
          <h2 id="lw-phone-title">{t(SECTION_TITLES.phone, { brand })}</h2>
          <p>{t("lwPhoneLead")}</p>
        </div>
        <ul className="lw-phone-row" data-reveal="">
          {PHONE_SCREENS.map((item) => (
            <li key={item.file}>
              <span className="lw-phone-frame"><img src={phoneImage(item.file, language, theme)} alt={t(item.title)} width="585" height="1266" loading="lazy" /></span>
              <b>{t(item.title)}</b>
            </li>
          ))}
        </ul>
        {playUrl && (
          <div className="lw-android-card">
            <div className="lw-android-copy">
              <p><Smartphone size={22} aria-hidden="true" /> {t("lwAppText", { brand })}</p>
              <a className="button outline" href={playUrl} target="_blank" rel="noopener noreferrer">{t("lwAppButton")}</a>
            </div>
            <figure className="lw-qr">
              <QRCodeSVG value={playUrl} size={148} marginSize={2} bgColor="#ffffff" fgColor="#000000" />
              <figcaption>{t("lwAppQr")}</figcaption>
            </figure>
          </div>
        )}
      </section>

      <section className="lw-section lw-faq" id="lw-faq" aria-labelledby="lw-faq-title">
        <div className="lw-section-head" data-reveal="">
          <p className="lw-kicker">{t("lwFaqKicker")}</p>
          <h2 id="lw-faq-title">{t(SECTION_TITLES.faq)}</h2>
        </div>
        <div className="lw-faq-list" data-reveal="">
          {FAQ.map((item) => (
            <details key={item.q}>
              <summary>{t(item.q)}</summary>
              <p>{t(item.a, { brand })}</p>
            </details>
          ))}
        </div>
      </section>

      {/* الدعوة الختامية: جملة واحدة وزر ثانوي (الزر الرئيسي الوحيد في التعريف)، وبجانبها صورة الخيل أجواءً بلا نص فوقها.
          إسطبلي (الجولة ٢٨): الصورة حصان من خيل الإسطبل يخبّ في الميدان، تذوب في شريط «قهوة». */}
      <section className="lw-closing" aria-labelledby="lw-closing-title">
        <div className="lw-closing-copy" data-reveal="">
          <h2 id="lw-closing-title">{t("lwCloseText")}</h2>
          <button type="button" className="button outline" onClick={() => onStart("stable")}>{t("lwCloseButton")}</button>
        </div>
        <figure className="lw-closing-art"><img src={horseSrc(CLOSING_HORSE)} srcSet={horseSrcSet(CLOSING_HORSE)} sizes={mobile ? "100vw" : "58vw"} alt={CLOSING_HORSE.alt[language]} width={CLOSING_HORSE.width} height={CLOSING_HORSE.height} loading="lazy" /></figure>
      </section>
    </div>
  );
}
