// تجربة الحجم: بيانات مختلَقة للإسطبلات (أسماء عربية، مدن وأحياء سعودية، وصف، رابط خرائط، شعار PNG صغير مولَّد).
// كل اسم يحمل «تجربة NN» ليُعرف عند التنظيف أنه من حسابات التجربة الوهمية.
import { deflateSync } from "node:zlib";

const KINDS = ["إسطبل", "مربط"];
// كلمة مميِّزة لكل إسطبلين (يُبحث بها في دليل الإسطبلات).
const WORDS = ["الفرسان", "الأصايل", "الصافنات", "العاديات", "الميدان", "السروج", "الوجيه", "الدهماء", "الكحيلة", "الصقلاوية",
  "الحمدانية", "الهدباء", "الشويمة", "المعنقية", "الجلفة", "الريشة", "الغدير", "السنابك", "الصهيل", "المضمار",
  "الرمّاح", "البيرق", "الخيّالة", "العنان", "الركاب"];
const PLACES: [city: string, district: string, lat: number, lng: number][] = [
  ["الرياض", "الثمامة", 25.02, 46.72], ["الرياض", "الدرعية", 24.75, 46.54], ["الرياض", "العمارية", 24.82, 46.44], ["الرياض", "الجنادرية", 24.95, 46.85],
  ["جدة", "أبحر الشمالية", 21.77, 39.1], ["جدة", "ذهبان", 21.93, 39.12], ["جدة", "عسفان", 21.9, 39.36],
  ["الدمام", "العزيزية", 26.3, 50.15], ["الخبر", "العزيزية", 26.17, 50.2], ["الطائف", "الهدا", 21.36, 40.28], ["الطائف", "الشفا", 21.07, 40.31],
  ["أبها", "السودة", 18.27, 42.37], ["بريدة", "الصباخ", 26.33, 43.95], ["عنيزة", "الوادي", 26.09, 43.99], ["حائل", "النقرة", 27.5, 41.7],
  ["تبوك", "المروج", 28.4, 36.57], ["المدينة المنورة", "العزيزية", 24.42, 39.55], ["مكة المكرمة", "الشرائع", 21.47, 39.95], ["الأحساء", "الهفوف", 25.38, 49.59],
  ["الخرج", "السيح", 24.15, 47.3], ["المجمعة", "الفيصلية", 25.9, 45.35], ["نجران", "الفهد", 17.5, 44.13], ["جازان", "الروضة", 16.89, 42.56],
  ["ينبع", "الشرم", 24.1, 38.05], ["الجبيل", "الفناتير", 27.1, 49.6],
];
const OFFERS = ["إيواء شهري ورعاية يومية", "دروس ركوب للمبتدئين والأطفال", "تدريب قفز الحواجز", "جولات في المزرعة وتعرّف على الخيل",
  "تأهيل الخيل العربية للعروض", "رحلات فروسية في البر"];

export type StablePlan = { name: string; word: string; city: string; district: string; description: string; mapUrl: string; phone: string };
export function stablePlan(index: number): StablePlan {
  const word = WORDS[index % WORDS.length], kind = KINDS[Math.floor(index / WORDS.length) % KINDS.length];
  const [city, district, lat, lng] = PLACES[(index * 7) % PLACES.length];
  const nn = String(index + 1).padStart(2, "0");
  return {
    name: `${kind} ${word} — تجربة ${nn}`, word, city, district,
    description: `${OFFERS[index % OFFERS.length]}، و${OFFERS[(index + 2) % OFFERS.length]} في ${district} بمدينة ${city}. (بيانات تجربة ${nn})`,
    mapUrl: `https://www.google.com/maps?q=${(lat + index * 0.001).toFixed(6)},${(lng + index * 0.001).toFixed(6)}`,
    phone: `0555${String(100000 + index * 37).slice(-6)}`,
  };
}
export const BOARDING_TERMS = (name: string) =>
  `شروط الإيواء في ${name}:\n١. تُدفع رسوم الإيواء أول كل شهر.\n٢. يلتزم المالك بتحصينات الخيل وأوراقه.\n٣. إنهاء الإيواء بإشعار قبل ثلاثين يومًا.`;
export const VISIT_TERMS = (name: string) =>
  `شروط الزيارة والحجز في ${name}:\n١. الحضور قبل الموعد بعشر دقائق.\n٢. الأطفال بمرافقة ولي أمر.\n٣. الالتزام بتعليمات المدرب وارتداء الخوذة.`;

// ---------- شعار PNG صغير مولَّد (بلا ملفات صور في المستودع) ----------
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(bytes: Uint8Array) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
/** شعار 48×48: دائرة بلون يتبع رقم الإسطبل على خلفية فاتحة. يعيد data URL كما يرسله التطبيق. */
export function logoPng(seed: number, size = 48): string {
  const hue = (seed * 47) % 360, rgb = hsl(hue, 0.55, 0.42), bg = [246, 241, 232];
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const inside = (x - size / 2 + 0.5) ** 2 + (y - size / 2 + 0.5) ** 2 < (size * 0.42) ** 2;
      const stripe = inside && Math.abs(x - y + (seed % 7) - 3) < 3;
      const color = stripe ? bg : inside ? rgb : bg;
      raw.set(color, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]);
  return `data:image/png;base64,${png.toString("base64")}`;
}
function hsl(h: number, s: number, l: number) {
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
