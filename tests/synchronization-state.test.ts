import { test } from "node:test";
import assert from "node:assert/strict";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { readSynchronizationState } from "../functions/src/synchronization-state";

test("تقرأ المزامنة ٤٠٠٠ حركة كاملة وترفض ٤٠٠١ قبل معالجة سجلات الإسطبل", async () => {
  const base = "stables/demo-one";
  const docs = Array.from({ length: 4001 }, (_, i) => ({ id: String(i), data: () => ({}) }));
  const db = { collection(path: string) {
    assert.equal(path, base + "/inventoryTransactions");
    return { limit: (size: number) => size };
  } } as unknown as Firestore;
  const read = (available: number) => {
    const tx = { get: async (limit: number) => {
      const rows = docs.slice(0, Math.min(available, limit));
      return { size: rows.length, docs: rows };
    } } as unknown as Transaction;
    return readSynchronizationState(db, tx, base, ["inventoryTransactions"]);
  };
  assert.equal((await read(4000)).inventoryTransactions.length, 4000);
  await assert.rejects(read(4001), /ترقية حجم السجلات/);
});
