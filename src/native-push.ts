import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
export const androidPush = Capacitor.getPlatform() === "android" && import.meta.env.VITE_HAS_FCM === "1";
// This bridge is the native PushNotifications plugin installed by Capacitor sync.
interface NativeNotifications {
  checkPermissions(): Promise<{receive:string}>;
  requestPermissions(): Promise<{receive:string}>;
  register(): Promise<void>;
  unregister(): Promise<void>;
  getDeliveredNotifications(): Promise<{notifications:TrayNotification[]}>;
  removeDeliveredNotifications(delivered:{notifications:TrayNotification[]}): Promise<void>;
  removeAllDeliveredNotifications(): Promise<void>;
  addListener(event:"registration", callback:(token:{value:string})=>void): Promise<PluginListenerHandle>;
  addListener(event:"registrationError", callback:()=>void): Promise<PluginListenerHandle>;
  addListener(event:"pushNotificationReceived", callback:(notification:PushReceived)=>void): Promise<PluginListenerHandle>;
  addListener(event:"pushNotificationActionPerformed", callback:(action:{notification:{data:PushOpen}})=>void): Promise<PluginListenerHandle>;
}
/** بطاقة في درج الجوال: الوسم يحمل الموضوع والإسطبل (functions/src/push-topics.ts). */
export type TrayNotification = { id: number; tag?: string; [key: string]: unknown };
import type { PushOpen } from "./push-navigation";
import { tagMatches, type PushTopic } from "../functions/src/push-topics";
export type PushReceived = { title?: string; body?: string; data: PushOpen };
const plugin = registerPlugin<NativeNotifications>("PushNotifications");
const detach = registerPlugin<Pick<NativeNotifications, "unregister">>("PushDetach");
/** إسطبلي (D-133): ينجح حين يُحذف رمز الجهاز فعلًا (PushDetachPlugin.java)، ويفشل بلا اتصال. شبكة ضعيفة لا تعلّق الخروج أكثر من 8 ثوانٍ. */
const unregister = () => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("push detach timeout")), 8000);
  detach.unregister().then(resolve, reject).finally(() => clearTimeout(timer));
});
export const nativeNotifications = new Proxy(plugin, { get: (target, key) => key === "unregister" ? unregister : Reflect.get(target, key) });
export function pushDeviceId() {
  const key="stables.push.installation";
  const saved=localStorage.getItem(key);
  if (saved) return saved;
  const id=crypto.randomUUID();
  localStorage.setItem(key,id);
  return id;
}
export const optedIn = (uid:string) => !!uid && localStorage.getItem("stables.push.account") === uid;
/** إسطبلي (D-133): حساب خرج من هذا الجوال وإشعاراته مفعّلة عليه: تعود له وحده حين يدخل. إيقافها بيده لا يترك علامة، فتبقى موقفة. */
const keepKey = (uid: string) => "stables.push.keep." + uid;
/** تفعيلها أو إيقافها بيد صاحبها: اختياره الأخير وحده يبقى. */
export function rememberPush(uid: string, on: boolean, store: Store = localStorage) {
  store.removeItem(keepKey(uid));
  if (on) store.setItem("stables.push.account", uid); else store.removeItem("stables.push.account");
}
/** تسجيل الجهاز للحساب الداخل: ما كان للحساب السابق يُفصل أولًا، ثم تعود لـ`uid` إن خرج وهي مفعّلة هنا وإذن الجوال باقٍ، ثم يُطلب رمز الجهاز لمن فعّلها. كله في طابور تغييرات الجهاز،
 *  فلا يسبق إلغاءَ رمزٍ لم يكتمل بعد خروجٍ بلا اتصال (finishDetach). */
export const registerPush = (uid: string, alive: () => boolean, device: Pick<NativeNotifications, "checkPermissions" | "register" | "unregister" | "removeAllDeliveredNotifications"> = nativeNotifications, store: Store = localStorage) =>
  changePushDevice(async () => {
    if (alive()) await detachPreviousPushAccount(uid, device, store);
    if ((await device.checkPermissions()).receive !== "granted" || !alive()) return;
    if (store.getItem(keepKey(uid))) rememberPush(uid, true, store);
    if (store.getItem("stables.push.account") === uid) await device.register();
  });
