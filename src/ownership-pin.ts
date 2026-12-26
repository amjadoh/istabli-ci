// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 9): النموذج يثبّت ما رآه لحظة فتحه، ولا يأخذ نسخة جديدة وقت الضغط. رقم ملكية الخيل يُقرأ في `src` من هنا وحده (tests/send-layer-structure.test.ts).
import { useState } from "react";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import type { Row, State } from "../functions/src/domain";
import { OWNERSHIP_CHANGED, ownershipOf } from "../functions/src/owner-guard";
import { ownerOnDate } from "../functions/src/owner-transfer";
import { language } from "./i18n";
type Owners = Pick<State, "horses" | "ownerPeriods">;
/** رقم ملكية كل خيل كما على الشاشة الآن: لضغطة بلا نموذج، ولتأكيد يحفظ حالة الشاشة لحظة فتحه. */
export const seenOwnership = (s: Owners, ids: readonly unknown[]) => ownershipOf(s, ids);
/** ما يبقى مثبتًا بعد عرض جديد: لا شيء والنموذج مغلق، وأول ما رآه ما دام مفتوحًا. `stale`: تغيّر بعد الفتح. */
export function pinStep(pinned: string | null, now: string, open: boolean): { pinned: string | null; stale: boolean } {
  const next = open ? pinned ?? now : null;
  return { pinned: next, stale: next !== null && next !== now };
}
/** يثبّت `now` ما دام `open`. `moved`: أُغلق النموذج لأن الخيل نفسه انتقل، ويبقى التنبيه حتى يُفتح من جديد. الحالة تُضبط أثناء العرض (لا بعده)، فلا تمر لحظة يُضغط فيها زر قديم.
 *  `subject`: ما يُثبَّت عنه (الخيل المختار). اختيار غيره تثبيت جديد بلا تنبيه. */
export function usePinned<T>(now: T, open: boolean, close: () => void, subject = ""): { value: T; moved: boolean } {
  const [pinned, setPinned] = useState<{ subject: string; text: string } | null>(null), [moved, setMoved] = useState(false);
  const step = pinStep(pinned?.subject === subject ? pinned.text : null, JSON.stringify(now), open), next = step.pinned === null ? null : { subject, text: step.pinned };
  if (next?.text !== pinned?.text || next?.subject !== pinned?.subject) { setPinned(next); if (next) setMoved(false); }
  if (step.stale) { setMoved(true); close(); }
  return { value: step.pinned === null ? now : JSON.parse(step.pinned) as T, moved: moved && !open };
}
/** يثبّت `now` ما دام `open` بلا إغلاق ولا تنبيه: ما رآه المستخدم يُرسل كما هو، والخادم يحكم. */
export function useSeen(now: string | undefined, open: boolean): string | undefined {
  const [seen, setSeen] = useState<{ value: string | undefined } | null>(null);
  if (open !== !!seen) setSeen(open ? { value: now } : null);
  return open && seen ? seen.value : now;
}
export const ownershipChangedText = () => renderServerMessage(describeServerMessage(OWNERSHIP_CHANGED), language) || OWNERSHIP_CHANGED;

/* إسطبلي (T-157، D-148 بند 5): نموذجا المصروف وتسجيل الخدمة يبقى مكتوبهما بعد نقل الخيل، ولا يُحفظان إلا بعد تأكيد اسم المالك بضغطة منفصلة. */
/** رقم كل خيل واسم مالكه لحظة فتح النموذج. */
export type OpenedOwners = Record<string, { version: number; owner: string }>;
export const openedOwners = (s: Owners): OpenedOwners => { const seen = ownershipOf(s, s.horses.map((h) => h.id)); return Object.fromEntries(s.horses.map((h) => [h.id, { version: seen[h.id], owner: String(h.ownerName || "") }])); };
export type OwnerCheck = {
  /** خيل مختارة انتقلت بعد فتح النموذج: من كان مالكها، ومن هو الآن. */
  moved: { horse: string; from: string; to: string }[];
  /** من يُسجَّل عليه المبلغ بتاريخه واختيار الموظف (D-121). */
  holder: string;
  /** ما يؤكده المستخدم: أرقام الخيل كما عُرضت مع اسم المالك. تغيّر أحدهما يلغي التأكيد. */
  key: string;
  /** تأكيد سابق ما زال على ما يُعرض، أو لا نقل. */
  ready: boolean;
  /** ما يُرسل: رقم الفتح، أو الرقم الذي عُرض وأُكّد. لا الرقم الحي. */
  ownership: Record<string, number>;
};
/** `confirmed`: مفتاح آخر تأكيد (`key`) أو "". */
export function ownerCheck(opened: OpenedOwners, confirmed: string, s: Owners, horseIds: readonly string[], holder: string): OwnerCheck {
  const now = ownershipOf(s, horseIds), was = (id: string) => opened[id]?.version ?? 0;
  const moved = s.horses.filter((h) => h.id in now && now[h.id] !== was(h.id)), key = moved.length ? JSON.stringify([moved.map((h) => [h.id, now[h.id]]), holder]) : "", ready = !key || confirmed === key;
  return { moved: moved.map((h) => ({ horse: String(h.name || ""), from: opened[h.id]?.owner || "", to: String(h.ownerName || "") })), holder, key, ready,
    ownership: Object.fromEntries(Object.keys(now).map((id) => [id, ready ? now[id] : was(id)])) };
}
/** اسم من يُسجَّل عليه مبلغ جديد على هذه الخيل: مالكها في تاريخه إن كان غير الحالي واختاره الموظف، وإلا الحالي. */
export function holderNames(s: Owners, horseIds: readonly string[], day: string, choice: unknown): string {
  const names = s.horses.filter((h: Row) => horseIds.includes(h.id)).map((h) => (choice !== "current" && day ? ownerOnDate(s, h, day)?.name : "") || String(h.ownerName || ""));
  return new Intl.ListFormat(language).format([...new Set(names)]);
}
/** معرّف العملية لنموذج يبقى فيه مكوّنه: واحد ما دام مفتوحًا، وجديد مع كل فتح (`open` يميّز ما فُتح: رقم السجل مثلًا). */
export function useFormRequest(open: string | boolean): string {
  const [ticket, setTicket] = useState<{ open: string; id: string } | null>(null), key = open === false ? "" : String(open);
  if (!key) { if (ticket) setTicket(null); return ""; }
  if (ticket?.open === key) return ticket.id;
  const next = { open: key, id: crypto.randomUUID() };
  setTicket(next);
  return next.id;
}
