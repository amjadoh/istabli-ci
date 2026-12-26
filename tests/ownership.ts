// أداة للاختبارات (T-153، owner-guard.ts): الأمر كما ترسله شاشة مفتوحة الآن، برقم ملكية كل خيل. من يختبر شاشة قديمة يمرر `ownership` بنفسه.
import { applyCommand, type Actor, type Command, type State } from "../functions/src/domain";
export const ownershipNow = (s: { horses?: any[] }): Record<string, number> => Object.fromEntries((s.horses || []).map((h) => [h.id, Number(h.ownershipVersion || 0)]));
export const fresh = <T extends Record<string, any>>(s: { horses?: any[] }, data: T): T => (s.horses || []).some((h) => h.ownershipVersion) && !("ownership" in data) ? { ...data, ownership: ownershipNow(s) } : data;
/** `applyCommand` من شاشة مفتوحة الآن. */
export const applyNow = (s: State, a: Actor, c: Command, now?: string): State => applyCommand(s, a, { ...c, data: fresh(s, c.data ?? {}) }, now);
