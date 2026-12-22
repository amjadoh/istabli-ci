// إسطبلي (الجولة ٢٧): اسم بند «رصيد سابق» في كشف الحساب والتصدير بلغة الواجهة («رصيد سابق حتى 31 أكتوبر 2026»).
// الخادم يحفظ الاسم بالعربية؛ الواجهة تعرضه من التاريخ نفسه فلا يظهر نص عربي في الواجهة الإنجليزية.
import { t } from "./i18n";
import { formatMonthName } from "./format";

export const dayMonthName = (day: string) => `${Number(day.slice(8, 10))} ${formatMonthName(day.slice(0, 7))}`;
export const openingItemName = (item: { dueDate: string }) => t("openingBalanceItem", { date: dayMonthName(item.dueDate) });
