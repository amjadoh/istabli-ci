import { FINANCE as ar, FINANCE_EN as en } from "../../functions/src/finance-terms";
import { language } from "./index";
export const FINANCE = language === "ar" ? ar : en;
