import { createContext, useContext } from "react";
import type { SwitchKey } from "../functions/src/switches";
/** إسطبلي (D-130): هل المفتاح متاح للحساب المفتوح. خارج التطبيق (اختبار أو معاينة) كل شيء متاح، والخادم هو الحكم. */
export const AllowContext = createContext<(key: SwitchKey) => boolean>(() => true);
export const useAllow = () => useContext(AllowContext);
