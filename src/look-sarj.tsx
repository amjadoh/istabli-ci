import type { ReactNode } from "react";
import { displayAmount } from "./format";
import { t } from "./i18n";

/** إسطبلي (T-141): خياطة السرج حول بطاقة الرقم الأهم. واحدة في الشاشة. زخرفة لا يقرؤها القارئ. */
export const Stitch = () => <svg className="sj-stitch" width="0" height="0" aria-hidden="true" focusable="false"><rect width="100%" height="100%" rx="9" /></svg>;

/** حجم الرقم الكبير بعدد خاناته، بثلاث درجات ثابتة. لا حجم يتبع عرض المربع (D-133: أندرويد يضربه في خط الجوال). */
export const bigSize = (text: string) => { const n = text.replace(/[^\d.,−-]/g, "").length; return n <= 8 ? "sj-l" : n <= 10 ? "sj-m" : "sj-s"; };

/** مبلغ كبير: الهللات أصغر من الريالات و«ر.س» صغيرة خافتة. النص نفسه بحروفه (displayAmount ثم sar2)، فلا يتغير ما يقرؤه القارئ ولا ما يُنسخ. */
export function Amount({ value, currency = true }: { value: unknown; currency?: boolean }) {
  const text = displayAmount(value), dot = text.lastIndexOf(".");
  return <span className="sj-amt">{dot < 0 ? text : <>{text.slice(0, dot)}<span className="sj-dec">{text.slice(dot)}</span></>}{currency && <Currency />}</span>;
}
/** «ر.س» الصغيرة، بمسافتها غير المنكسرة. */
export const Currency = () => <small className="sj-cur">{t("sar2")}</small>;

/** تسمية من القاموس معها فاصل «·» في أولها أو آخرها: يبقى الفاصل للقارئ، ولا يُرسم حين يصير الاسم فوق عموده أو في طرف سطره. */
export function Label({ text }: { text: string }) {
  const [, before, name, after] = /^(· )?(.*?)( ·)?$/.exec(text)!;
  return <>{before && <span className="visually-hidden">{before}</span>}{name}{after && <span className="visually-hidden">{after}</span>}</>;
}

/** أيقونات النموذج المعتمد (D-144). التقويم بلا قوس الحذوة الذي في النموذج: لا يُرسم شيء يشبه شعار إسطبلي (D-137). */
const ICONS = {
  horse: <><path d="M8.3 5.2 7.6 2.2l3 2.1" /><path d="M8.3 5.2C7.6 7.3 6.4 8.8 5.7 10.6 4.9 12.2 3.4 13.4 2.9 14.9c-.4 1.3.3 2.5 1.5 2.7 1.3.3 2.4-.3 2.9-1.3 1.6-.3 3.2-1.1 4.4-2.6.5 2.4-.3 4.9-1.5 7.6" /><path d="M10.6 4.3C16.2 5 19.9 10 20.3 21.3" /><path d="M13.7 8.2c1.9 2.1 2.9 5 3 8.6" /><path d="M8.9 9.3h.01" strokeWidth="2.2" /></>,
  /** كيس علف مفتوح فوقه حبوب: لا كيس مربوط العنق ولا علامة تُقرأ عملة. */
  sack: <><path d="M5.2 9.4h13.6a1.3 1.3 0 0 1 0 2.6H5.2a1.3 1.3 0 0 1 0-2.6z" /><path d="M5.6 12c-1 3-.9 5.7.2 8.4h12.4c1.1-2.7 1.2-5.4.2-8.4" /><path d="M6.8 9.4c.9-3.4 2.7-5.2 5.2-5.2s4.3 1.8 5.2 5.2" /><path d="M10.2 7.6h.01M13.6 7.9h.01M12.1 6.1h.01" strokeWidth="1.9" /></>,
  calendar: <><path d="M5.4 5.6h13.2a1.6 1.6 0 0 1 1.6 1.6v11.6a1.6 1.6 0 0 1-1.6 1.6H5.4a1.6 1.6 0 0 1-1.6-1.6V7.2a1.6 1.6 0 0 1 1.6-1.6z" /><path d="M8.2 3.4v3.8M15.8 3.4v3.8M3.8 10h16.4" /><path d="m9.2 15.1 2 2 3.6-3.8" /></>,
  people: <><circle cx="9.2" cy="8.4" r="3.4" /><path d="M3.2 19.4c.4-3.5 2.8-5.2 6-5.2s5.6 1.7 6 5.2" /><path d="M15.6 5.3a3.3 3.3 0 0 1 0 6.2M17.4 14.5c2 .6 3.2 2.3 3.5 4.9" /></>,
  inbox: <><path d="M4 13.6 6.4 5.8A1.6 1.6 0 0 1 8 4.6h8a1.6 1.6 0 0 1 1.6 1.2L20 13.6v4.8a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.4z" /><path d="M4 13.6h4.6l1.2 2.4h4.4l1.2-2.4H20" /></>,
};
const icon = (paths: ReactNode) => ({ size = 22 }: { size?: number | string }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths}</svg>;
export const HorseHeadIcon = icon(ICONS.horse), SackIcon = icon(ICONS.sack), CalendarIcon = icon(ICONS.calendar), PeopleIcon = icon(ICONS.people), InboxIcon = icon(ICONS.inbox);
