import { Capacitor } from "@capacitor/core";
import settings from "../store-settings.json";
import { t } from "./i18n";
import { underConstruction } from "./construction";
import "./construction-banner.css";


// إسطبلي (طلب أمجد ٣٠ نوفمبر): ملصق واضح بأن الموقع تحت الإنشاء، يُزال بتغيير إعداد واحد عند الإطلاق.
export function ConstructionBanner() {
  if (!underConstruction((settings as { underConstruction?: boolean }).underConstruction, Capacitor.isNativePlatform())) return null;
  return <div className="construction-banner" role="status">{t("siteUnderConstruction")}</div>;
}
