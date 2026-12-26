import { t, language } from "./i18n";
import { useState } from "react";
import lessons from "./help-lessons.json";
import captures from "./help-captures.json";
import type { Role } from "../functions/src/domain";

const points: Record<string, {x:number; y:number}> = captures.points;
export function IllustratedHelp({role}:{role:Role}) {
  const [opened, setOpened] = useState("");
  return <section className="illustrated-help" aria-label={t("illustratedHelpForYourAccount")}>
    <h2>{t("illustratedHelpForYourAccount")}</h2>
    {lessons.filter(lesson=>lesson.roles.includes(role)).map(lesson=>{
      const key = role+"-"+lesson.id;
      const localized = language === "en" ? lesson.en : lesson;
      const imageKey = language+"/"+key;
      // إسطبلي (الجولة ٢٨): لكل درس صورة بكل لغة في public/help/{ar,en}، فلا رجوع إلى الصور العربية القديمة (حُذفت مع الهوية الفضية).
      const point = points[imageKey];
      const x = point && point.x * 3.9, y = point && point.y * 8.44;
      const dx = x > 195 ? -1 : 1, dy = y > 422 ? -1 : 1;
      return <details className="help-topic" key={key} open={opened===key}>
        <summary onClick={e=>{e.preventDefault();setOpened(opened===key?"":key);}}>{localized.title}</summary>
        <p><bdi dir="auto">{localized.body}</bdi></p>
        {opened===key && point && <figure className="help-shot"><img src={"/help/"+imageKey+".webp"} width="390" height="844" alt={localized.alt}/>
          <svg viewBox="0 0 390 844" aria-hidden="true">
            {[true,false].map(outline=><g key={String(outline)} fill="none" stroke={outline?"var(--help-outline)":"var(--help-metal)"} strokeWidth={outline?7:3} strokeLinecap="round" strokeLinejoin="round">
              <circle cx={x} cy={y} r="13"/>
              <path transform={`translate(${x} ${y}) scale(${dx} ${dy})`} d="M 55 55 L 13 13 M 27 15 L 13 13 L 15 27"/>
            </g>)}
          </svg></figure>}
      </details>;
    })}
  </section>;
}
