import type { State } from "./domain";
import { businessDay } from "./dates";
import { previousFeedingDay } from "./feeding";
import { hasPendingFeeding } from "./feeding-stock";
import { closePeriods, refreshPeriod } from "./periods";
import { recordDueServices } from "./service-schedule";

export function refreshScheduledServices(before: State, after: State, now: string) {
  const today = businessDay(now);
  if (hasPendingFeeding(after, previousFeedingDay(today))) return false;
  recordDueServices(after, now);
  if (JSON.stringify(after.horses) === JSON.stringify(before.horses)) return false;
  closePeriods(after, today);
  refreshPeriod(after, today);
  return true;
}
