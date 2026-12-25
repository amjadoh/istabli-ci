// إسطبلي (الجولة ٢٥): أسماء القيم المخزنة (حالة الخيل والطلب، وتكرار المصروف، وحالة الدفعة) بكلمات الشاشة نفسها.
// الشاشات والتصدير (Excel) يقرآن من هنا، فلا تصل قيمة خام مثل boarding أو monthly أو collected إلى الملف.
import { language, translate, type Language } from "./i18n";
import type { ar } from "./i18n/ar";

type Key = keyof typeof ar;
const read = (keys: Record<string, Key>, locale: Language) =>
  Object.fromEntries(Object.entries(keys).map(([value, key]) => [value, translate(locale, key)])) as Record<string, string>;

const STATUS: Record<string, Key> = {
  boarding: "boarding3",
  boarding_breeding: "boardingAndBreeding",
  private: "stableOwned",
  archived: "archived2",
  pending: "pendingReview",
  reviewing: "underReview",
  awaiting_owner_approval: "awaitingOwnerApproval",
  approved: "registered",
  rejected: "declined",
};
const FREQUENCY: [string, Key][] = [["once", "once"], ["daily", "daily2"], ["weekly", "weekly2"], ["monthly", "monthly2"]];
const RECEIPT: Record<string, Key> = { collected: "recorded", void: "cancelled", replaced: "corrected" };

/** حالة الخيل وطلب الإيواء ونوعه، كما تظهر في بطاقة الخيل والطلبات. */
export const statusLabels = (locale: Language = language) => read(STATUS, locale);
/** خيارات تكرار المصروف بترتيبها في النموذج. */
export const expenseFrequencies = (locale: Language = language): [string, string][] =>
  FREQUENCY.map(([value, key]) => [value, translate(locale, key)]);
export const expenseFrequencyLabel = (value: string, locale: Language = language) =>
  expenseFrequencies(locale).find(([key]) => key === value)?.[1] || value;
/** حالة سند الدفعة كما في كشف الحساب: مسجلة، ملغاة، تم تصحيحها. */
export const receiptStatusLabel = (value: string, locale: Language = language) =>
  RECEIPT[value] ? translate(locale, RECEIPT[value]) : value;
/** إسطبلي (D-139): اسم سبب خروج الخيل، للنموذج وبطاقة الخيل. */
export const EXIT_REASON_TEXT = { customer_request: "ownerRequest", sale: "exitSale", transfer: "exitTransfer", death: "death", other: "exitOther" } as const;
