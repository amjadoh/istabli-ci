import captures from "./help-captures.json";
import type { Language } from "./i18n";

const previews = {
  "stable-horses":"admin-add-horse", "stable-feed":"admin-stock",
  "stable-expenses":"admin-expense", "stable-collect":"admin-payment",
  "owner-horses":"owner-horses", "owner-account":"owner-statement",
} as const;

export function landingImage(name:string, language:Language, pending=captures.pending) {
  if (language==="ar") return "/tour/"+name+".jpg";
  if (pending) return "/brand/mare.jpg";
  if (Object.hasOwn(previews,name)) return "/help/en/"+previews[name as keyof typeof previews]+".webp";
  return "/tour/en/"+name+".jpg";
}

/**
 * إسطبلي (الجولة ٢٨): صورة الشريحة بمظهر الشاشة: لقطات public/tour[/en] بالداكن «قهوة» كما كانت،
 * ونظيرتها بالفاتح «كريمي» بالاسم نفسه في public/tour[/en]/light. صور التعليمات وصورة الفرس البديلة واحدة للمظهرين.
 */
export function landingShot(name:string, language:Language, theme:"light"|"dark") {
  const src = landingImage(name, language);
  return theme==="light" ? src.replace(/^\/tour\/(en\/)?/, "/tour/$1light/") : src;
}
