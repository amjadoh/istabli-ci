/**
 * إسطبلي (E-34 وE-27): زر رجوع المتصفح (الكمبيوتر والآيفون) خطوة واحدة كرجوع أندرويد: يغلق النافذة العليا، ثم يرجع إلى الصفحة السابقة داخل
 * التطبيق. كل صفحة تُفتح لها سطر في سجل المتصفح بالعنوان نفسه، وفوقه علامة واحدة ما دامت نافذة مفتوحة (open-windows).
 * لا يُستعمل في التطبيق الأصلي. منطق خالص بلا React.
 */
export type BackEntry = { stablesPage?: string; stablesFor?: string; stablesStep?: number; stablesOverlay?: boolean; stablesFrom?: string; reportAt?: string; [key: string]: unknown };
export type BackHistory = { readonly state: any; pushState(state: unknown, unused: string): void; replaceState(state: unknown, unused: string): void; back(): void };
export type BackApp = {
  /** الحساب والإسطبل ونوع العضوية: صفحة من إسطبل سابق لا تُفتح في غيره. فارغ: لا إسطبل مفتوح، أو صفحة عامة. */
  scope: () => string;
  /** الصفحة المعروضة. */
  page: () => string;
  /** أول صفحة للعضو. */
  home: () => string;
  /** يغلق النافذة العليا. `false`: بقيت (أثناء الحفظ، أو تسأل عن المكتوب). */
  closeTop: () => boolean;
  /** يعرض صفحة سابقة بلا سطر جديد، ويسأل عن المكتوب قبلها. `kept`: اختار «متابعة الكتابة». */
  show: (page: string, kept: () => void) => void;
};
export function browserBack(history: BackHistory, app: BackApp) {
  let marker = false, skip = false;
  const entry = (): BackEntry => history.state || {};
  const steps = (scope: string) => (entry().stablesFor === scope ? entry().stablesStep || 0 : 0);
  const pushMarker = () => { history.pushState({ ...entry(), stablesOverlay: true }, ""); marker = true; };
  /** السطر الحالي يحمل الصفحة المعروضة. */
  const note = () => {
    const scope = app.scope();
    if (!scope || (entry().stablesFor === scope && entry().stablesPage === app.page())) return;
    history.replaceState({ ...entry(), stablesFor: scope, stablesPage: app.page(), stablesStep: steps(scope), stablesFrom: entry().stablesFor === scope && entry().stablesPage === app.page() ? entry().stablesFrom : undefined }, "");
  };
  /** فُتحت صفحة: سطر جديد. نافذة أُغلقت بفتحها: علامتها تصير سطر الصفحة. `replace`: السطر الحالي أُضيف الآن لهذه الصفحة (رجوع من الدليل). */
  const open = (page: string, replace = false) => {
    const scope = app.scope(), over = marker && !!entry().stablesOverlay;
    if (!scope) return;
    const next = { ...entry(), stablesOverlay: undefined, stablesFrom: undefined, stablesFor: scope, stablesPage: page, stablesStep: replace ? 0 : steps(scope) + 1 };
    if (over) marker = false;
    if (replace || over) { history.replaceState(next, ""); return; }
    // سطر أُضيف للتو بلا اسم (رجوع من الدليل بتنبيه): يُكتب فيه اسم الصفحة المعروضة قبل أن يُترك. والمكتوب لا يُغيَّر (`kept`).
    if (!entry().stablesPage) note();
    history.pushState(next, "");
  };
  /** بعد كل رسم: علامة واحدة ما دامت نافذة مفتوحة، وتُزال حين تُغلق آخرها من داخلها. */
  const sync = (windows: number) => {
    if (windows > 0) { if (!marker || !entry().stablesOverlay) pushMarker(); return; }
    // علامة بقيت من قبل إعادة التحميل، أو عاد إليها «تقدّم» المتصفح، ولا نافذة: تُمسح، وإلا استبدل navigate سطر الصفحة بدل أن يضيف بعده.
    if (!marker) { if (!skip && entry().stablesOverlay) history.replaceState({ ...entry(), stablesOverlay: undefined }, ""); return; }
    marker = false;
    if (entry().stablesOverlay) { skip = true; history.back(); }
  };
  /** وصل رجوع المتصفح (أو تقدّمه) إلى سطر `state`. */
  const pop = (state: BackEntry | null) => {
    if (skip) {
      // أُزيلت العلامة بعد إغلاق النافذة من داخلها. بلاغ أُغلق لا يُفتح وحده مع إعادة التحميل، وعلامة بلا نافذة لا تبقى.
      skip = false;
      if (entry().reportAt || (entry().stablesOverlay && !marker)) history.replaceState({ ...entry(), reportAt: "", stablesOverlay: marker || undefined }, "");
      note();
      return;
    }
    let at = state;
    if (marker) {
      marker = false;
      if (!app.closeTop()) { pushMarker(); return; }
      at = entry();
    }
    const scope = app.scope();
    if (!scope || !at?.stablesPage) return;
    const page = at.stablesFor === scope ? at.stablesPage : app.home();
    if (page !== app.page()) app.show(page, () => open(app.page()));
  };
  /** زر «رجوع» في رأس الصفحة: هو رجوع المتصفح إن كانت قبلها صفحة. `false`: لا صفحة قبلها. */
  const back = () => { const scope = app.scope(); if (!scope || !steps(scope)) return false; history.back(); return true; };
  /** صفحة فُتحت من رأس الدليل: يُكتب ذلك في سطرها نفسه، فيبقى معها حين يعود إليها المتصفح بعد صفحات أخرى. */
  const markDirectory = (page: string) => { const scope = app.scope(); if (scope) history.replaceState({ ...entry(), stablesFor: scope, stablesPage: page, stablesStep: steps(scope), stablesFrom: "directory" }, ""); };
  const fromDirectory = () => entry().stablesFrom === "directory" && entry().stablesFor === app.scope() && entry().stablesPage === app.page();
  return { note, open, sync, pop, back, markDirectory, fromDirectory };
}
