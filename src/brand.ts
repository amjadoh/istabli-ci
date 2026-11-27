import type { CSSProperties } from "react";
import brand from "../brand.json";

/** الاسم الظاهر والألوان: من ملف واحد (brand.json). لا تكتب الاسم في مكان آخر. */
export const BRAND = brand as { name: string; latinName: string; tagline: string; logo: string; colors: Record<string, Record<string, string>> };

export function brandAccentStyle(theme: string) {
  const { accent, accentInk, accentSoft } = BRAND.colors[theme];
  return { "--gold": accent, "--gold-ink": accentInk, "--gold-soft": accentSoft } as CSSProperties;
}
