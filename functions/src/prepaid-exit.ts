// إسطبلي (D-107، قرار أمجد ٢١ ديسمبر): خيل طلع وهو دافع رسوم شهر خروجه مقدّمًا: مالك الإسطبل يقرر كل مرة:
// «credit» الباقي يصير دفعة مقدّمة للمالك (الشهر ينحسب بأيام الإقامة)، أو «keep» ما يرجع شي والشهر انحسب كامل.
// مثال القرار: دفع إيواء ديسمبر 3,000 مقدّم، والخيل طلع 10 ديسمبر: الباقي تقريباً 2,000.
// دوال خالصة: الخادم (horse.checkout) ونموذج الإخراج.
import { money, statementHorizon, type Row, type State } from "./domain";
import { ALL_OWNERS, horseAccount, endOfMonth } from "./accounts";
import { billingStartDay, boardingAmount, boardingTerms, earliestExit, staysUntil } from "./boarding";
import { servicesKeptAt, type KeptService } from "./services";
import { dropSessionsAfterExit } from "./service-schedule";

export type PrepaidExitChoice = "credit" | "keep";
export const PREPAID_EXIT_CHOICES: readonly PrepaidExitChoice[] = ["credit", "keep"];
export const PREPAID_EXIT_CHOOSE = "رسوم إيواء شهر الخروج مدفوعة؛ اختر: المتبقي دفعة مقدّمة للمالك، أو لا يُسترد شيء ويُحتسب الشهر كاملًا";
export const PREPAID_EXIT_ADMIN = "خروج خيل دافع رسوم شهر خروجه يقرره مالك الإسطبل أو نائبه";

/** الخيل بعد الإخراج بتاريخ `exit` (للحساب فقط)، ومعه مواعيد الخدمات التي يلغيها الخروج نفسه، كما يحفظه الخادم: بدونها كان المبلغ المعروض أقل من المحفوظ. */
export function afterExit(h: Row, exit: string): Row {
  const left: Row = { ...h, status: "archived", previousStatus: h.status, exitDate: exit, stayPeriods: staysUntil(h, exit), serviceCharges: structuredClone(h.serviceCharges || []) };
  dropSessionsAfterExit(left, exit, "");
  return left;
}

/**
 * ما يبقى للمالك من إيواء شهر الخروج لو احتُسب بأيام الإقامة (يوم الخروج ما ينحسب): `keep` الشهر كما كان قبل الإخراج، و`credit` بأيامه، و`back` ما يصير دفعة مقدّمة.
 * null لو ما يبقى له شي (الشهر غير مدفوع، أو المدفوع لا يزيد على أيامه، أو المبلغين متساويين): لا سؤال.
 * السؤال من إيواء شهر الخروج وحده (P-010)، لا من رصيد الكشف: كان مبلغ آخر على المالك يستهلك الباقي فيختفي السؤال، ويُخرج الموظف خيلًا شهره مدفوع. `covers`: ما يسدد من الباقي تلك المبالغ.
 * إسطبلي (D-138): الشهر من بند الكشف نفسه، ولو سُدّد مقدّمًا قبل أن يبدأ (دفعة نوفمبر عن ديسمبر لا تحفظ دورته): كان الموظف يُخرجه بلا سؤال. و`back` من كشف المالك الحالي
 * كله بعد الخروج وقبله، فلا يَعِد النموذج بمبلغ لا يعود: خيل رجع لمالكه الأول له جزءان من الشهر.
 */
export function prepaidExit(s: State, h: Row, exit: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exit || "") || !h.accountVersion || exit < earliestExit(h)) return null;
  // الكشف بأفقه الفعلي: دفعة علاج يناير وحده تبقى على بندها، ولا تظهر رصيدًا يسدد إيواء ديسمبر.
  const month = exit.slice(0, 7), horizon = [endOfMonth(exit), statementHorizon(s, h, today)].sort().pop()!;
  const account = (x: Row, owner?: string, until = horizon) => horseAccount({ ...s, horses: s.horses.map((y) => (y.id === x.id ? x : y)) }, x, today, until, owner);
  const ofMonth = (items: ReturnType<typeof account>["items"]) => items.filter((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month);
  const mine = account(h), paid = money(ofMonth(mine.items).reduce((n, x) => n + x.paid, 0)), whole = ofMonth(account(h, ALL_OWNERS).items)[0];
  if (!whole || !(paid > 0)) return null;
  const keep = whole.amount, credit = boardingAmount(afterExit(h, exit), month, Number(whole.baseFee ?? keep), "per_day");
  if (!(credit < keep)) return null;
  const services = servicesKeptAt(h, exit, billingStartDay(h, s.income.filter((i) => i.horseId === h.id)));
  const plan = { month, cycleKey: String(whole.cycleKey || whole.dueDate), paid, keep, credit, back: 0, ...(Object.keys(services).length ? { services } : {}) }, left = afterExit(h, exit);
  applyPrepaidExit(left, plan, "credit", "", "");
  const after = account(left), rest = money(paid - ofMonth(after.items).reduce((n, x) => n + x.amount, 0));
  // المتبقي كما يعرضه الكشف: بأفقه (نهاية الشهر الحالي) قبل الخروج وبعده.
  const shown = (x: Row) => account(x, undefined, endOfMonth(today)).credit;
  plan.back = money(Math.max(0, shown(left) - shown(h)));
  return rest > 0 ? { ...plan, ...(rest > plan.back ? { covers: money(rest - plan.back) } : {}) } : null;
}

/** يثبّت اختيار مالك الإسطبل على دورة شهر الخروج، ويحفظها إن لم تُحفظ بعد. */
export function applyPrepaidExit(h: Row, plan: { month: string; cycleKey: string; keep: number; credit: number; services?: Record<string, KeptService> }, choice: PrepaidExitChoice, by: string, now: string) {
  const cycles = (h.accountCycles || []) as Record<string, any>[], terms = boardingTerms(h, plan.month);
  const cycle: Record<string, any> = cycles.find((c) => String(c.dueDate) === plan.cycleKey) || { dueDate: plan.cycleKey, amount: plan.keep, baseFee: terms.fee, billingPolicy: terms.policy };
  const { keptServices: before, ...base } = cycle, kept = { ...before, ...plan.services };
  const chosen: Record<string, any> = choice === "keep" ? { ...base, amount: plan.keep, billingPolicy: "full_month", prepaidExit: "keep", ...(Object.keys(kept).length ? { keptServices: kept } : {}) }
    : { ...base, billingPolicy: "per_day", prepaidExit: "credit" };
  h.accountCycles = [...cycles.filter((c) => c !== cycle), chosen].sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  h.prepaidExit = { month: plan.month, choice, keep: plan.keep, credit: plan.credit, by, at: now };
}
