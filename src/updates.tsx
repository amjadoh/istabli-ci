import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
// تحديث التطبيق من داخله (تطبيق أندرويد المستقل فقط): فحص وصف آخر إصدار على موقعنا، تنزيل الملف مع نسبة التقدم،
// التحقق من بصمته في الجهة الأصلية، ثم فتح شاشة التثبيت. في المتصفح لا شيء من هذا: الموقع يُحدَّث بإعادة التحميل.
// قناة واحدة (stable). التحديث اختياري، إلا لو النسخة المثبتة أقل من الحد الأدنى في وصف الإصدار (D-089): شاشة التحديث بس.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { Download, RefreshCw } from "lucide-react";
import { BRAND } from "./brand";
import { RELEASE_VERSION } from "./release-notes";
import { DEFAULT_UPDATE_MANIFEST_URL, checkUpdateManifestText, updateRequired, type UpdateRelease } from "./update-manifest";

type UpdateChannel = "stable" | "beta";
type Installed = { packageId: string; versionCode: number; versionName: string };
export interface UpdaterPlugin {
  info(): Promise<Installed>;
  manifest(options: { url: string }): Promise<{ text: string }>;
  download(options: { url: string; sha256: string; size: number; versionCode: number; versionName: string }): Promise<void>;
  install(): Promise<{ permissionRequired: boolean }>;
  addListener(event: "progress", callback: (p: { percent: number }) => void): Promise<PluginListenerHandle>;
}
const directBuild = import.meta.env.VITE_ANDROID_DISTRIBUTION !== "play";
const Updater = directBuild ? registerPlugin<UpdaterPlugin>("AppUpdater") : undefined;
const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
const manifestUrl = import.meta.env.VITE_UPDATE_MANIFEST_URL || DEFAULT_UPDATE_MANIFEST_URL;

type UpdateContextValue = {
  enabled: boolean;
  check: () => void;
  busy: boolean;
  message: string;
  checking: boolean;
  verified: boolean;
  blocked: boolean;
  channel: UpdateChannel;
  canChooseChannel: boolean;
  setChannel: (channel: UpdateChannel) => void;
  setPrimaryAccess: (primaryAdmin: boolean) => void;
  // تفاصيل بطاقة «تحديث التطبيق» في الإعدادات (أندرويد فقط).
  installedVersion: string;
  release: UpdateRelease | null;
  downloaded: boolean;
  working: boolean;
  percent: number;
  error: string;
  instruction: string;
  update: () => void;
};
const idle: UpdateContextValue = {
  enabled: false,
  check: () => {},
  busy: false,
  message: "",
  checking: false,
  verified: true,
  blocked: false,
  channel: "stable",
  canChooseChannel: false,
  setChannel: () => {},
  setPrimaryAccess: () => {},
  installedVersion: RELEASE_VERSION,
  release: null,
  downloaded: false,
  working: false,
  percent: 0,
  error: "",
  instruction: "",
  update: () => {},
};
const UpdateContext = createContext<UpdateContextValue>(idle);
export const useAppUpdate = () => useContext(UpdateContext);

/** بطاقة «تحديث التطبيق» في صفحة الإعدادات. لا تظهر في المتصفح. */
export function UpdateButton() {
  const { enabled, check, busy, message, installedVersion, release, downloaded, working, percent, error, instruction, update } = useContext(UpdateContext);
  if (!enabled) return null;
  return (
    <section className="card update-card" dir={interfaceDirection}>
      <h3>{t("appUpdate")}</h3>
      <p className="muted small">{t("installedVersion")} {installedVersion}</p>
      {release && (
        <>
          <p><strong>{t("newVersionAvailable")} {release.versionName}</strong></p>
          {release.notes && <p className="update-notes small"><bdi dir="auto">{release.notes}</bdi></p>}
          <p className="muted small">{t("yourDataStaysSafeDuringTheUpdate")}<bdi dir="auto">{BRAND.name}</bdi>{t("toInstallTheUpdate")}</p>
        </>
      )}
      {working && (
        <div role="status">
          <p className="small">{t("downloadingUpdate")} {percent}%</p>
          <progress max={100} value={percent} />
        </div>
      )}
      {release ? (
        <button className="button gold" disabled={busy} onClick={update}>
          <Download size={18} /> {downloaded ? t("installUpdate") : t("downloadAndInstallUpdate")}
        </button>
      ) : (
        <button className="button outline" disabled={busy} onClick={check}>
          <RefreshCw size={18} /> {t("checkForUpdates")}
        </button>
      )}
      {error && <p className="update-error small" role="alert">{error}</p>}
      {instruction && <p className="small" role="status">{instruction}</p>}
      {message && <p className="small" role="status">{message}</p>}
    </section>
  );
}

