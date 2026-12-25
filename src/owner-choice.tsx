import type { ReactNode } from "react";
import { t } from "./i18n";

/** إسطبلي (D-139، قرار أمجد ٢٥ ديسمبر؛ A-11): مالك الخيل من مكان واحد: «مالك مسجّل» من القائمة، أو «تسجيل مالك جديد» تُكتب بياناته تحته (new-owner.ts).
 *  `newId`: معرّف المالك الجديد، وهو قيمة الحقل نفسها حين يُختار. إسطبل بلا أي مالك: حقول المالك الجديد وحدها. */
export function OwnerChoice({ label, head, options, newId, value, saved, onChange }: {
  label: string; head: ReactNode; options: [string, string][]; newId: string; value: string; saved: string; onChange: (id: string) => void;
}) {
  const known = options.filter(([id]) => id !== newId), adding = value === newId;
  if (adding && known.length < 2) return null;
  return (
    <fieldset className="field field-choice">
      <legend>{head}</legend>
      <label className="check-field">
        <input type="radio" name="owner-choice" checked={!adding} onChange={() => onChange(saved === newId ? "" : saved)} /> {t("registeredOwnerOption")}
      </label>
      <label className="check-field">
        <input type="radio" name="owner-choice" checked={adding} onChange={() => onChange(newId)} /> {t("registerNewOwner")}
      </label>
      {!adding && (
        <select required aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
          {known.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      )}
    </fieldset>
  );
}
