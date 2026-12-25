// قراءة ملف Excel الذي ينزّله التطبيق، أوراقًا وصفوفًا.
import { ROOT } from "./kit";
import { createRequire } from "node:module";
const ExcelJS = createRequire(ROOT + "/package.json")("exceljs");
let blob: any;
const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
export async function book(s: any, month: string): Promise<Record<string, unknown[][]>> {
  fake("window", {}); fake("localStorage", { getItem: () => null }); fake("document", { documentElement: {}, createElement: () => ({ click() {} }) });
  (URL as any).createObjectURL = (b: any) => { blob = b; return "blob:x"; }; (URL as any).revokeObjectURL = () => {};
  const { exportExcel } = await import(ROOT + "/src/export.ts");
  await exportExcel(s, month);
  const file = new ExcelJS.Workbook(); await file.xlsx.load(await blob.arrayBuffer());
  return Object.fromEntries(file.worksheets.map((w: any) => { const rows: unknown[][] = []; w.eachRow((r: any) => rows.push((r.values as unknown[]).slice(1))); return [w.name, rows]; }));
}