let pending: PushOpen | undefined;
const listeners = new Set<()=>void>();
export const pendingPush = () => pending;
export const consumePush = () => { pending=undefined; };
export function watchPushOpen(fn:()=>void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** يفتح وجهة إشعار كأنه ضُغط من شاشة الجهاز. */
export function openPush(target: PushOpen) {
  pending=target;
  for(const fn of listeners) fn();
}
if (androidPush) void nativeNotifications.addListener("pushNotificationActionPerformed", action=>openPush(action.notification.data)).catch(()=>{});
/** إسطبلي (D-127): إشعار وصل والتطبيق مفتوح (الدعوة خصوصًا: صاحبها ليس عضوًا بعد، فلا صندوق له في الإسطبل). */
const receivers = new Set<(value:PushReceived)=>void>();
export function watchPushReceived(fn:(value:PushReceived)=>void) { receivers.add(fn); return () => { receivers.delete(fn); }; }
if (androidPush) void nativeNotifications.addListener("pushNotificationReceived", value=>{ for(const fn of receivers) fn(value); }).catch(()=>{});

// Registration and removal share this installation. Logout must follow a registration already in flight.
let pendingChange: Promise<unknown> = Promise.resolve();
export function changePushDevice(change:()=>Promise<unknown>) {
  const next = pendingChange.then(change);
  pendingChange = next.catch(()=>{});
  return next;
}
async function detachPreviousPushAccount(uid: string, device: Pick<NativeNotifications, "unregister" | "removeAllDeliveredNotifications">, store: Store) {
  const previous = store.getItem("stables.push.account");
  if (previous && previous !== uid) {
    // تعذّر إلغاء الرمز (بلا اتصال): يُعلَّم فيكمله finishDetach، ولا يوقف دخول الحساب الجديد.
    await device.unregister().catch(() => store.setItem(DETACH, "1"));
    // إسطبلي (العطل 62): إشعارات الحساب السابق لا تبقى في الدرج لمن دخل بعده.
    await device.removeAllDeliveredNotifications().catch(() => {});
    if (store.getItem("stables.push.account") === previous) { store.setItem(keepKey(previous), "1"); store.removeItem("stables.push.account"); }
  }
}

// إسطبلي (العطلان 62 و63، D-131): درج الجوال.
type Tray = Pick<NativeNotifications, "getDeliveredNotifications" | "removeDeliveredNotifications" | "removeAllDeliveredNotifications" | "unregister">;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** يشيل من الدرج ما فُتحت صفحته: مواضيعها في إسطبلها وحده. */
export async function clearTray(topics: readonly PushTopic[], stableId = "", legacy = false, tray: Tray = nativeNotifications) {
  const { notifications } = await tray.getDeliveredNotifications();
  const seen = notifications.filter((x) => tagMatches(x.tag, topics, stableId, legacy));
  if (seen.length) await tray.removeDeliveredNotifications({ notifications: seen });
  return seen.length;
}
const DETACH = "stables.push.detach";
/** الخروج (`uid` من كانت إشعاراته مفعّلة هنا، أو "" لغيره): يفصل الجهاز عن الحساب ويمسح درج إشعاراته قبل الفصل وبعده (قد يصل شيء بينهما). تعذّر حذف الجهاز من الخادم (بلا اتصال) يُعلَّم، فيُلغى
 *  رمز الجهاز حين يعود الاتصال (finishDetach) ولا يصل بعده شيء للحساب القديم. */
export async function detachPush(uid: string, removeDevice: () => Promise<unknown>, tray: Tray = nativeNotifications, store: Store = localStorage) {
  if (uid) { store.setItem(DETACH, "1"); store.setItem(keepKey(uid), "1"); store.removeItem("stables.push.account"); }
  await changePushDevice(async () => {
    await tray.removeAllDeliveredNotifications().catch(() => {});
    if (!uid) return;
    const [, removed] = await Promise.allSettled([tray.unregister(), removeDevice()]);
    if (removed.status === "fulfilled") store.removeItem(DETACH);
    await tray.removeAllDeliveredNotifications().catch(() => {});
  });
}
/** خروج لم يكتمل فصله: يُلغى رمز الجهاز، ما لم يفعّل حساب آخر إشعاراته (تسجيله نقل الجهاز إليه). فشل الإلغاء يُبقي العلامة، فيُعاد مع عودة الاتصال أو الصفحة. */
export async function finishDetach(tray: Tray = nativeNotifications, store: Store = localStorage) {
  if (!store.getItem(DETACH)) return false;
  await changePushDevice(async () => {
    if (!store.getItem("stables.push.account")) {
      await tray.unregister();
      await tray.removeAllDeliveredNotifications().catch(() => {});
    }
    store.removeItem(DETACH);
  });
  return true;
}
/** صفحة التطبيق المفتوحة ← ما تعنيه من مواضيع الدرج. صفحة «الإشعارات» تعرض المحفوظ كله، والتذكيران لا يُحفظان فلا تمسحهما. */
export function trayTopics(page: string, staff: boolean): readonly PushTopic[] {
  switch (page) {
    case "notifications": return ["bookings", "schedule", "requests", "my_requests", "collections", "inventory", "feedback", "members", "notifications", "payments"];
    case "services": return staff ? ["schedule"] : ["bookings", "appointment"];
    case "bookings": return ["bookings", "appointment"];
    case "requests": return staff ? ["requests", "schedule"] : ["my_requests"];
    case "income": return staff ? ["collections"] : ["arrears", "payments"];
    case "inventory": return ["inventory"];
    case "members": return ["members"];
    case "feedback": return ["feedback"];
    case "invite": return ["invite"];
  }
  return [];
}
