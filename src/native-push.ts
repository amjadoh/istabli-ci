// إشعارات الجوال (أندرويد) غير متاحة في نسخة الويب. التنبيهات داخل التطبيق تعمل كما هي.
export const androidPush = false;
export type PushOpen = { alertId: string; userId: string };
const noop = async (..._args: unknown[]): Promise<any> => ({ granted: false, enabled: false, token: "", opened: [] });
export const StaffPush: any = new Proxy({}, { get: () => noop });
export function pushDeviceId() {
  return "web";
}
