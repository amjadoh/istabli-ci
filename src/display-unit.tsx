import { displayUnit as localizedUnit } from "../functions/src/display-unit";
import { language } from "./i18n";

export const displayUnit = (unit: string | undefined) => localizedUnit(unit, language);

export function Unit({value}: {value?: string}) {
  return <bdi dir="auto">{displayUnit(value)}</bdi>;
}

// Native options and plain-text labels cannot contain a bdi element.
export function unitInText(value: string | undefined) {
  const text = displayUnit(value);
  return language === "en" && text && text === value ? "\u2068" + text + "\u2069" : text;
}
