import { useSyncExternalStore } from "react";
import { BRAND_LOGO, BRAND_SITE_LOGO } from "./brand";

// إسطبلي (الجولة ٢٨): الشعار يتبع المظهر المرسوم (html[data-theme]، يكتبه src/theme.ts)، فيتبدل فورًا حين يتغير وضع الجوال
// أو يختار المستخدم «فاتح» أو «داكن»، حتى في الشاشات التي لا تملك حالة التطبيق (شاشة الفتح، الدخول، الموقع).
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const current = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
export function useDrawnTheme(): "dark" | "light" {
  return useSyncExternalStore(subscribe, current, () => "light");
}

type Props = { className?: string; alt?: string; width?: number; height?: number };
/** الشعار الكامل (الحصان في الحذوة و«إسطبلي» و«STABLY») للمواضع الكبيرة. */
export function BrandLogo(props: Props) {
  const theme = useDrawnTheme();
  return <img {...props} alt={props.alt ?? ""} src={BRAND_LOGO[theme]} data-brand="logo" />;
}
/** إسطبلي (الجولة ٣٠، طلب أمجد): الشعار المعتمد الكامل (الحصان في الحذوة و«إسطبلي» و«STABLY») كبيرًا وواضحًا في الموقع.
 *  وبطلبه ٢ ديسمبر «في الويب الشعار مقصوص وفي التطبيق ماعدلت الشعار» صار هو شعار كل موضع في التطبيق والموقع: الرأس والتذييل
 *  والدخول والتعريف والجولة. العلامة المقصوصة (الحصان والحذوة بلا الكتابة، يقطعها خط تحت الحصان) لا تُعرض بعد الآن.
 *  صورة شفافة مقصوصة حول الرسم (٥٦٨×٧٢٠)، تُحجَّم بالارتفاع وعرضها تلقائي. theme يثبّت مظهرًا لسطح لا يتبع المظهر (بطاقة الجولة داكنة دائمًا). */
export function BrandSiteLogo({ theme: fixed, ...props }: Props & { theme?: "dark" | "light" }) {
  const drawn = useDrawnTheme();
  return <img {...props} alt={props.alt ?? ""} src={BRAND_SITE_LOGO[fixed ?? drawn]} data-brand="site-logo" />;
}
