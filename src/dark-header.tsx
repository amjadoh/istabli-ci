import { useEffect } from "react";
import { showDarkHeader } from "./theme";

/** إسطبلي (T-141): يوضع داخل كل صفحة لها رأس، فتبقى أيقونات شريط الجوال مقروءة فوق القهوة. */
export function DarkHeader() { useEffect(() => showDarkHeader(), []); return null; }
