import { ar } from "./ar";
import { en } from "./en";
export type Language = "ar" | "en";
export const languageKey = "stables.language";
export function selectLanguage(saved: unknown, device: string): Language {
  if (saved === "ar" || saved === "en") return saved;
  return /^ar(?:-|$)/i.test(device) ? "ar" : "en";
}
function initialLanguage(): Language {
  if (typeof window === "undefined") return "ar";
  let saved: string | null = null;
  try { saved = localStorage.getItem(languageKey); } catch { /* Browser storage unavailable. */ }
  return selectLanguage(saved, navigator.language);
}
export const language = initialLanguage();
export const direction = language === "ar" ? "rtl" : "ltr";
if (typeof document !== "undefined") {
  document.documentElement.lang = language;
  document.documentElement.dir = direction;
}
export function pluralCategory(count:number, locale:Language=language) {
  return new Intl.PluralRules(locale).select(count);
}
const englishSingular: Partial<Record<keyof typeof ar, string>> = {
  "datesRemaining": "date remaining ·",
  "horses2": "horse",
  "horsesWithIncompleteFeedData": "horse has incomplete feed data.",
  "horsesWhoseCostsExceedIncome": "horse’s costs exceed its income.",
  "expensesForThisPeriodRemainUnpaid": "expense for this period remains unpaid.",
  "horsesThroughMonthEndIncludingPreviousDues": "horse · Through month-end, including previous dues",
  "days": "day",
  "days2": "day",
  "times": "time",
  "times2": "time",
  "timesPerMonth": "time per month",
  "AppText9": "÷ {value1} horse during the month",
  "servicesuiText13": "{value1} minute",
  "serviceText2": "Wait {value1} second before sending again",
  "signinuiText1": "Resend after {value1} second",
  "stableadminuiText2": " {value1} record was retained because you edited it or other records depend on it.",
  "notificationsText3": "Message added to notifications for {value1} member",
  "freeCancellationHours": "Free cancellation until {hours} hour before",
  "servicesuiText10": "Cancellation is free if made at least {value1} hour before the appointment.",
  "moveDeadline": "You can change a confirmed booking at least {hours} hour before it starts.",
  "cancelDeadline": "Cancellation is free if made at least {hours} hour before the appointment.",
  "followupuiText4": "{value1} day",
  "followupuiText5": "{value1} day",
  "signinuiText2": "At least {value1} character",
  "accountauthText1": "Use a password with at least {value1} character.",
  "accountauthText2": "Name too long. Enter up to {value1} character.",
  "accountauthText3": "Too short. Enter at least {value1} character."
};

export function countForm(key: keyof typeof ar, count: number, locale: Language = language): string {
  if (locale === "ar") return ar[key];
  return pluralCategory(count, "en") === "one" ? englishSingular[key] ?? en[key] : en[key];
}

export function translate(locale: Language, key: keyof typeof ar, params: Record<string,string | number> = {}) {
  // Formatted counts can include directional isolation around the digits.
  const count = params.hours ?? params.value1;
  const template = locale === "en" && count !== undefined && englishSingular[key]
    ? countForm(key, Number(String(count).replace(/[\u2066\u2069]/g, "")), locale)
    : (locale === "ar" ? ar : en)[key];
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
}
export function t(key: keyof typeof ar, params?: Record<string,string | number>) {
  return translate(language,key,params);
}

const keysByArabic = new Map<string,keyof typeof ar>((Object.keys(ar) as (keyof typeof ar)[]).map(key=>[ar[key],key]));
/** Only for system labels returned by domain calculations or previous app versions. */
export function systemLabel(text:string) {
  const key=keysByArabic.get(text);
  return language==="en" && key ? t(key) : text;
}
export function costReason(reason:string){
  const split=reason.indexOf(": ");
  return split<0 ? systemLabel(reason) : systemLabel(reason.slice(0,split))+reason.slice(split);
}
