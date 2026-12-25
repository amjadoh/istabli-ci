import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
export const TERMS = {
  ...FINANCE,
  registerItem: t("registerItem"),
} as const;