/** إسطبلي (D-089، قرار أمجد ٢١ ديسمبر): «حد أدنى للإصدار، والتطبيق يطلب من المستخدم يحدّث لو نسخته أقل». الشاشة كلها بطاقة التحديث. */
export function ForcedUpdate() {
  return (
    <main className="app-shell forced-update" dir={interfaceDirection} role="alertdialog" aria-label={t("updateRequired")}>
      <section className="card">
        <h1>{t("updateRequired")}</h1>
        <p>{t("updateRequiredExplanation", { name: BRAND.name })}</p>
      </section>
      <UpdateButton />
    </main>
  );
}

export function UpdateGate({
  children,
  client = Updater,
  android = isAndroid,
}: {
  children: ReactNode;
  client?: UpdaterPlugin;
  android?: boolean;
}) {
  if (!directBuild || !android || !client) return <>{children}</>;
  return <AndroidUpdates client={client}>{children}</AndroidUpdates>;
}

function AndroidUpdates({ children, client }: { children: ReactNode; client: UpdaterPlugin }) {
  const [installed, setInstalled] = useState<Installed | null>(null);
  const [release, setRelease] = useState<UpdateRelease | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const [working, setWorking] = useState(false);
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [instruction, setInstruction] = useState("");
  const locked = useRef(false);
  const mounted = useRef(true);
  const known = useRef<UpdateRelease | null>(null);

  // quiet: فحص تلقائي عند فتح التطبيق؛ لا يعرض رسالة ولا خطأ، ويُظهر التحديث في الإعدادات إن وُجد.
  const check = async (quiet: boolean) => {
    if (locked.current) return;
    locked.current = true;
    if (!quiet) { setCheckingNow(true); setError(""); setMessage(""); setInstruction(""); }
    try {
      const current = await client.info();
      if (mounted.current) setInstalled(current);
      const { text } = await client.manifest({ url: manifestUrl });
      if (!mounted.current) return;
      const result = checkUpdateManifestText(text, current.versionCode, manifestUrl);
      if (result.ok) {
        // إصدار آخر غير الذي نُزّل: يلزم تنزيله من جديد.
        if (known.current?.sha256 !== result.release.sha256) setDownloaded(false);
        known.current = result.release;
        setRelease(result.release);
      } else if (result.problem === "not-newer") {
        known.current = null;
        setRelease(null); setDownloaded(false);
        if (!quiet) setMessage(t("youHaveTheLatestAppVersion"));
      } else if (!quiet) {
        // إسطبلي: حين لا يوجد وصف تحديث منشور يعيد الموقع صفحة التطبيق نفسها؛ ليست خطأ، بل «لا تحديث».
        if (/^\s*</.test(text)) setMessage(t("noUpdatePublishedAtThisTime"));
        else setError(t("unableToReadUpdateDetailsTryAgain"));
      }
    } catch (e) {
      if (mounted.current && !quiet) setError((e as Error)?.message || t("unableToCheckForUpdatesCheckYour"));
    } finally {
      locked.current = false;
      if (mounted.current && !quiet) setCheckingNow(false);
    }
  };
  const update = async () => {
    if (locked.current || !release) return;
    locked.current = true;
    setWorking(true); setError(""); setMessage(""); setInstruction("");
    try {
      setPercent(0);
      // الجهة الأصلية تتخطى التنزيل إن كان الملف نفسه محفوظاً وسليماً، وتتحقق من البصمة في كل مرة.
      await client.download({ url: release.url, sha256: release.sha256, size: release.size, versionCode: release.versionCode, versionName: release.versionName });
      if (mounted.current) setDownloaded(true);
      const result = await client.install();
      if (mounted.current) setInstruction(
        result.permissionRequired
          ? t("updatesText1", {value1: BRAND.name})
          : t("chooseUpdateOnTheAndroidScreenIf"),
      );
    } catch (e) {
      if (mounted.current) { setDownloaded(false); setError((e as Error)?.message || t("unableToUpdateTheAppTryAgain")); }
    } finally {
      locked.current = false;
      if (mounted.current) setWorking(false);
    }
  };
  useEffect(() => {
    mounted.current = true;
    void check(true);
    const progress = client.addListener("progress", ({ percent }) => { if (mounted.current) setPercent(percent); });
    return () => {
      mounted.current = false;
      void progress.then((h) => h.remove());
    };
  }, []);
  return (
    <UpdateContext.Provider
      value={{
        ...idle,
        enabled: true,
        check: () => void check(false),
        busy: checkingNow || working,
        message,
        installedVersion: installed?.versionName || RELEASE_VERSION,
        release, downloaded, working, percent, error, instruction,
        update: () => void update(),
      }}
    >
      {updateRequired(release, installed?.versionCode) ? <ForcedUpdate /> : children}
    </UpdateContext.Provider>
  );
}
