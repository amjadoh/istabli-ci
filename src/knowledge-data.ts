import type { ar } from "./i18n/ar";
// إسطبلي: مقالات «معرفة الخيل» العامة (‎/knowledge‎): بنية واحدة للغتين، والنصوص مفاتيح في القاموسين (kn…).
// معلومات عامة بلا كميات ولا جرعات ولا جداول ملزمة ولا أسعار؛ مقالتا التغذية وأول درس تنتهيان بسطر يُحيل القرار للمختص.
// ما يحتاج تأكيد أمجد قبل اعتماد كل مقال مسجل خارج المستودع (dl/knowledge-review.md).

type Key = keyof typeof ar;
export type Article = { id: string; title: Key; summary: Key; paragraphs: Key[]; note?: Key };
const article = (id: string, prefix: string, paragraphs: number, note = false): Article => ({
  id, title: `${prefix}Title` as Key, summary: `${prefix}Summary` as Key,
  paragraphs: Array.from({ length: paragraphs }, (_, index) => `${prefix}P${index + 1}` as Key),
  ...(note ? { note: `${prefix}Note` as Key } : {}),
});
export const ARTICLES: Article[] = [
  article("boarding", "knBoard", 4),
  article("feeding", "knFeed", 4, true),
  article("first-lesson", "knLesson", 5, true),
  article("choosing", "knChoose", 5),
  article("statement", "knStatement", 5),
  article("record", "knRecord", 5),
];
/** المقالات الثلاث في شريط الصفحة الرئيسية للحاسب. */
export const KNOWLEDGE_STRIP = ["choosing", "boarding", "statement"] as const;
export const articleAnchor = (id: string) => `kn-${id}`;
export const articleHref = (id: string) => `/knowledge#${articleAnchor(id)}`;
