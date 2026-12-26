import test from "node:test";
import assert from "node:assert/strict";
import { consoleGuard, RECONNECT_LIMIT } from "../scripts/console-errors.mjs";
// نص المتصفح كما طُبع في GitHub يوم 26 ديسمبر 2026.
const first = "[2026-12-26T14:32:03.692Z]  @firebase/firestore: Firestore (12.19.0): Could not reach Cloud Firestore backend. Connection failed 1 times. Most recent error: FirebaseError: [code=unavailable]: The operation could not be completed\nThis typically indicates that your device does not have a healthy Internet connection at the moment. The client will operate in offline mode until it is able to successfully connect to the backend.";
test("فحص التطبيق: تحذير أول اتصال بعينه يُقبل حتى الحد ويُعدّ، وما زاد يُفشل", () => {
  const guard = consoleGuard();
  for (let i = 0; i < RECONNECT_LIMIT; i++) assert.equal(guard.bad(first), false);
  assert.equal(guard.bad(first), true); assert.equal(guard.reconnects(), RECONNECT_LIMIT + 1);
});
test("فحص التطبيق: أي تحذير آخر من المكتبة يُفشل من أول مرة", () => {
  for (const other of [first.replace("1 times", "2 times"), first.replace("unavailable", "permission-denied"), first + " extra", "Uncaught FirebaseError: [code=unavailable]: x", "FirebaseError: Missing or insufficient permissions."]) {
    const guard = consoleGuard(); assert.equal(guard.bad(other), true, other.slice(0, 90)); assert.equal(guard.reconnects(), 0);
  }
  assert.equal(consoleGuard().bad("net::ERR_FAILED"), false);
});
