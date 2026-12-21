// إسطبلي تطبيق ويب: بدائل بسيطة لمكتبات Capacitor (أندرويد) التي يستوردها الكود السابق.
// كل شيء يتصرف كمتصفح، فتعمل مسارات الويب الموجودة أصلاً في الكود.
export type PluginListenerHandle = { remove: () => Promise<void> };
export const Capacitor = {
  isNativePlatform: () => false,
  isPluginAvailable: (_name: string) => false,
  getPlatform: () => "web" as string,
};
export function registerPlugin<T>(_name: string): T {
  return new Proxy({}, {
    get: () => async () => {
      throw new Error("هذه الميزة متاحة في تطبيق الجوال فقط");
    },
  }) as T;
}
