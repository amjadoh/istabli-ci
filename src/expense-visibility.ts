/**
 * هل يظهر المصروف في قائمة شهر معيّن؟
 * المصروف لمرة واحدة يظهر في شهره فقط (أو في شهر سُدد فيه شيء منه)، حتى لا تمتلئ قائمة كل شهر
 * بمصروفات أشهر سابقة مكتوب عليها «سُدد بالكامل» وهي لم يُسدَّد منها شيء في هذا الشهر.
 * المصروف المتكرر يبقى ظاهرًا ليُعدَّل من أي شهر، وكذلك المصروف الذي مبلغه غير صالح حتى يُصلَح
 * (تفتحه «بيانات تحتاج مراجعة» من أي شهر).
 */
export function expenseInMonth(frequency: string | undefined, plan: number, paid: number, cost?: number): boolean {
  const needsFix = cost !== undefined && !(Number.isFinite(cost) && cost > 0);
  return frequency !== "once" || plan > 0 || paid > 0 || needsFix;
}
