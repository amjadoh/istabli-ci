import { useEffect, useState, type MouseEvent } from "react";
import { Menu, X } from "lucide-react";
import { BRAND } from "./brand";
import { direction, t } from "./i18n";
import { LanguageChoice } from "./i18n/language-choice";
import { FOOTER_COLUMNS, LEGAL_ROW, SITE_MENU, SITE_NAV, supportEmail, supportWhatsapp, type SiteLink } from "./public-site-data";
import { navigate } from "./router";
import settings from "../store-settings.json";
// إسطبلي: رأس وتذييل الموقع العام قبل الدخول في المتصفح (التطبيق الأصلي وما بعد الدخول كما هما).
// الرأس على الحاسب: الرئيسية · استكشف {الاسم} · دليل الإسطبلات · معرفة الخيل، وعلى الجوال زر ☰ يفتح قائمة بالروابط نفسها
// وأقسام الصفحة ومفتاح اللغة وتسجيل الدخول. التذييل الغني في آخر كل صفحة عامة:
// عمود الهوية واللغة، أعمدة الروابط، الصف القانوني، وحقوق النشر. لا يُعرض رابط بلا وجهة ولا بيانات تواصل لم تُكتب.

/** حدث يخبر الصفحة الرئيسية أن رابطًا طلب أحد أقسامها (‎/#faq‎ مثلًا) وهي معروضة أصلًا. */
export const SECTION_EVENT = "istabli:section";
export function openSiteLink(href: string) {
  const path = href.split("#")[0];
  // الموجّه يقارن المسار وحده؛ الانتقال بين أقسام الصفحة نفسها (‎/#faq‎ ثم ‎/‎) يغيّر جزء ‎#‎ هنا.
  if (location.pathname + location.search !== path) navigate(href);
  else if (location.pathname + location.search + location.hash !== href) history.pushState({}, "", href);
  window.dispatchEvent(new Event(SECTION_EVENT));
}
/** نقرة عادية تنتقل داخل التطبيق؛ النقر بمفتاح تعديل أو بالزر الأوسط يبقى للمتصفح (تبويب جديد). */
export function followSiteLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openSiteLink(event.currentTarget.getAttribute("href") || "/");
}
const brandName = () => (direction === "rtl" ? BRAND.name : BRAND.latinName);
// بعض التسميات فيها اسم التطبيق («{brand} على جوالك»)، و«عن» يتبعها الاسم.
const label = (link: SiteLink) => (link.brand ? `${t(link.label)} ${brandName()}` : t(link.label, { brand: brandName() }));

/** روابط الرأس. current: معرّف الصفحة المعروضة (home، directory، knowledge) أو فراغ. */
export function SiteNav({ current }: { current: string }) {
  return (
    <nav className="site-nav" aria-label={t("lwNavLabel")}>
      {SITE_NAV.map((link) => (
        <a key={link.id} href={link.href} data-site-link={link.id} aria-current={link.id === current ? "page" : undefined} onClick={followSiteLink}>{label(link)}</a>
      ))}
    </nav>
  );
}

/**
 * شريط الموقع العلوي بعد الشعار: الروابط، ثم مفتاح اللغة وزر الدخول ودعوة واحدة «أنشئ حساب إسطبلك».
 * زر الدخول يحتفظ بصنفه header-login (جولة ما قبل الدخول تشير إليه).
 */
export function SiteBar({ current, onLogin, onStart, mobile = false }: { current: string; onLogin: () => void; onStart: () => void; /** موقع الجوال: زر ☰ بدل الروابط. */ mobile?: boolean }) {
  if (mobile) return <SiteMenu current={current} onLogin={onLogin} onStart={onStart} />;
  return (
    <>
      <SiteNav current={current} />
      <div className="site-actions">
        <LanguageChoice />
        <button type="button" className="header-login" onClick={onLogin}>{t("signIn2")}</button>
        <button type="button" className="site-cta" onClick={onStart}>{t("lwHeroPrimary")}</button>
      </div>
    </>
  );
}

