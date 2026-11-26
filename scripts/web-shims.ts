// تطبيق إسطبلي ويب فقط: مكتبات Capacitor (أندرويد) في كود الأثيل المنقول تُستبدل ببدائل ويب صغيرة.
import { resolve } from "node:path";
export const webShims = {
  "@capacitor/core": resolve("src/web/capacitor-core.ts"),
  "@capacitor/app": resolve("src/web/capacitor-app.ts"),
  "@capacitor/filesystem": resolve("src/web/capacitor-filesystem.ts"),
  "@capacitor/share": resolve("src/web/capacitor-share.ts"),
  "@capacitor-firebase/authentication": resolve("src/web/capacitor-firebase-auth.ts"),
};
