type Meal = Record<string, any>;
const westernDigits = (s: string) =>
  s.replace(/[٠-٩۰-۹]/g, (c) =>
    String(
      "٠١٢٣٤٥٦٧٨٩".indexOf(c) >= 0
        ? "٠١٢٣٤٥٦٧٨٩".indexOf(c)
        : "۰۱۲۳۴۵۶۷۸۹".indexOf(c),
    ),
  );

/** Inventory stays in purchase units; feeding quantities use the displayed consumption unit. */
export function feedingMeasure(meal: Meal) {
  const explicit = Number(meal.feedingUnitsPerPurchaseUnit);
  if (meal.feedingUnit && Number.isFinite(explicit) && explicit > 0)
    return { unit: String(meal.feedingUnit), unitsPerPurchaseUnit: explicit };
  // Read unambiguous legacy weights such as "كيس 40 كجم", without guessing bale weights.
  const label = westernDigits(String(meal.unit || ""))
    .toLowerCase()
    .trim();
  const weight = label.match(
    /(\d+(?:[.٫]\d+)?)\s*(?:كجم|كغم|كيلوغرام|كيلوجرام|كيلو|kg)(?:\s|$)/u,
  );
  const amount = Number(weight?.[1]?.replace("٫", "."));
  if (Number.isFinite(amount) && amount > 0)
    return { unit: "كجم", unitsPerPurchaseUnit: amount };
  if (/^(?:كجم|كغم|كيلو|كيلوغرام|كيلوجرام|kg)$/u.test(label))
    return { unit: "كجم", unitsPerPurchaseUnit: 1 };
  return { unit: String(meal.unit || "وحدة"), unitsPerPurchaseUnit: 1 };
}

/** إسطبلي (D-015، D-127): ما يراه مالك الخيل ووكيله من صنف برنامج التغذية: اسمه ووحدة كميته ونوعه، على وثيقة خيله. الأصناف نفسها (سعر الشراء
 *  والرصيد وقيم الدفعات) لا يقرؤها. لا يُضاف هنا أي حقل تكلفة. */
export type FeedItemLabel = { id: string; name: string; unit: string; itemKind: "feed" | "supply" };
export function feedItemLabels(horse: Meal, meals: Meal[]): FeedItemLabel[] {
  const known = new Map<string, FeedItemLabel>(((horse.feedItems || []) as FeedItemLabel[]).map((x) => [x.id, x]));
  return ((horse.feeding || []) as Meal[]).flatMap((plan): FeedItemLabel[] => {
    const meal = meals.find((m) => m.id === plan.mealTypeId), old = known.get(plan.mealTypeId);
    return meal ? [{ id: meal.id, name: String(meal.name || ""), unit: feedingMeasure(meal).unit, itemKind: meal.itemKind === "supply" ? "supply" : "feed" }] : old ? [old] : [];
  });
}
/** يحدّث الأسماء على كل خيل تغيّرت أصنافه (حفظ الخيل، وتعديل الصنف، والمزامنة لخيول محفوظة قبل القرار). يعيد true إن تغيّر شيء. `limit`: أقصى عدد خيول في المرة. */
export function refreshFeedItemLabels(horses: Meal[], meals: Meal[], limit = Infinity) {
  let changed = 0;
  for (const horse of horses) {
    const labels = feedItemLabels(horse, meals);
    if (JSON.stringify(labels) === JSON.stringify(horse.feedItems || [])) continue;
    if (labels.length) horse.feedItems = labels; else delete horse.feedItems;
    if (++changed >= limit) break;
  }
  return changed > 0;
}
/** الصنف كما يعرضه برنامج التغذية: وثيقته لمن يقرؤها، وإلا الاسم والوحدة من وثيقة الخيل. */
export function shownFeedItem(horse: Meal, meals: Meal[], mealTypeId: string): Meal | undefined {
  const label = ((horse.feedItems || []) as FeedItemLabel[]).find((x) => x.id === mealTypeId);
  return meals.find((m) => m.id === mealTypeId) || (label && { id: label.id, name: label.name, itemKind: label.itemKind, feedingUnit: label.unit, feedingUnitsPerPurchaseUnit: 1 });
}

/** An item gets a price only from a purchase (or an approved valuation).
 * Until then it can be defined in inventory but not added to a horse's feeding. */
export function feedAvailable(meal: Meal) {
  return Number(meal?.pricePerUnit || 0) > 0;
}

export function feedingUnitPrice(meal: Meal) {
  return (
    Number(meal.pricePerUnit || 0) / feedingMeasure(meal).unitsPerPurchaseUnit
  );
}

/** إسطبلي (العطل 4، ٢٢ ديسمبر): أول «تأكيد المتوفر» يفعّل الصرف التلقائي (feeding_activation)، ونقصه أو زيادته على رصيد موجود فرق جرد
 *  كغيره: نزلت قيمة المخزون 15 ولم تظهر في التقرير. ويُستثنى إدخال رصيد افتتاحي لصنف لم يكن له متوفر: ليس فرقًا ولا ربحًا. */
export const countedDifference = (t: Meal) => t.movementKind === "reconciliation" ||
  (t.movementKind === "feeding_activation" && (Number(t.delta) < 0 || Number(t.previousBalance) > 0));
