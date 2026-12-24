// إسطبلي (D-134 «قاعدة واحدة لكل رقم»، الحكم 1): مبلغ تغيّر بعد إقفال شهره (دفعة أُلغيت أو صُحّحت، رسوم أُعفي منها، شراء صُحّح فتغيّرت تكلفة صرفه، إيواء شهر
// مقفل سُجّل بعده) يبقى في شهره بقيمته وقت الإقفال، مقفلًا كان أو مفتوحًا للتعديل، وما تغيّر منه في شهر تسويته. كانت القاعدة مكتوبة صحيحة للزوار ورسوم الحجز وحدها،
// وغيرها يحسب التسوية مرتين متى فُتح الشهر.
import { businessDay } from "./dates";

export type Entry = { day: string; cents: number; /** تسوية بعد إقفال شهر المبلغ. */ settled?: true };
const total = (list: Entry[]) => list.reduce((n, x) => n + x.cents, 0);
/** قيود المبلغ بأيامها: ما بقي منه في يومه، وكل تسوية في يومها. `now` قيمته الحالية (صفر إن أُلغي)، فمجموع القيود قيمته الحالية دائمًا. */
export const settledEntries = (day: string, now: number, settled: Entry[] = []): Entry[] =>
  [{ day, cents: now - total(settled) }, ...settled.map((x) => ({ ...x, settled: true as const }))];
/** قيود مبلغ يُلغى كله: `gone` أُلغي، و`reversedOn` يوم إلغائه إن كان شهره مقفلًا يومها. بلا `reversedOn` يزول من يومه. */
export const voidableEntries = (day: unknown, cents: number, gone: boolean, reversedOn?: unknown): Entry[] =>
  !gone ? settledEntries(businessDay(day), cents) : reversedOn ? settledEntries(businessDay(day), 0, [{ day: businessDay(reversedOn), cents: -cents }]) : [];
/** مجموع قيود شهر، بالهللة. */
export const monthCents = (list: Entry[], month: string) => total(list.filter((x) => x.day.slice(0, 7) === month));
/** هل المبلغ قائم يوم `day`؟ ما أُلغي بعد إقفال شهره يبقى قائمًا حتى يوم إلغائه. */
export const standsOn = (gone: boolean, reversedOn: unknown, day: string) => !gone || businessDay(reversedOn) > day;
