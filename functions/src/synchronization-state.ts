import type { Firestore, Transaction } from "firebase-admin/firestore";
import { emptyState, ensure, type Collection } from "./domain";
import { normalizeRecord, storageCollection } from "./records";

const maximumRecords = 4000;

export async function readSynchronizationState(db: Firestore, tx: Transaction, base: string, names: Collection[]) {
  const state = emptyState();
  for (const name of names) {
    const query = db.collection(`${base}/${storageCollection(name)}`).limit(maximumRecords + 1);
    const snapshot = await tx.get(query);
    ensure(snapshot.size <= maximumRecords, "يلزم ترقية حجم السجلات قبل المزامنة");
    state[name] = snapshot.docs.map(doc => normalizeRecord(name, doc.id, doc.data()));
  }
  return state;
}
