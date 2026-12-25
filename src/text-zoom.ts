/** إسطبلي (T-141، عطل 109): كم كبّر الجوال الخط (أندرويد: حجم الخط في الإعدادات) في ‎--text-zoom‎، فتقف الأحجام الكبيرة أصلًا (الرقم الكبير، عنوان
 *  الصفحة، أسماء الشريط السفلي) عند 1.3 (look-sarj.css: ‎--sj-cap‎): على خط 2.0 كان المبلغ يخرج عن بطاقته وأسماء الشريط تتلاصق. بقية النصوص تكبر كاملة.
 *  القياس بعرض نص حقيقي مقابل عرضه في اللوحة، لأن الجوال يكبّر الخط المرسوم وحده ولا تقوله CSS. */
export function watchTextZoom() {
  if (typeof ResizeObserver === "undefined" || document.querySelector("[data-text-probe]")) return;
  const sample = "0".repeat(20), font = "20px monospace", pen = document.createElement("canvas").getContext("2d");
  if (!pen) return;
  pen.font = font;
  const plain = pen.measureText(sample).width, probe = document.createElement("span");
  probe.dataset.textProbe = ""; probe.ariaHidden = "true"; probe.textContent = sample;
  probe.style.cssText = `position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;white-space:nowrap;font:${font}`;
  document.body.append(probe);
  const read = () => {
    const zoom = probe.getBoundingClientRect().width / plain;
    const shown = zoom > 1 && zoom < 5 ? Math.round(zoom * 100) / 100 : 1;
    document.documentElement.style.setProperty("--text-zoom", String(shown));
    // خط كبير جدًا: تختفي الزخارف التي تزاحم النص (أيقونات الخلايا، الشريط الثابت أسفل بطاقة الخيل).
    document.documentElement.toggleAttribute("data-big-text", shown > 1.15);
  };
  read();
  new ResizeObserver(read).observe(probe);
}
