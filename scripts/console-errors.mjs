// أخطاء المتصفح التي تُفشل خطوة ui-e2e (إضافة لأخطاء الصفحة pageerror). بقية أخطاء الطرفية تُطبع ملاحظات.
const BAD_CONSOLE = /permission[-_ ]denied|insufficient permissions|FirebaseError/i;
// إسطبلي (T-155، ٢٦ ديسمبر): نص واحد بعينه: أول اتصال لمكتبة Firestore بالمحاكي انقطع مرة وتعيده بنفسها. الخطوة نفسها تتأكد أن البيانات وصلت وحُفظت.
const FIRST_CONNECT = /^\[[^\]]+\]\s+@firebase\/firestore: Firestore \([\d.]+\): Could not reach Cloud Firestore backend\. Connection failed 1 times\. Most recent error: FirebaseError: \[code=unavailable\]: The operation could not be completed\s+This typically indicates that your device does not have a healthy Internet connection at the moment\. The client will operate in offline mode until it is able to successfully connect to the backend\.\s*$/;
export const RECONNECT_LIMIT = 3;
/** حارس لتشغيل واحد: `bad(نص)` هل يُفشل الخطوة. التحذير بعينه يُقبل حتى الحد، وما زاد انقطاع فعلي. */
export function consoleGuard() {
  let reconnects = 0;
  return { bad: (text) => BAD_CONSOLE.test(text) && !(FIRST_CONNECT.test(text) && ++reconnects <= RECONNECT_LIMIT), reconnects: () => reconnects };
}
