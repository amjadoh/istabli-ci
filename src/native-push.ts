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
export const nativeNotifications = registerPlugin<NativeNotifications>("PushNotifications");
export function pushDeviceId() {
  const key="stables.push.installation";
  const saved=localStorage.getItem(key);
  if (saved) return saved;
  const id=crypto.randomUUID();
  localStorage.setItem(key,id);
  return id;
}
export const optedIn = (uid:string) => !!uid && localStorage.getItem("stables.push.account") === uid;
export const rememberPush = (uid:string) => uid ? localStorage.setItem("stables.push.account",uid) : localStorage.removeItem("stables.push.account");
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
export async function detachPreviousPushAccount(uid:string) {
  const previous = localStorage.getItem("stables.push.account");
  if (previous && previous !== uid) {
    await nativeNotifications.unregister();
    // إسطبلي (العطل 62): إشعارات الحساب السابق لا تبقى في الدرج لمن دخل بعده.
    await nativeNotifications.removeAllDeliveredNotifications().catch(() => {});
    if (optedIn(previous)) rememberPush("");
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
/** الخروج: يفصل الجهاز عن الحساب ويمسح درج إشعاراته قبل الفصل وبعده (قد يصل شيء بينهما). تعذّر حذف الجهاز من الخادم (بلا اتصال) يُعلَّم، فيُلغى
 *  رمز الجهاز حين يعود الاتصال (finishDetach) ولا يصل بعده شيء للحساب القديم. */
export async function detachPush(registered: boolean, removeDevice: () => Promise<unknown>, tray: Tray = nativeNotifications, store: Store = localStorage) {
  if (registered) { store.setItem(DETACH, "1"); store.removeItem("stables.push.account"); }
  await changePushDevice(async () => {
    await tray.removeAllDeliveredNotifications().catch(() => {});
    if (!registered) return;
    const [, removed] = await Promise.allSettled([tray.unregister(), removeDevice()]);
    if (removed.status === "fulfilled") store.removeItem(DETACH);
    await tray.removeAllDeliveredNotifications().catch(() => {});
  });
}
/** عاد الاتصال بعد خروج لم يكتمل فصله: يُلغى رمز الجهاز، ما لم يفعّل حساب آخر إشعاراته (تسجيله نقل الجهاز إليه). */
export async function finishDetach(tray: Tray = nativeNotifications, store: Store = localStorage) {
  if (!store.getItem(DETACH)) return false;
  if (!store.getItem("stables.push.account")) await changePushDevice(async () => {
    await tray.unregister();
    await tray.removeAllDeliveredNotifications().catch(() => {});
  });
  store.removeItem(DETACH);
  return true;
}
/** صفحة التطبيق المفتوحة ← ما تعنيه من مواضيع الدرج. صفحة «الإشعارات» تعرض المحفوظ كله، والتذكيران لا يُحفظان فلا تمسحهما. */
export function trayTopics(page: string, staff: boolean): readonly PushTopic[] {
  switch (page) {
    case "notifications": return ["bookings", "schedule", "requests", "my_requests", "collections", "inventory", "feedback", "members", "notifications"];
    case "services": return staff ? ["schedule"] : ["bookings", "appointment"];
    case "bookings": return ["bookings", "appointment"];
    case "requests": return staff ? ["requests", "schedule"] : ["my_requests"];
    case "income": return staff ? ["collections"] : ["arrears"];
    case "inventory": return ["inventory"];
    case "members": return ["members"];
    case "feedback": return ["feedback"];
    case "invite": return ["invite"];
  }
  return [];
}
