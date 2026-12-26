// Local-only composition of the real app (web: the update gate passes through). The QA Vite config
// substitutes only the service; this file is not a production entry point.
import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import App from "../../src/App";
import { UpdateGate, useAppUpdate } from "../../src/updates";
import { markReleaseNotesRead } from "../../src/release-notes";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/800.css";
import "@fontsource/readex-pro/400.css";
import "@fontsource/readex-pro/500.css";
import "@fontsource/readex-pro/600.css";
import "@fontsource/markazi-text/600.css";
import "../../src/style.css";
import { applyTheme } from "../../src/theme";

const params = new URLSearchParams(location.search);
const qa = {
  timings: { mounted: performance.now() } as Record<string, number>,
  updateChecks: 0,
  updateChannels: [] as string[],
  downloads: 0,
  installs: 0,
};
(window as any).__startupQA = qa;
// إسطبلي (الجولة ٢٥): فحص تباين صندوق الخطأ يبدّل الوضع بالدالة الحقيقية نفسها.
(window as any).__startupTheme = applyTheme;
markReleaseNotesRead(localStorage);
const visible = (element: Element) => {
  const style = getComputedStyle(element);
  return element.getClientRects().length > 0 && style.display !== "none" && style.visibility !== "hidden";
};
new MutationObserver(() => {
  const logo = [...document.querySelectorAll(".startup-screen img")].find(visible);
  if(logo && !qa.timings.logoVisible) qa.timings.logoVisible = performance.now();
  const dashboard = [...document.querySelectorAll(".quick-actions, .home-finance")].find(visible);
  if(dashboard && !qa.timings.dashboardVisible) qa.timings.dashboardVisible = performance.now();
  // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
  const googleEntry = [...document.querySelectorAll("button")].find((b) => visible(b) && b.classList.contains("header-login"));
  if(googleEntry && !qa.timings.googleEntryVisible) qa.timings.googleEntryVisible = performance.now();
}).observe(document.getElementById("root")!, {subtree:true, childList:true, attributes:true});

function UpdateTestControl() {
  const { check } = useAppUpdate();
  useEffect(() => { (window as any).__startupForceCheck = check; }, [check]);
  return null;
}
const root = createRoot(document.getElementById("root")!);
(window as any).__startupUnmount = () => root.unmount();
// إسطبلي تطبيق ويب: لا فحص تحديثات.
root.render(<UpdateGate><UpdateTestControl /><App /></UpdateGate>);
