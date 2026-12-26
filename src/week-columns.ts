/** إسطبلي (D-144): جدول الحجوزات: أول يوم في كل شهر ينزل تحت اسم يومه، فتبقى أعمدة الأسبوع ثابتة بين الشهور.
 *  بسبعة أعمدة وحدها: على خط جوال كبير تقل الأعمدة (العطل 67)، فتتوالى الأيام بلا إزاحة. */
export function weekColumns(grid: HTMLElement | null) {
  if (!grid || typeof ResizeObserver === "undefined") return;
  const align = () => {
    delete grid.dataset.week;
    if (getComputedStyle(grid).gridTemplateColumns.split(" ").length === 7) grid.dataset.week = "yes";
  };
  align();
  new ResizeObserver(align).observe(grid); // ينتهي مع العنصر نفسه.
}
