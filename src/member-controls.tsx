import { t } from "./i18n";
import { ar } from "./i18n/ar";
// إسطبلي (D-130، T-129): شاشة «التحكم بالأعضاء» لمدير المنصة ومالك الإسطبل ونائبه. الخادم يقرر ويحفظ، والشاشة تعرض الوضع الذي أعاده.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { displayNumber } from "./format";
import { Sheet } from "./layers-ui";
import { errorText } from "./service";
import {
  GROUPS, GROUP_TEXT, FIXED_TEXT, SECTION_TEXT, titleOf, noteOf, controlsOf, cell, isEdited, resetList, fallout,
  type ControlDef, type ControlsData, type SwitchChange, type SwitchGroup, type SwitchKey, type Viewer,
} from "./member-controls-view";
import "./member-controls.css";

export type ControlsSource = {
  load: (stableId?: string) => Promise<ControlsData>;
  /** الوضع بعد الحفظ، أو لا شيء فيُقرأ من جديد. */
  save: (changes: SwitchChange[], data: ControlsData) => Promise<ControlsData | void>;
};
type Ask = { title: string; body: ReactNode; go: string; run: () => Promise<void> };
type Toast = { text: string; back?: SwitchChange[] };

export function MemberControls({ viewer, source, stables = [], heading = true }: {
  viewer: Viewer; source: ControlsSource; stables?: { id: string; name: string }[]; heading?: boolean;
}) {
  const groups = GROUPS[viewer];
  const [group, setGroup] = useState<SwitchGroup>(groups[0]), [grey, setGrey] = useState("");
  const [data, setData] = useState<ControlsData | null>(null);
  const [only, setOnly] = useState(false), [open, setOpen] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null), [ask, setAsk] = useState<Ask | null>(null);
  const turn = useRef(0);

  const load = async () => {
    const mine = ++turn.current;
    try { const next = await source.load(grey || undefined); if (mine === turn.current) { setData(next); setError(""); } }
    catch (e) { if (mine === turn.current) setError(errorText(e)); }
  };
  useEffect(() => { void load(); return () => { turn.current++; }; }, [source, grey]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 7000); return () => clearTimeout(timer); }, [toast]);

  const save = async (changes: SwitchChange[], text: string, back?: SwitchChange[]) => {
    if (!data || busy || !changes.length) return;
    setBusy(true); setError("");
    try {
      const saved = await source.save(changes, data); // الوضع كما حفظه الخادم، لا كما ظنّته الشاشة.
      if (saved) { turn.current++; setData(saved); } else await load();
      setToast({ text, back });
    } catch (e) {
      const message = errorText(e);
      await load(); // غيّرها شخص آخر أو رفضها الخادم: يُعرض الوضع الصحيح، ثم السبب.
      setError(message);
    } finally { setBusy(false); }
  };

  const heads = heading && <h1>{t("mcTitle")}</h1>;
  if (!data) return <>{heads}{error
    ? <p className="notice error" role="alert">{error} <button type="button" className="text-link" onClick={() => void load()}>{t("retry")}</button></p>
    : <p className="empty-state" role="status">{t("loading")}</p>}</>;

  const greyMode = grey ? "stable" as const : "start" as const;
  const words = (of: SwitchGroup, def: ControlDef) => ({ item: t(titleOf(def)), member: t(GROUP_TEXT[of]) });
  const all = resetList(viewer, data), here = all.filter((change) => change.group === group);
  const shown = controlsOf(group).filter((def) => !only || isEdited(viewer, group, def, data));
  const sections = [...new Set(shown.map((def) => def.section))];

  const flip = (def: ControlDef, on: boolean) =>
    save([{ group, key: def.key as SwitchKey, on }], t(on ? "mcTurnedOn" : "mcTurnedOff", words(group, def)), [{ group, key: def.key as SwitchKey, on: !on }]);
  const press = (def: ControlDef) => {
    const now = cell(viewer, group, def, data, greyMode);
    if (now.fixed) { setOpen(open === def.key ? "" : def.key); return; }
    if (viewer !== "platform" || !now.on) { void flip(def, !now.on); return; }
    const under = fallout(group, def).map((g) => t(GROUP_TEXT[g]));
    setAsk({
      title: t("mcStopTitle", { item: t(titleOf(def)) }), go: t("mcStopGo"), run: () => flip(def, false),
      body: <>
        <p>{t("mcStopWho", { member: t(GROUP_TEXT[group]), count: displayNumber(data.stables) })}{under.length > 0 && <> {t("mcStopAlso", { members: under.join(t("label")) })}</>}</p>
        <p>{t("mcStopKeeps")}</p>
      </>,
    });
  };
  const reset = (changes: SwitchChange[], title: string) => setAsk({
    title, go: t("mcResetGo"),
    run: () => save(changes, t("mcWentBack"), changes.map((change) => ({ ...change, on: !change.on }))),
    body: <>
      <p>{t("mcResetList")}</p>
      <ul>{changes.map((change) => {
        const def = controlsOf(change.group).find((x) => x.key === change.key)!;
        return <li key={change.group + change.key}>{t(change.on ? "mcResetRowOn" : "mcResetRowOff", words(change.group, def))}</li>;
      })}</ul>
      {viewer === "platform" && <p>{t("mcResetKeeps")}</p>}
    </>,
  });

  return (
    <div className="member-controls">
      {heads}
      <p className="muted">{t(viewer === "platform" ? "mcIntroPlatform" : "mcIntroStable")}</p>
      {viewer === "platform" && stables.length > 0 && (
        <label className="field"><span>{t("mcGreyShows")}</span>
          <select value={grey} onChange={(event) => setGrey(event.target.value)}>
            <option value="">{t("mcGreyStart")}</option>
            {stables.map((stable) => <option key={stable.id} value={stable.id}>{stable.name}</option>)}
          </select>
        </label>
      )}
      <div className="platform-tabs" role="group" aria-label={t("mcMember")}>
        {groups.map((g) => <button key={g} type="button" aria-pressed={g === group} onClick={() => { setGroup(g); setOnly(false); setOpen(""); }}>
          {g === viewer ? t("mcMine") : t(GROUP_TEXT[g])}</button>)}
      </div>
      <div className="mc-bar">
        <b>{here.length ? t("mcEditedHere", { count: displayNumber(here.length) }) : t("mcAllStart")}</b>
        {(here.length > 0 || only) && <button type="button" className="button outline" aria-pressed={only} onClick={() => setOnly(!only)}>{t("mcOnlyEdited")}</button>}
        {here.length > 0 && <button type="button" className="button outline" disabled={busy} onClick={() => reset(here, t("mcResetTitle", { member: t(GROUP_TEXT[group]) }))}>{t("mcResetGroup")}</button>}
        {all.length > here.length && <button type="button" className="button outline" disabled={busy} onClick={() => reset(all, t("mcResetAllTitle"))}>{t("mcResetAll", { count: displayNumber(all.length) })}</button>}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {sections.map((section) => (
        <section key={section} aria-label={t(SECTION_TEXT[section])}>
          <h2>{t(SECTION_TEXT[section])}</h2>
          <div className="card mc-card">
            {shown.filter((def) => def.section === section).map((def) => {
              const now = cell(viewer, group, def, data, greyMode), note = noteOf(def), why = open === def.key && now.fixed;
              return (
                <div className="mc-row" key={def.key} data-control={def.key} data-fixed={now.fixed || undefined}>
                  <div className="mc-line">
                    <div className="mc-text">
                      <b>{t(titleOf(def))}</b>
                      {note in ar && <small>{t(note)}</small>}
                      {isEdited(viewer, group, def, data) && <span className="mc-edited">{t("mcEdited")}</span>}
                      {now.fixed && <small>{t(now.on ? "mcWorks" : "mcStopped")}</small>}
                    </div>
                    {now.fixed && <button type="button" className="mc-why" aria-expanded={why} aria-label={t("mcWhoControls", words(group, def))} onClick={() => setOpen(why ? "" : def.key)}><Info size={20} /></button>}
                    <button type="button" role="switch" className="mc-switch" aria-checked={now.on} aria-disabled={now.fixed || busy || undefined}
                      aria-label={t("mcSwitchName", words(group, def))} onClick={() => { if (!busy || now.fixed) press(def); }}><i /></button>
                  </div>
                  {why && now.why && <p className="notice" role="status">{t(now.why)}</p>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {!shown.length && <p className="empty-state">{t("mcNothingEdited")}</p>}
      {!only && <p className="notice"><b>{t("mcFixed")}</b> {t(FIXED_TEXT[group])}</p>}
      {viewer !== "platform" && <p className="muted small">{t("mcLogNote")}</p>}
      {toast && <div className="toast mc-toast" role="status"><span>{toast.text}</span>
        {toast.back && <button type="button" disabled={busy} onClick={() => { const back = toast.back!; setToast(null); void save(back, t("mcUndone")); }}>{t("mcUndo")}</button>}</div>}
      {ask && <Sheet title={ask.title} guard={false} close={() => setAsk(null)}>
        {ask.body}
        <div className="actions">
          <button type="button" className="button gold" onClick={() => { const run = ask.run; setAsk(null); void run(); }}>{ask.go}</button>
          <button type="button" className="button outline" onClick={() => setAsk(null)}>{t("mcGoBack")}</button>
        </div>
      </Sheet>}
    </div>
  );
}
