import { useEffect } from "react";
import { showDarkHeader } from "./theme";

/** إسطبلي (T-141): يوضع داخل كل صفحة لها رأس، فتبقى أيقونات شريط الجوال مقروءة فوق القهوة.
 *  ومعه ما لا تعرفه CSS: ارتفاع الرأس (‎--sj-head‎، يكبر مع خط الجوال) لتبدأ صورة الصفحة من خلفه، وهل سُحبت الصفحة أو النافذة (data-scrolled) ليعود خلفه لون مصمت. */
export function DarkHeader() {
  useEffect(() => showDarkHeader(), []);
  useEffect(() => {
    const root = document.documentElement, header = document.querySelector<HTMLElement>(".app > header");
    const measure = () => root.style.setProperty("--sj-head", (header?.offsetHeight || 0) + "px");
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    measure(); if (header) watch?.observe(header);
    const mark = (el: HTMLElement, on: boolean) => { if (on !== (el.dataset.scrolled === "yes")) { if (on) el.dataset.scrolled = "yes"; else delete el.dataset.scrolled; } };
    const scrolled = (event: Event) => {
      const box = event.target;
      if (!(box instanceof HTMLElement)) return;
      if (box.matches(".app > main")) mark(root, box.scrollTop > 8);
      else if (box.matches("dialog > .modal-body")) mark(box.parentElement!, box.scrollTop > 90);
    };
    document.addEventListener("scroll", scrolled, { capture: true, passive: true });
    // صفحة جديدة تبدأ من أعلاها بلا حدث سحب أحيانًا.
    const main = document.querySelector<HTMLElement>(".app > main"), seen = () => { if (main) mark(root, main.scrollTop > 8); };
    const inside = new MutationObserver(seen), pages = new MutationObserver(seen);
    if (main) { inside.observe(main, { childList: true }); pages.observe(main, { subtree: true, attributes: true, attributeFilter: ["data-page"] }); }
    return () => { watch?.disconnect(); inside.disconnect(); pages.disconnect(); document.removeEventListener("scroll", scrolled, true); delete root.dataset.scrolled; };
  }, []);
  return null;
}