export type FeedingSlot = { weekday: number; ordinal: number };
export const stockPrecision = (n: number) => Math.round((n + Number.EPSILON) * 1e8) / 1e8;
/** إسطبلي (العطل 97): ثلاث خانات تكفي الكمية من واحد فأكثر، وثلاث بعد أول رقم لما دونه: كان باقي القسمة على وزن الكيس يظهر «109.0000581 كجم». المحفوظ بدقته. */
export const quantityDigits = (value?: number): number => {
  const n = Math.abs(value ?? 0);
  return n >= 1 ? 3 : n > 0 ? Math.min(8, Math.ceil(-Math.log10(n)) + 3) : 8;
};
export const addFeedingDays = (day: string, days: number) =>
  new Date(Date.parse(day + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);
export const previousFeedingDay = (day: string) => addFeedingDays(day, -1);

/** Fixed ordinal weekdays always exist (1..4); a fifth weekday is deliberately not offered. */
export function validateFeedingSchedule(value: unknown, count: number): FeedingSlot[] | undefined {
  if (value === undefined) return undefined; // Existing count-only plans stay estimates until deliberately scheduled.
  if (!Array.isArray(value) || value.length !== count || value.length > 28)
    throw new Error("حدد موعدًا مختلفًا لكل مرة تغذية بالشهر");
  const slots = value.map((slot: any) => {
    if (slot?.weekday === "" || slot?.weekday == null || slot?.ordinal === "" || slot?.ordinal == null)
      throw new Error("أكمل اليوم وترتيبه لكل موعد تغذية");
    const weekday = Number(slot?.weekday), ordinal = Number(slot?.ordinal);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 ||
        !Number.isInteger(ordinal) || ordinal < 1 || ordinal > 4)
      throw new Error("حدد اليوم وترتيبه من الأول إلى الرابع داخل الشهر");
    return { weekday, ordinal };
  });
  if (new Set(slots.map(x => x.weekday + ":" + x.ordinal)).size !== slots.length)
    throw new Error("لا يمكن تكرار موعد التغذية نفسه");
  return slots.sort((a, b) => a.ordinal - b.ordinal || a.weekday - b.weekday);
}

export function scheduledFeedingDates(plan: Meal, month: string): string[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("الشهر غير صحيح");
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  if ((plan.frequency || "daily") === "daily")
    return Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  if (plan.frequency === "weekly") {
    if (!Number.isInteger(plan.weekday) || plan.weekday < 0 || plan.weekday > 6) return [];
    const first = 1 + (plan.weekday - new Date(month + "-01T12:00:00Z").getUTCDay() + 7) % 7;
    const dates = [];
    for (let d = first; d <= length; d += 7) dates.push(month + "-" + String(d).padStart(2, "0"));
    return dates;
  }
  if (!Array.isArray(plan.schedule) || !plan.schedule.length) return [];
  const firstWeekday = new Date(month + "-01T12:00:00Z").getUTCDay();
  return plan.schedule.map((slot: FeedingSlot) => {
    const day = 1 + (slot.weekday - firstWeekday + 7) % 7 + (slot.ordinal - 1) * 7;
    return `${month}-${String(day).padStart(2, "0")}`;
  }).sort();
}

export function feedingOnDate(plan: Meal, day: string) {
  return (plan.frequency || "daily") === "daily" || scheduledFeedingDates(plan, day.slice(0, 7)).includes(day);
}

export function horsePresentOn(horse: Meal, day: string) {
  if (horse.status === "archived" && !horse.exitDate && !horse.stayPeriods?.length) return false;
  const periods = horse.stayPeriods?.length ? horse.stayPeriods :
    [{ entryDate: horse.entryDate || "0000-00-00", exitDate: horse.exitDate }];
  return periods.some((p: Meal) => String(p.entryDate || "0000-00-00").slice(0, 10) <= day &&
    (!p.exitDate || String(p.exitDate).slice(0, 10) >= day));
}

export function feedingAtDate(horse: Meal, day: string): Meal[] {
  if (!horse.feedingHistory?.length) return horse.feeding || [];
  const versions = horse.feedingHistory.filter((v: Meal) => v.from <= day)
    .sort((a: Meal, b: Meal) => a.from.localeCompare(b.from) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
  return versions.at(-1)?.feeding || [];
}

export function feedingSkipped(horse: Meal, mealTypeId: string, day: string) {
  return !!horse.feedingSkips?.some((skip: Meal) => skip.mealTypeId === mealTypeId && skip.date === day);
}

/** Explicit classification wins. Exact legacy names preserve existing feed-purchase records. */
export function expenseFeedMeal(expense: Meal, meals: Meal[]) {
  if (expense.expenseKind === "operating") return undefined;
  if (expense.expenseKind === "feed_purchase")
    return meals.find((m) => m.id === expense.mealTypeId);
  const name = String(expense.name || "")
    .trim()
    .replace(/\s+/g, " ");
  // إسطبلي (T-132 ب، P-051): صنفان بالاسم نفسه أحدهما مؤرشف: المصروف للمعروض.
  const named = meals.filter((m) => String(m.name || "").trim().replace(/\s+/g, " ") === name);
  return named.find((m) => !m.archived) || named[0];
}
