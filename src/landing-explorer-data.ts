import type { Language } from "./i18n";
import type { ar } from "./i18n/ar";
// إسطبلي: بيانات «مستكشف التطبيق» في الصفحة الرئيسية للحاسب (src/landing-explorer.tsx): لكل حساب إمكاناته وشاشتها الحقيقية.
// منطق خالص بلا واجهة، يغطيه tests/wide-web.test.ts (العدد ٧/٤/٣، ووجود صورة كل إمكانية باللغتين).
// صور الموقع صور نسخة المتصفح؛ شاشات الجوال في قسم «إسطبلي على جوالك» وحده (PHONE_SCREENS).
// لا تُذكر هنا إلا إمكانات موجودة فعلًا في التطبيق (src/role-navigation.tsx و docs/جدول-الصفات.md).

export type ExplorerAudience = "stable" | "owner" | "visitor";
type Key = keyof typeof ar;
export type Capability = {
  id: string;
  title: Key;
  text: Key;
  points: [Key, Key, Key];
};
const capability = (id: string, prefix: string): Capability => ({
  id,
  title: `${prefix}Title` as Key, text: `${prefix}Text` as Key,
  points: [`${prefix}P1` as Key, `${prefix}P2` as Key, `${prefix}P3` as Key],
});

export const EXPLORER_ORDER: ExplorerAudience[] = ["stable", "owner", "visitor"];
export const EXPLORER: Record<ExplorerAudience, Capability[]> = {
  stable: [
    capability("home", "lwS1"),
    capability("horses", "lwS2"),
    capability("dues", "lwS3"),
    capability("inventory", "lwS4"),
    capability("reports", "lwS5"),
    capability("services", "lwS6"),
    capability("invites", "lwS7"),
  ],
  owner: [
    capability("horses", "lwO1"),
    capability("statement", "lwO2"),
    capability("requests", "lwO3"),
    capability("alerts", "lwO4"),
  ],
  visitor: [
    capability("directory", "lwV1"),
    capability("page", "lwV2"),
    capability("bookings", "lwV3"),
  ],
};

/**
 * إسطبلي (الجولة ٢٨): لقطات الموقع بمظهرين بالأسماء نفسها: الداكن «قهوة» في public/landing/<اللغة>/ كما كان،
 * والفاتح «كريمي» في public/landing/<اللغة>/light/. الصفحة تختار مجموعة المظهر المرسوم (useDrawnTheme) وتتبدل معه فورًا كالشعار.
 */
export type ShotTheme = "light" | "dark";
const landingDir = (language: Language, theme: ShotTheme) => `/landing/${language}${theme === "light" ? "/light" : ""}`;

/**
 * صورة الإمكانية: لقطة من نسخة المتصفح نفسها (الموقع يعرض صور الموقع)، بلغة الواجهة ومظهرها.
 * تُلتقط من التطبيق الحالي بالبيانات التجريبية بالسكربت scripts/tour-shots.mjs إلى public/landing/<اللغة>/[light/]web.
 */
export function explorerImage(audience: ExplorerAudience, item: Capability, language: Language, theme: ShotTheme = "dark"): string {
  return `${landingDir(language, theme)}/web/${audience}-${item.id}.jpg`;
}
/** النسخة المصغّرة (٧٢٠×٤٥٠) من اللقطة نفسها، لمستكشف موقع الجوال (srcset). يصنعها السكربت نفسه في public/landing/<اللغة>/[light/]web-720. */
export function explorerSmallImage(audience: ExplorerAudience, item: Capability, language: Language, theme: ShotTheme = "dark"): string {
  return `${landingDir(language, theme)}/web-720/${audience}-${item.id}.jpg`;
}
/** لقطة نسخة المتصفح في إطار المتصفح بالتعريف (رئيسية مالك الإسطبل)، بلغة الواجهة ومظهرها. */
export const heroWebImage = (language: Language, theme: ShotTheme = "dark") => `${landingDir(language, theme)}/web/stable-home.jpg`;

/** شاشات الجوال في قسم «{الاسم} على جوالك» (public/landing/<اللغة>/[light/]phone)، وعنوان كل منها من عناوين الإمكانات. */
export const PHONE_SCREENS: { file: string; title: Key }[] = [
  { file: "home", title: "lwS1Title" },
  { file: "horses", title: "lwS2Title" },
  { file: "statement", title: "lwO2Title" },
  { file: "bookings", title: "lwV3Title" },
];
export const phoneImage = (file: string, language: Language, theme: ShotTheme = "dark") => `${landingDir(language, theme)}/phone/${file}.jpg`;
