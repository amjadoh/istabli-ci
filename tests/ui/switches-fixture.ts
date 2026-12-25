// إسطبلي (D-130): مفاتيح الفحص في ذاكرة المتصفح، بحساب الخادم نفسه (functions/src/switches.ts). بلا تغيير يبقى الحساب بلا مفاتيح محمّلة، أي على الافتراضي.
import { memberSwitches, withChanges, type SwitchChange, type SwitchDoc } from "../../functions/src/switches";
const CHANGED = "تغيّرت المفاتيح من جهاز آخر؛ راجعها ثم احفظ";
export const qaSwitches: { general: Required<SwitchDoc>; stable: Required<SwitchDoc> } = { general: { version: 0, values: {} }, stable: { version: 0, values: {} } };
const listeners = new Set<() => void>(), saves: unknown[] = [];
export const onQaSwitches = (fn: () => void) => { listeners.add(fn); };
export const qaMemberSwitches = (member: { role: string; primary?: unknown }) => memberSwitches(member, qaSwitches.general, qaSwitches.stable);
export async function saveQaSwitches(part: "general" | "stable", changes: SwitchChange[], seen: number) {
  if (seen !== qaSwitches[part].version) throw new Error(CHANGED);
  qaSwitches[part] = { version: seen + 1, values: withChanges(qaSwitches[part].values, changes) };
  saves.push([part, changes]);
  listeners.forEach((fn) => fn());
}
/** تغيير من جهاز آخر، وما حُفظ من الشاشة. */
(window as any).__switchesQA = { set: (part: "general" | "stable", changes: SwitchChange[]) => saveQaSwitches(part, changes, qaSwitches[part].version), saves: () => structuredClone(saves) };
