import { useState } from "react";
import { language, languageKey, t, type Language } from "./index";

const labels = { ar: "العربية", en: "English" } as const;

export function LanguageChoice({ setting = false }: { setting?: boolean }) {
  const [error, setError] = useState(false);
  const next = language === "ar" ? "en" : "ar";
  function select(value: Language) {
    if (value === language) return;
    try { localStorage.setItem(languageKey, value); location.reload(); }
    catch { setError(true); }
  }
  const notice = error && <span role="alert">{t("settingsError")}</span>;
  if (!setting) return <>
    <button className="button outline" type="button" lang={next} onClick={() => select(next)}>{labels[next]}</button>
    {notice}
  </>;
  return <section className="card" aria-label={t("languageSetting")}>
    <h2>{t("languageSetting")}</h2>
    <div className="theme-choice">
      {(["ar", "en"] as const).map(value =>
        <button key={value} type="button" lang={value} aria-pressed={value === language} onClick={() => select(value)}>
          {labels[value]}
        </button>)}
    </div>
    {notice}
  </section>;
}
