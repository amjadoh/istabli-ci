import { t } from "./i18n";
import { isQaProject } from "./qa-env";
import "./qa-banner.css";

// شريط ثابت أعلى الشاشة في بيئة التجربة بس (الويب وتطبيق أندرويد). ما يلتقط اللمس، فما يغطي أي زر.
export function QaBanner() {
  if (!isQaProject(import.meta.env.VITE_PROJECT_ID)) return null;
  return <div className="qa-env-banner" role="status" data-testid="qa-env-banner">{t("qaEnvironment")}</div>;
}
