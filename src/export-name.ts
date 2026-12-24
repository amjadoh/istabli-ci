// إسطبلي (العطل 29، D-131): اسم كل ملف مصدَّر يفرّق بين الإسطبل والمالك والخيل والشهر. كان «Stably-2026-12» لكل إسطبل و«Stably-2026-12-22-horses» لكل
// مالك، فيُكتب كشف مالك فوق كشف غيره وقد يُرسل إليه.
import type { State } from "../functions/src/domain";
import { BRAND } from "./brand";

/** جزء اسم ملف: بلا رموز يرفضها نظام الملفات ولا علامات اتجاه، والمسافة شرطة سفلية، وبطول لا يتجاوز حد أندرويد. */
export const filePart = (value: unknown) => String(value ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
  .replace(/[\\/:*?"<>|#%.]+/g, " ").trim().replace(/\s+/g, "_").slice(0, 24);
export const exportName = (...parts: unknown[]) => [BRAND.latinName, ...parts.map(filePart)].filter(Boolean).join("-");
export const stableNameOf = (s: Pick<State, "settings">) => String(s.settings?.[0]?.stableName || "");
/** اسم مالك الخيل للملف: من سجله، وإلا من خيله أو سنداته. */
export const ownerNameOf = (s: State, ownerId: string) => String(s.owners.find((o) => o.id === ownerId)?.displayName ||
  s.horses.find((h) => h.ownerId === ownerId)?.ownerName || s.income.find((r) => r.ownerId === ownerId)?.ownerName || "");
