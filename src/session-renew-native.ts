// جسر الدخول بالبصمة إلى الجهة الأصلية (SessionRenewPlugin.java في android-native). في المتصفح لا يُستدعى شيء منه:
// كل الدوال تعيد «غير متاح» دون لمس الجهة الأصلية، فيبقى الويب كما هو.
import { Capacitor, registerPlugin } from "@capacitor/core";

export interface SessionRenewPlugin {
  status(): Promise<{ biometric: boolean; debuggable: boolean }>;
  confirm(options: { title: string; subtitle?: string }): Promise<void>;
  googleIdToken(): Promise<{ idToken: string }>;
}
const Native = registerPlugin<SessionRenewPlugin>("SessionRenew");
export const biometricPlatform = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export type BiometricStatus = { biometric: boolean; debuggable: boolean };
const NONE: BiometricStatus = { biometric: false, debuggable: false };
/** هل في الجهاز بصمة أو وجه مسجّل؟ أي تعذّر يعني «لا». */
export async function biometricStatus(): Promise<BiometricStatus> {
  if (!biometricPlatform) return NONE;
  try {
    const status = await Native.status();
    return { biometric: status.biometric === true, debuggable: status.debuggable === true };
  } catch { return NONE; }
}
/** نافذة البصمة. تُرفض بخطأ رمزه cancelled أو unavailable أو failed. */
export const confirmBiometric = (title: string, subtitle?: string) => Native.confirm({ title, ...(subtitle ? { subtitle } : {}) });
/** رمز هوية Google بالاختيار التلقائي. يُرفض بخطأ رمزه no-credential أو cancelled أو failed. */
export const silentGoogleIdToken = async () => (await Native.googleIdToken()).idToken;
