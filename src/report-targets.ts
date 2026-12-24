import { t } from "./i18n";

/** جهات البلاغ المتاحة لصاحبه. */
export type ReportTarget = { label: string; destination: "platform" | "stable"; stableId?: string };
type Member = { id: string; name: string; role: string };
/** إسطبلي (D-035، D-127): العضو يختار: إدارة إسطبله، أو «إدارة التطبيق» لمشكلة في التطبيق نفسه (كان بلاغه يصل الإسطبل وحده). مالك الإسطبل
 *  ونائبه هما إدارة الإسطبل، فبلاغهما لإدارة التطبيق. الخادم يتحقق من الجهة (reportProblem). */
export function reportTargets(memberships: Member[], pageId?: string): ReportTarget[] {
  const current = memberships.find((m) => m.id === pageId), shown = current ? [current] : memberships;
  if (!shown.length) return [{ label: t("appAdministration"), destination: "platform" },
    ...(pageId ? [{ label: t("thisStableSManagement"), destination: "stable" as const, stableId: pageId }] : [])];
  const targets = shown.map((m): ReportTarget => m.role === "admin"
    ? { label: shown.length > 1 ? t("appAdministrationFor") + m.name : t("appAdministration"), destination: "platform", stableId: m.id }
    : { label: t("management2") + m.name, destination: "stable", stableId: m.id });
  if (!shown.some((m) => m.role === "admin")) targets.push({ label: t("appAdministration"), destination: "platform", stableId: shown[0].id });
  return targets;
}
