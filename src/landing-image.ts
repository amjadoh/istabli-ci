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