/**
 * قائمة موقع الجوال: زر ☰ في الشريط العلوي يفتح قائمة بعرض الشاشة تحت الشريط:
 * روابط الصفحات والأقسام، مفتاح اللغة، تسجيل الدخول، والدعوة الواحدة. تُغلق باختيار رابط، وبزر الإغلاق، وبمفتاح Escape، وبالنقر خارجها.
 */
function SiteMenu({ current, onLogin, onStart }: { current: string; onLogin: () => void; onStart: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const act = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <>
      <button type="button" className="site-menu-button" aria-label={t(open ? "lwMenuClose" : "lwMenuOpen")} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
        {open ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
      </button>
      {open && (
        <>
          <div className="site-menu-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
          <nav className="site-menu" id="site-menu" aria-label={t("lwNavLabel")}>
            {SITE_MENU.map((link) => (
              <a key={link.id} href={link.href} data-site-link={link.id} aria-current={link.id === current ? "page" : undefined}
                onClick={(event) => { followSiteLink(event); if (event.defaultPrevented) setOpen(false); }}>{label(link)}</a>
            ))}
            <div className="site-menu-actions">
              <LanguageChoice />
              <button type="button" className="header-login" onClick={act(onLogin)}>{t("signIn2")}</button>
              <button type="button" className="site-cta" onClick={act(onStart)}>{t("lwHeroPrimary")}</button>
            </div>
          </nav>
        </>
      )}
    </>
  );
}

/** انتقال داخل الصفحة إلى عنصر: ناعم، وفوري مع تقليل الحركة. */
export function scrollToElement(id: string) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
}

/** التذييل الغني. sample: سطر «الشاشات المعروضة ببيانات تجريبية» للصفحة الرئيسية فقط (فيها لقطات التطبيق). */
export function SiteFooter({ sample = false }: { sample?: boolean }) {
  const email = supportEmail((settings as { support?: unknown }).support);
  const whatsapp = supportWhatsapp((settings as { supportWhatsapp?: unknown }).supportWhatsapp);
  const tagline = direction === "rtl" ? BRAND.tagline : (BRAND as { latinTagline?: string }).latinTagline || "";
  return (
    <footer className="site-footer" aria-label={t("lwFootLabel")}>
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <a className="site-footer-logo" href="/" onClick={followSiteLink}>
            <img src="/brand/seal-256.png" alt="" width="48" height="48" />
            <span><b>{brandName()}</b><small>{tagline}</small></span>
          </a>
          <p>{t("lwFootBlurb")}</p>
          <LanguageChoice />
        </div>
        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.id} className="site-footer-column" data-column={column.id} aria-labelledby={`site-footer-${column.id}`}>
            <h2 id={`site-footer-${column.id}`}>{t(column.title)}</h2>
            <ul>
              {column.links.map((link) => <li key={link.id}><a href={link.href} data-site-link={link.id} onClick={followSiteLink}>{label(link)}</a></li>)}
              {/* بيانات التواصل تظهر فقط إن كُتبت في store-settings.json؛ البريد والرقم يبقيان من اليسار لليمين داخل السطر العربي. */}
              {column.id === "support" && email && <li data-support="email"><span>{t("lwFootEmail")}</span> <a href={`mailto:${email}`} dir="ltr">{email}</a></li>}
              {column.id === "support" && whatsapp && <li data-support="whatsapp"><span>{t("lwFootWhatsapp")}</span> <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" dir="ltr">+{whatsapp}</a></li>}
            </ul>
          </nav>
        ))}
      </div>
      <div className="site-footer-legal">
        <nav aria-label={t("lwFootLegal")}>
          {LEGAL_ROW.map((link) => <a key={link.id} href={link.href} data-site-link={link.id} onClick={followSiteLink}>{label(link)}</a>)}
        </nav>
        <p className="site-footer-rights">{t("lwFootRights", { year: new Date().getFullYear(), brand: brandName() })}</p>
        {sample && <p className="site-footer-sample">{t("lwSampleNote")}</p>}
      </div>
    </footer>
  );
}
