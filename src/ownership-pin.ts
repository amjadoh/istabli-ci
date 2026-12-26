// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 9): النموذج يثبّت ما رآه لحظة فتحه، ولا يأخذ نسخة جديدة وقت الضغط. لو تغيّر وهو مفتوح يُغلق ويُمسح ما كُتب فيه.
import { useState } from "react";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import type { State } from "../functions/src/domain";
import { OWNERSHIP_CHANGED, ownershipOf } from "../functions/src/owner-guard";
import { language } from "./i18n";
/** ما يبقى مثبتًا بعد عرض جديد: لا شيء والنموذج مغلق، وأول ما رآه ما دام مفتوحًا. `stale`: تغيّر بعد الفتح. */
export function pinStep(pinned: string | null, now: string, open: boolean): { pinned: string | null; stale: boolean } {
  const next = open ? pinned ?? now : null;
  return { pinned: next, stale: next !== null && next !== now };
}
/** يثبّت `now` ما دام `open`. `moved`: أُغلق النموذج لأن الخيل أو المبلغ تغيّر، ويبقى التنبيه حتى يُفتح من جديد. الحالة تُضبط أثناء العرض (لا بعده)، فلا تمر لحظة يُضغط فيها زر قديم. */
export function usePinned<T>(now: T, open: boolean, close: () => void): { value: T; moved: boolean } {
  const [pinned, setPinned] = useState<string | null>(null), [moved, setMoved] = useState(false), step = pinStep(pinned, JSON.stringify(now), open);
  if (step.pinned !== pinned) { setPinned(step.pinned); if (step.pinned !== null) setMoved(false); }
  if (step.stale) { setMoved(true); close(); }
  return { value: step.pinned === null ? now : JSON.parse(step.pinned) as T, moved: moved && !open };
}
/** لنموذج يبقى مكتوبه بعد الرفض، والسؤال يظهر فيه ببيانات اللحظة (D-148، 5): لا يُغلق. أول ضغطة بعد النقل تُرسل القديم فيرفضها الخادم برسالته، وبعدها (`refused`) يأخذ ما على الشاشة مرة واحدة. */
export function useKept<T>(now: T, open: boolean): { value: T; moved: boolean; refused: () => void } {
  const [pinned, setPinned] = useState<string | null>(null), [ready, setReady] = useState(false), [moved, setMoved] = useState(false), text = JSON.stringify(now);
  let step = pinStep(pinned, text, open);
  if (step.stale && !moved) setMoved(true);
  if (step.stale && ready) { step = pinStep(null, text, open); setReady(false); }
  if (step.pinned !== pinned) setPinned(step.pinned);
  if (!open && (moved || ready)) { setMoved(false); setReady(false); }
  return { value: step.pinned === null ? now : JSON.parse(step.pinned) as T, moved: open && (moved || step.stale), refused: () => setReady(true) };
}
export const ownershipChangedText = () => renderServerMessage(describeServerMessage(OWNERSHIP_CHANGED), language) || OWNERSHIP_CHANGED;
/** مثله لنماذج App.tsx: حالة الشاشة وقت الفتح، وبعد رفض النقل وحده حالتها الآن. */
export function openedOwnership(opened: State, live: () => State) {
  let refused = false;
  return { of: (ids: unknown[]) => ownershipOf(refused ? live() : opened, ids), sent: <T,>(saving: Promise<T>) => saving.catch((e: unknown): never => {
    if ([OWNERSHIP_CHANGED, ownershipChangedText()].some((x) => String((e as Error)?.message).includes(x))) refused = true;
    throw e;
  }) };
}
