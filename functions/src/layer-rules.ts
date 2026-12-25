// إسطبلي (المرحلة ٣): ما يحتاج التشفير من منطق الطبقات (للخادم وحده)، فوق المنطق المشترك في layer-text.ts.
import { createHash, randomBytes } from "node:crypto";
export * from "./layer-text";

/** معرّف ثابت من أجزاء معروفة: إعادة الطلب نفسه تعطي المستند نفسه. */
export function derivedId(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 24);
}
/** رمز دعوة عشوائي قوي (256 بت). لا يُحفظ؛ تُحفظ بصمته فقط. */
export const newInviteToken = () => randomBytes(32).toString("base64url");
export const isInviteToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const inviteTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
/** رقم متابعة قصير يُقرأ بسهولة (بلا حروف متشابهة). */
export function trackingCode(id: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = createHash("sha256").update(id).digest();
  return Array.from({ length: 8 }, (_, i) => alphabet[bytes[i] % alphabet.length]).join("");
}
