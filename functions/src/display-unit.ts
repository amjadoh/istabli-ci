const englishUnits = new Map<string, string>([
  ["كجم", "kg"], ["جم", "g"], ["لتر", "L"], ["مل", "mL"], ["كيس", "bag"],
  ["ربطة", "bale"], ["حبة", "piece"], ["علبة", "box"], ["كرتون", "carton"], ["جالون", "gallon"],
]);

/** Inventory quantities always retain the original unit in storage. */
export function displayUnit(unit: string | undefined, language: "ar" | "en"): string {
  return language === "en" ? englishUnits.get(unit ?? "") ?? unit ?? "" : unit ?? "";
}
