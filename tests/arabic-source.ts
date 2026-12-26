import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
// إسطبلي: فحوص الربط بين الزر ونصه تقرأ النص العربي الفعلي من مفتاحه.
export function arabicSource(path:string) {
  return readFileSync(path,"utf8")
    .replace(/\{(?:message|t)\("([a-zA-Z0-9]+)"\)\}/g,(_,key:keyof typeof ar)=>ar[key])
    .replace(/(?:message|t)\("([a-zA-Z0-9]+)"\)/g,(_,key:keyof typeof ar)=>JSON.stringify(ar[key]));
}
