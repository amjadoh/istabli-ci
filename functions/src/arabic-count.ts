/**
 * إسطبلي (D-127): العدد ومعدوده بالعربية، دالة واحدة لكل التطبيق (الخادم والواجهة): «ساعة واحدة»، «ساعتان» (وبعد حرف جر أو ظرف «ساعتين»)،
 * «6 ساعات»، «11 ساعة»، «12 يومًا»، «100 يوم»، «103 أيام».
 */
type Forms = readonly [one: string, two: string, twoGenitive: string, few: string, many: string, hundred: string];
export const COUNT_NOUNS = {
  second: ["ثانية واحدة", "ثانيتان", "ثانيتين", "ثوانٍ", "ثانية", "ثانية"],
  minute: ["دقيقة واحدة", "دقيقتان", "دقيقتين", "دقائق", "دقيقة", "دقيقة"],
  hour: ["ساعة واحدة", "ساعتان", "ساعتين", "ساعات", "ساعة", "ساعة"],
  day: ["يوم واحد", "يومان", "يومين", "أيام", "يومًا", "يوم"],
  month: ["شهر واحد", "شهران", "شهرين", "أشهر", "شهرًا", "شهر"],
  time: ["مرة واحدة", "مرتان", "مرتين", "مرات", "مرة", "مرة"],
  session: ["جلسة واحدة", "جلستان", "جلستين", "جلسات", "جلسة", "جلسة"],
  horse: ["خيل واحد", "خيلان", "خيلين", "خيول", "خيلًا", "خيل"],
  person: ["شخص واحد", "شخصان", "شخصين", "أشخاص", "شخصًا", "شخص"],
  member: ["عضو واحد", "عضوان", "عضوين", "أعضاء", "عضوًا", "عضو"],
  request: ["طلب واحد", "طلبان", "طلبين", "طلبات", "طلبًا", "طلب"],
  booking: ["حجز واحد", "حجزان", "حجزين", "حجوزات", "حجزًا", "حجز"],
  appointment: ["موعد واحد", "موعدان", "موعدين", "مواعيد", "موعدًا", "موعد"],
  expense: ["مصروف واحد", "مصروفان", "مصروفين", "مصروفات", "مصروفًا", "مصروف"],
  record: ["سجل واحد", "سجلان", "سجلين", "سجلات", "سجلًا", "سجل"],
  letter: ["حرف واحد", "حرفان", "حرفين", "أحرف", "حرفًا", "حرف"],
} as const satisfies Record<string, Forms>;
export type CountNoun = keyof typeof COUNT_NOUNS;
/** إسطبلي (س-47): الباء تلتصق بالمعدود المكتوب كلمة: «بساعتين» و«بساعة واحدة»، وتبقى «بـ 6 ساعات» قبل الرقم. */
export const joinBy = (text: string) => text.replace(/بـ (?=[\u0621-\u064a])/g, "ب");
/** `text`: الرقم كما يُعرض (بفاصل الآلاف أو معزول الاتجاه). `genitive`: العدد بعد حرف جر أو ظرف («قبل»، «عن»، «بعد») أو مفعول به. */
export function arabicCount(count: number, noun: CountNoun, { genitive = false, text = String(count) }: { genitive?: boolean; text?: string } = {}): string {
  const [one, two, twoGenitive, few, many, hundred] = COUNT_NOUNS[noun];
  if (count === 1) return one;
  if (count === 2) return genitive ? twoGenitive : two;
  const rest = Math.floor(Math.abs(count)) % 100;
  return `${text} ${count === 0 || rest < 3 ? hundred : rest <= 10 ? few : many}`;
}
