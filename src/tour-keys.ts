import { direction } from "./i18n";
/** إسطبلي (E-19 وE-21): لوحة المفاتيح والسحب في الجولة باتجاه القراءة، كشرائح الترحيب (landing.tsx). وEnter على زر هو ضغط الزر نفسه لا «التالي». */
export type TourMove = "next" | "back" | "close" | "";
export function tourKey(key: string, onButton: boolean, dir: "rtl" | "ltr" = direction): TourMove {
  if (key === "Escape") return "close";
  if (key === "Enter") return onButton ? "" : "next";
  if (key === (dir === "rtl" ? "ArrowLeft" : "ArrowRight")) return "next";
  if (key === (dir === "rtl" ? "ArrowRight" : "ArrowLeft")) return "back";
  return "";
}
export function tourSwipe(dx: number, dir: "rtl" | "ltr" = direction): TourMove {
  if (Math.abs(dx) <= 50) return "";
  return (dx > 0) === (dir === "rtl") ? "next" : "back";
}
