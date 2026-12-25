// إسطبلي (D-139، P-086): مالك الخيل أو وكيله يغيّر صورة خيله من بطاقته. الصورة وحدها، وتُصغَّر في الجهاز قبل الرفع (horse-photo.ts).
import { useState } from "react";
import type { Row } from "../functions/src/domain";
import { t } from "./i18n";
import { errorText } from "./error-text";
import { prepareHorsePhoto } from "./horse-photo";

export function OwnerHorsePhoto({ horse, save }: { horse: Row; save: (photoURL: string) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const send = async (photo: () => Promise<string>) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await save(await photo()); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return <div className="photo-field">
    <label className="button outline">{busy ? t("preparingPhoto") : t(horse.photoURL ? "changeHorsePhoto" : "chooseHorsePhoto")}
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void send(() => prepareHorsePhoto(file));
      }} /></label>
    {(horse.photoURL || horse.imageURL || horse.imageUrl) && <button type="button" className="danger-text" disabled={busy} onClick={() => void send(async () => "")}>{t("removeHorsePhoto")}</button>}
    {error && <p className="value-negative" role="alert">{error}</p>}
  </div>;
}
