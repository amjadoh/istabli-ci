import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
export const androidPush = Capacitor.getPlatform() === "android" && import.meta.env.VITE_HAS_FCM === "1";
// This bridge is the native PushNotifications plugin installed by Capacitor sync.
interface NativeNotifications {
  checkPermissions(): Promise<{receive:string}>;
  requestPermissions(): Promise<{receive:string}>;
  register(): Promise<void>;
  unregister(): Promise<void>;
  addListener(event:"registration", callback:(token:{value:string})=>void): Promise<PluginListenerHandle>;
  addListener(event:"registrationError", callback:()=>void): Promise<PluginListenerHandle>;
  addListener(event:"pushNotificationReceived", callback:(notification:PushReceived)=>void): Promise<PluginListenerHandle>;
  addListener(event:"pushNotificationActionPerformed", callback:(action:{notification:{data:PushOpen}})=>void): Promise<PluginListenerHandle>;
}
import type { PushOpen } from "./push-navigation";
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
    if (optedIn(previous)) rememberPush("");
  }
}
