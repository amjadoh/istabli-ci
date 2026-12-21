import type { CSSProperties } from "react";
import brand from "../brand.json";

/** الاسم الظاهر والألوان: من ملف واحد (brand.json). لا تكتب الاسم في مكان آخر. */
export const BRAND = brand as { name: string; latinName: string; tagline: string; logo: string; colors: Record<string, Record<string, string>> };

export function brandAccentStyle(theme: string) {
  const { accent, accentInk, accentSoft, ink, paper, surface, surface2, line, ok, danger } = BRAND.colors[theme];
  const {metalTop,metalBottom,metalEdge} = BRAND.colors[theme];
  return { "--metal-top":metalTop,"--metal-bottom":metalBottom,"--metal-edge":metalEdge,"--brand-edge": accent, "--gold": ink, "--gold-ink": accentInk, "--gold-soft": accentSoft,
    "--ink": ink, "--muted": ink, "--paper": paper, "--line": line, "--surface": surface, "--surface-2": surface2,
    "--status-good": ok, "--status-bad": danger } as CSSProperties;
}
