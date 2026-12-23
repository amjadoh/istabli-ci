// إسطبلي (الجولة ٢٥، قرار أمجد د٢): حالة الصافي ثلاث كلمات: «فائض» و«عجز» و«توازن».
// «توازن» حين يساوي الصافي صفرًا بالهللة، وتُكتب بلا مبلغ. لا «تعادل» ولا «فائض 0».
// لا يغيّر هذا الملف أي حساب؛ يقرأ الصافي كما حسبه مصدره ويختار الكلمة فقط.
import { language, translate, type Language } from "./i18n";

export type NetState = "surplus" | "shortfall" | "balanced";

/** حالة الصافي بالهللة: صفر هللة «توازن»، والسالب «عجز»، والموجب «فائض». */
export function netState(net: number): NetState {
  const cents = Math.round(net * 100);
  return cents === 0 ? "balanced" : cents < 0 ? "shortfall" : "surplus";
}

/** «فائض 1,200 ر.س» أو «عجز 300 ر.س» أو «توازن» بلا مبلغ. */
export function netWords(net: number, amount: (absolute: number) => string, locale: Language = language): string {
  const state = netState(net);
  if (state === "balanced") return translate(locale, "breakEven");
  return translate(locale, state === "shortfall" ? "shortfall" : "surplus") + " " + amount(Math.abs(net));
}
