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

/** \u0625\u0633\u0637\u0628\u0644\u064a (\u0641\u062d\u0635 TestSprite D13-\u062f): \u0639\u062f\u062f \u0627\u0644\u0633\u0627\u0639\u0627\u062a \u0628\u0627\u0644\u0639\u0631\u0628\u064a\u0629 \u0628\u062d\u0633\u0628 \u0627\u0644\u0639\u062f\u062f \u0648\u0627\u0644\u0645\u0648\u0636\u0639: \u00ab\u0633\u0627\u0639\u062a\u0627\u0646\u00bb \u0631\u0641\u0639\u064b\u0627 \u0648\u00ab\u0633\u0627\u0639\u062a\u064a\u0646\u00bb \u0628\u0639\u062f \u062d\u0631\u0641 \u062c\u0631 \u0623\u0648 \u0638\u0631\u0641\u060c
 *  \u0648\u00ab6 \u0633\u0627\u0639\u0627\u062a\u00bb \u0645\u0646 3 \u0625\u0644\u0649 10\u060c \u0648\u00ab12 \u0633\u0627\u0639\u0629\u00bb \u0641\u0645\u0627 \u0641\u0648\u0642. \u0627\u0644\u0633\u0627\u0639\u0629 \u0627\u0644\u0648\u0627\u062d\u062f\u0629 \u062a\u0628\u0642\u0649 \u0643\u0645\u0627 \u0643\u0627\u0646\u062a. */
export function arabicHours(count: number, genitive = false) {
  if (count === 2) return genitive ? "\u0633\u0627\u0639\u062a\u064a\u0646" : "\u0633\u0627\u0639\u062a\u0627\u0646";
  const rest = count % 100;
  return `${count} ${rest >= 3 && rest <= 10 ? "\u0633\u0627\u0639\u0627\u062a" : "\u0633\u0627\u0639\u0629"}`;
}

export function translate(locale: Language, key: keyof typeof ar, params: Record<string,string | number> = {}) {
  // Formatted counts can include directional isolation around the digits.
  const count = params.hours ?? params.value1;
  const template = locale === "en" && count !== undefined && englishSingular[key]
    ? countForm(key, Number(String(count).replace(/[\u2066\u2069]/g, "")), locale)
    : (locale === "ar" ? ar : en)[key];
  // \u00ab{hours} \u0633\u0627\u0639\u0629\u00bb \u0641\u064a \u0627\u0644\u0646\u0635\u0648\u0635 \u0627\u0644\u0639\u0631\u0628\u064a\u0629 \u0623\u0639\u0644\u0627\u0647 \u064a\u0635\u064a\u0631 \u0627\u0644\u0639\u062f\u062f \u0628\u0635\u064a\u063a\u062a\u0647 \u0648\u0645\u0648\u0636\u0639\u0647 (\u0627\u0644\u0645\u0639\u0627\u0645\u0644\u0627\u062a \u0643\u0645\u0627 \u0647\u064a \u0641\u064a \u0627\u0644\u0644\u063a\u062a\u064a\u0646).
  const form = locale === "ar" ? arabicHoursForm[key] : undefined;
  const text = form ? template.replace(/\{(hours|value1)\} \u0633\u0627\u0639\u0629/, () => arabicHours(Number(String(count).replace(/[\u2066\u2069]/g, "")), form === "gen")) : template;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
}
/** \u0645\u0648\u0636\u0639 \u0639\u062f\u062f \u0627\u0644\u0633\u0627\u0639\u0627\u062a \u0641\u064a \u0643\u0644 \u0646\u0635: \u00abgen\u00bb \u0628\u0639\u062f \u00ab\u0642\u0628\u0644\u00bb \u0623\u0648 \u00ab\u0628\u0640\u00bb\u060c \u0648\u00abnom\u00bb \u0641\u0627\u0639\u0644\u064b\u0627 \u0623\u0648 \u0648\u062d\u062f\u0647. */
const arabicHoursForm: Partial<Record<keyof typeof ar, "gen" | "nom">> = {
  freeCancellationHours: "gen", servicesuiText10: "gen", cancelDeadline: "gen", moveDeadline: "nom", timeHours: "nom",
};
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
