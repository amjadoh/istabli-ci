import { createRoot } from "react-dom/client";
import { FeedbackPanel } from "../../src/feedback";
import "../../src/style.css";
import "../../src/look-sarj.css";
// إسطبلي: أوزان خط الواجهة نفسها التي يستوردها التطبيق (src/main.tsx)، فالقياس بالخط الحقيقي (scripts/ui-harness.cjs).
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/800.css";
import "@fontsource/readex-pro/400.css";
import "@fontsource/readex-pro/500.css";
import "@fontsource/readex-pro/600.css";
import "@fontsource/markazi-text/600.css";
const account = new URLSearchParams(location.search).get("account") || "founder";
const roles = { founder: "admin", deputy: "admin", employee: "employee", owner: "owner", viewer: "viewer", visitor: "visitor" } as const;
if (!(account in roles)) throw new Error("حساب الفحص غير معروف");
createRoot(document.getElementById("root")!).render(
  <main data-account={account}>
    <FeedbackPanel
      actor={{
        uid: account,
        role: roles[account as keyof typeof roles],
        displayName: account,
        ownerRecordId: account === "viewer" || account === "owner" ? "horse-owner" : undefined,
        dataReady: true,
      }}
      onBusy={() => {}}
    />
  </main>,
);
