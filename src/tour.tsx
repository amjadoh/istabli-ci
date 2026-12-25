import { direction as interfaceDirection } from "./i18n";
import { BrandSiteLogo } from "./brand-logo";
import { t } from "./i18n";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3, Bell, CalendarDays, CheckCircle2, ClipboardList, Eye, FileText, LayoutGrid, ListChecks, LogIn, Package, PencilLine,
  Plus, Receipt, Sparkles, UserRound, Users, Wallet,
} from "lucide-react";
import type { TourIcon, TourStep } from "./tour-steps";
import { tourKey, tourSwipe } from "./tour-keys";
import { displayNumber } from "./format";
import "./tour.css";

const HorseGlyph = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 21c0-3 1-5 3-6.5L8 11c-1-1.6-.4-3.6 1.2-4.4L13 4.5l1-2 1.6 2.2c2.6 1 4.4 3.5 4.4 6.4V21" />
    <path d="M13.5 8.5h.01" />
  </svg>
);
const icons: Record<TourIcon, ReactNode> = {
  welcome: <Sparkles size={22} />, nav: <LayoutGrid size={22} />, tasks: <ListChecks size={22} />,
  chart: <BarChart3 size={22} />, horse: <HorseGlyph />, edit: <PencilLine size={22} />, add: <Plus size={22} />,
  stock: <Package size={22} />, wallet: <Wallet size={22} />, receipt: <Receipt size={22} />, bell: <Bell size={22} />,
  account: <UserRound size={22} />, request: <ClipboardList size={22} />, done: <CheckCircle2 size={22} />,
  owners: <Users size={22} />, statement: <FileText size={22} />, login: <LogIn size={22} />,
  services: <Sparkles size={22} />, booking: <CalendarDays size={22} />, preview: <Eye size={22} />,
};

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 8;
/** ما يبقى بين البطاقة والعنصر وحافة الشاشة. */
const GAP = 28;
const visible = (el: Element | null): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};
/** "selector|text" picks the element with exactly that text, so the tour can point at a named button. */
const pick = (target: string) => {
  const [selector, text] = target.split("|");
  const all = Array.from(document.querySelectorAll(selector));
  return (text === undefined ? all : all.filter((el) => el.textContent?.trim() === text)).find(visible) || null;
};
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Product tour over the live app: dims the screen, spotlights the real control and explains it in one line. */
export function ProductTour({ steps, name, prepare, onClose }: {
  steps: TourStep[];
  name: string;
  /** Opens the step's page (and the horse file, statement or menu it needs) in the real app. */
  prepare: (step: TourStep) => void;
  onClose: (finished: boolean) => void;
}) {
  const root = useRef<HTMLDialogElement>(null);
  // A top-layer dialog stays above the app's own dialogs; raise it again whenever a step opens one.
  const raise = () => {
    const d = root.current;
    if (!d) return;
    if (d.open) d.close();
    try { d.showModal(); } catch { d.setAttribute("open", ""); }
  };
  useLayoutEffect(() => {
    raise();
    // Any app dialog opened after the tour (a horse file, a statement) would cover it: come back on top.
    let frame = 0;
    const watch = new MutationObserver((changes) => {
      if (!changes.some((c) => c.target !== root.current && c.target instanceof HTMLDialogElement && c.target.open)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(raise);
    });
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => { watch.disconnect(); cancelAnimationFrame(frame); root.current?.close(); };
  }, []);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(false);
  const [empty, setEmpty] = useState(false);
  const target = useRef<HTMLElement | null>(null);
  const touch = useRef<number | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = steps[index], last = index === steps.length - 1, centred = !step.targets?.length;
  const tours = steps.filter((s) => !s.kind).length, position = steps.slice(0, index + 1).filter((s) => !s.kind).length;

  // Move to the step's page, then wait for its control to render before measuring it.
  useLayoutEffect(() => {
    target.current = null;
    setRect(null);
    setEmpty(false);
    prepare(step);
    if (centred) { setSearching(false); return; }
    setSearching(true);
    let alive = true, tries = 0;
    const find = () => {
      if (!alive) return;
      // Wait for the page's own control; with nothing recorded yet, switch to the step's empty-state pointer.
      // First the exact control (it may sit in a window that is still opening), then its alternatives.
      const settled = tries >= 14, noData = settled && !!step.empty, all = step.targets!;
      const wanted = noData ? step.empty!.targets : tries < 8 ? all.slice(0, 1) : !settled && all.length > 1 ? all.slice(0, -1) : all;
      const el = wanted.map(pick).find(Boolean) || null;
      if (el || tries++ > 18) {
        setEmpty(noData);
        target.current = el;
        setSearching(false);
        if (el) {
          // إسطبلي (العطل 93): بطاقة طويلة لا يسعها ما فوق العنصر ولا ما تحته وهو في الوسط (شرح المخزون على جوال أقصر): يُرفع العنصر
          // حتى تأتي البطاقة تحته كاملة. كانت تُرسى أسفل الشاشة فوق العنصر نفسه، فيظهر نصف مربعه واسمه مغطى.
          const main = el.closest("main")?.getBoundingClientRect() || { top: 0, bottom: innerHeight };
          // إسطبلي (T-141): الصفحة تبدأ من خلف الرأس، فالظاهر منها ما تحته.
          const page = { top: Math.max(main.top, document.querySelector(".app > header")?.getBoundingClientRect().bottom || 0), bottom: main.bottom }, middle = (page.top + page.bottom) / 2;
          const half = el.offsetHeight / 2 + PAD, need = (card.current?.offsetHeight || 300) + GAP, fits = innerHeight - middle - half >= need || middle - half >= need;
          el.style.scrollMarginBottom = fits ? "" : need + PAD - (innerHeight - page.bottom) + "px";
          el.scrollIntoView({ block: fits ? "center" : "end", behavior: reducedMotion() ? "auto" : "smooth" });
          for (const wait of reducedMotion() ? [0] : [380, 800]) window.setTimeout(measure, wait);
        }
        measure();
      } else window.setTimeout(find, 60);
    };
    find();
    return () => { alive = false; if (target.current) target.current.style.scrollMarginBottom = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  function measure() {
    const el = target.current;
    if (!el || !el.isConnected) return setRect(null);
    const r = el.getBoundingClientRect();
    const top = Math.max(4, r.top - PAD), left = Math.max(4, r.left - PAD);
    setRect({ top, left, width: Math.min(innerWidth - 8, r.right + PAD) - left, height: Math.min(innerHeight - 8, r.bottom + PAD) - top });
  }
  useEffect(() => {
    let frame = 0;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    addEventListener("resize", update);
    addEventListener("scroll", update, true);
    return () => { cancelAnimationFrame(frame); removeEventListener("resize", update); removeEventListener("scroll", update, true); };
  }, []);

  const next = () => (last ? onClose(true) : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const move = tourKey(e.key, !!(e.target as Element | null)?.closest?.("button, a"));
      if (move === "close") { e.preventDefault(); onClose(false); }
      else if (move === "next") next();
      else if (move === "back") back();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, [index]);

  // The card goes where there is room: under the control, above it, or docked at the bottom over a tall one.
  const [cardHeight, setCardHeight] = useState(300);
  useLayoutEffect(() => { if (card.current) setCardHeight(card.current.offsetHeight); });
  const room = cardHeight + GAP;
  const below = !!rect && innerHeight - (rect.top + rect.height) >= room && (rect.top < room || rect.top + rect.height / 2 < innerHeight / 2);
  const above = !!rect && !below && rect.top >= room;
  const place = !rect ? undefined
    : below ? { top: rect.top + rect.height + 14 }
    : above ? { bottom: innerHeight - rect.top + 14 }
    : { bottom: 12 };
  const first = name.trim().split(/\s+/)[0] || "";

  return createPortal(
    <dialog
      ref={root}
      className={`tour ${rect ? "has-spot" : "no-spot"} ${step.kind ? "tour-" + step.kind : ""}`}
      dir={interfaceDirection}
      aria-label={t("appTour")}
      onCancel={(e) => { e.preventDefault(); onClose(false); }}
    >
      {rect ? (
        <div className="tour-spot" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} aria-hidden="true" />
      ) : (
        <div className="tour-backdrop" aria-hidden="true" />
      )}
      <div
        ref={card}
        tabIndex={-1}
        className={`tour-card ${step.kind ? "tour-card-hero" : ""} ${rect ? (below ? "from-top" : "from-bottom") : "centred"}`}
        style={place}
        key={step.id}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const start = touch.current; touch.current = null;
          if (start === null) return;
          const dx = e.changedTouches[0].clientX - start;
          const move = tourSwipe(dx); if (move === "next") next(); else if (move === "back") back();
        }}
      >
        <button type="button" className="tour-skip" onClick={() => onClose(false)}>
          {last ? t("close") : t("skip")}
        </button>
        {step.kind === "welcome" ? (
          <div className="tour-hero">
            {/* إسطبلي (الجولة ٣٠، طلب أمجد «الشعار مقصوص»): الشعار المعتمد الكامل بلا قص دائري (كانت العلامة داخل دائرة).
                بطاقة الجولة بلون القهوة في المظهرين، فالشعار بنسخته الداكنة دائمًا. */}
            <div className="tour-logo"><BrandSiteLogo theme="dark" width={82} height={104} /></div>
            <p className="tour-eyebrow">{t("appTour")}</p>
            <h2>{first ? t("tourText2", {value1: first}) : step.title}</h2>
            <p className="tour-body"><bdi dir="auto">{step.body}</bdi></p>
            <ul className="tour-chips" aria-label={t("tourSections")}>
              {steps.filter((s) => !s.kind && s.id !== "nav").slice(0, 6).map((s) => (
                <li key={s.id}>{icons[s.icon]}<span>{s.title}</span></li>
              ))}
            </ul>
          </div>
        ) : step.kind === "finale" ? (
          <div className="tour-hero">
            <div className="tour-done">{icons.done}<i /><i /><i /><i /><i /><i /></div>
            <h2>{step.title}</h2>
            <p className="tour-body"><bdi dir="auto">{step.body}</bdi></p>
          </div>
        ) : (
          <>
            <div className="tour-head">
              <span className="tour-icon">{icons[step.icon]}</span>
              <span className="tour-count" aria-label={t("tourText1", {value1: position, value2: tours})}>
                <b>{displayNumber(position)}</b> / {displayNumber(tours)}
              </span>
            </div>
            <h2>{step.title}</h2>
            <p className="tour-body" aria-live="polite">{empty && step.empty ? step.empty.body : step.body}</p>
            {!rect && !searching && <p className="tour-hint">{t("thisSectionAppearsOnceItHasData")}</p>}
          </>
        )}
        <div className="tour-progress" aria-hidden="true">
          {steps.map((s, i) => <i key={s.id} className={i <= index ? "on" : ""} />)}
        </div>
        <div className="tour-actions">
          {index > 0 && !last && (
            <button type="button" className="tour-back" onClick={back}>{t("previous")}</button>
          )}
          <button type="button" className="tour-next" onClick={next}>
            {step.kind === "welcome" ? t("startTour") : last ? t("getStarted") : t("next")}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
