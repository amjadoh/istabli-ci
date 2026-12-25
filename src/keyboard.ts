/** إسطبلي (D-127): لوحة المفاتيح مفتوحة: حقل نص مركّز، وارتفاع الظاهر نقص نقصًا لا يفسره شريط المتصفح. */
export const keyboardOpen = (editing: boolean, height: number, fullHeight: number) => editing && fullHeight - height > 150;
/**
 * على الجوال يصغر الجزء الظاهر مع لوحة المفاتيح، فيصعد شريط التنقل السفلي فوق أزرار النموذج («معاينة»، «إرسال الإشعار»). ما دامت مفتوحة
 * يُخفى الشريط (html.keyboard-open في style.css)، ويعود بإغلاقها.
 */
export function watchKeyboard(win: Window) {
  let width = win.innerWidth, full = win.innerHeight;
  const update = () => {
    const height = win.visualViewport?.height ?? win.innerHeight;
    // تدوير الجهاز يبدأ قياسًا جديدًا.
    if (win.innerWidth !== width) { width = win.innerWidth; full = win.innerHeight; }
    full = Math.max(full, win.innerHeight);
    const editing = !!win.document.activeElement?.matches("input:not([type=checkbox],[type=radio],[type=button],[type=file]),textarea,[contenteditable=true]");
    // تكبير الصفحة بالأصابع يصغّر visualViewport كذلك، وليس لوحة مفاتيح.
    const zoomed = (win.visualViewport?.scale ?? 1) > 1.05;
    win.document.documentElement.classList.toggle("keyboard-open", !zoomed && keyboardOpen(editing, height, full));
  };
  win.visualViewport?.addEventListener("resize", update);
  win.addEventListener("resize", update);
  for (const name of ["focusin", "focusout"]) win.document.addEventListener(name, () => win.setTimeout(update, 0));
}
