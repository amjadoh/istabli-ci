// فحص معزول لبطاقة «تحديث التطبيق» (تطبيق أندرويد المستقل): الواجهة الحقيقية مع جهة أصلية مصطنعة.
// لا شبكة ولا جهاز: الوصف والتنزيل والتثبيت كلها من هذا الملف حسب ?scenario=.
import { createRoot } from "react-dom/client";
// إسطبلي: أوزان خط الواجهة نفسها التي يستوردها التطبيق (src/main.tsx)، فالقياس بالخط الحقيقي (scripts/ui-harness.cjs).
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/800.css";
import "@fontsource/readex-pro/400.css";
import "@fontsource/readex-pro/500.css";
import "@fontsource/readex-pro/600.css";
import "@fontsource/markazi-text/600.css";
import "../../src/style.css";
import "../../src/look-sarj.css";
import { UpdateButton, UpdateGate, useAppUpdate, type UpdaterPlugin } from "../../src/updates";

const scenario = new URLSearchParams(location.search).get("scenario") || "available";
const calls: string[] = [];
(window as any).updateCalls = calls;
let progress: (p: { percent: number }) => void = () => {};
let installs = 0;
const release = {
  packageId: scenario === "invalid" ? "com.other.app" : "com.stablesplatform.app",
  versionName: "0.3.0", versionCode: scenario === "latest" ? 2 : 3,
  url: "https://istabli.web.app/app/istabli-0.3.0.apk", size: 6_000_000, sha256: "b".repeat(64),
  notes: "تحسينات في الحجوزات\n- إصلاحات عامة",
};
const client: UpdaterPlugin = {
  info: async () => ({ packageId: "com.stablesplatform.app", versionCode: 2, versionName: "0.2.0" }),
  manifest: async ({ url }) => {
    calls.push("manifest " + url);
    if (scenario === "offline") throw new Error("تعذر التحقق من التحديث. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.");
    return { text: JSON.stringify(release) };
  },
  download: async (options) => {
    calls.push(`download ${options.url} ${options.sha256.length} ${options.size} ${options.versionCode} ${options.versionName}`);
    progress({ percent: 40 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (scenario === "broken") throw new Error("تعذر تنزيل التحديث أو التحقق منه. أعد المحاولة.");
    progress({ percent: 100 });
  },
  install: async () => { calls.push("install"); return { permissionRequired: ++installs === 1 }; },
  addListener: async (_event, callback) => { progress = callback; return { remove: async () => {} }; },
};
function Probe() {
  const update = useAppUpdate();
  // التحديث لا يحجب التطبيق أبداً: هذه القيم هي ما تقرؤه شاشة الفتح.
  return <p id="probe" hidden>{JSON.stringify({ enabled: update.enabled, blocked: update.blocked, checking: update.checking, verified: update.verified, canChooseChannel: update.canChooseChannel })}</p>;
}
createRoot(document.getElementById("root")!).render(
  <UpdateGate client={client} android={scenario !== "web"}>
    <main dir="rtl" style={{ padding: 16 }}>
      <p id="app-content">محتوى التطبيق</p>
      <Probe />
      <UpdateButton />
    </main>
  </UpdateGate>,
);
