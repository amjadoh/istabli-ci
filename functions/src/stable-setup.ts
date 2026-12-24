// إسطبلي (الجولة ٢٧): إعدادات «جهّز إسطبلك» للإيواء، و«رصيد سابق» على الخيل.
import type { State, Row } from "./domain";

export type BoardingDueTiming = "start" | "end" | "owner_choice";
export const DUE_TIMINGS: readonly BoardingDueTiming[] = ["start", "end", "owner_choice"];
export const BASES = ["full_month", "per_day"] as const;

/** إعدادات الإيواء المحفوظة للإسطبل. فارغة إن لم يُجهَّز الإسطبل بعد (السلوك السابق: «آخر كل شهر» و«الشهر كاملًا»). */
export function stableSetup(s: Pick<State, "settings">) {
  const rows = (s.settings || []) as Row[];
  const timing = rows.find((x) => DUE_TIMINGS.includes(x.boardingDueTiming))?.boardingDueTiming as BoardingDueTiming | undefined;
  const basis = rows.find((x) => (BASES as readonly string[]).includes(x.boardingBasis))?.boardingBasis as (typeof BASES)[number] | undefined;
  return { dueTiming: timing || "", basis: basis || "" } as { dueTiming: BoardingDueTiming | ""; basis: (typeof BASES)[number] | "" };
}

/** الموعد الذي يُفترض لخيل جديد: موعد الإسطبل إن كان ثابتًا، وإلا «آخر كل شهر» (الخيار الثالث يختاره مالك الخيل). */
export function defaultHorseTiming(s: Pick<State, "settings">): "start" | "end" {
  return stableSetup(s).dueTiming === "start" ? "start" : "end";
}

export const OPENING_ITEM_ID = "opening_balance";
/** تاريخ «رصيد سابق حتى …»: آخر يوم قبل شهر بداية احتساب رسوم الإيواء، فيظهر متأخرًا من أول يوم. */
export function openingBalanceDate(billingStart: string) {
  const [y, m] = billingStart.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}
/** يجوز «رصيد سابق» لخيل تبدأ رسوم إيوائه بعد شهر دخوله: ما قبل البداية لا يُحتسب شهرًا شهرًا. */
export function openingBalanceAllowed(entryDate: string, billingStart: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(entryDate || "") && /^\d{4}-\d{2}/.test(billingStart || "") &&
    billingStart.slice(0, 7) > entryDate.slice(0, 7);
}
