import { isAddress, readDraft, type Draft, type Network } from "./profile";

export type SavedDraft = { network: Network; mint: string; draft: Draft; updated: number };
export const draftKey = (network: Network, mint: string) => network + ":" + mint;
function openDrafts() {
  return new Promise<IDBDatabase>((resolve,reject) => {
    const req = indexedDB.open("abracadabra-profiles",1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
let connection: Promise<IDBDatabase> | undefined;
async function transact(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest) {
  const db = await (connection ??= openDrafts());
  return new Promise<unknown>((resolve,reject) => {
    const tx = db.transaction("drafts",mode);
    const request = run(tx.objectStore("drafts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
export async function loadDrafts() {
  const rows = await transact("readonly", store => store.getAll()) as SavedDraft[];
  return rows.flatMap(row => {
    try {
      if (!row || !isAddress(row.mint) || !["devnet","mainnet-beta"].includes(row.network) || !Number.isFinite(row.updated)) return [];
      return [{...row,draft:readDraft(row.draft)}];
    } catch { return []; }
  }).sort((a,b) => b.updated-a.updated);
}
export function saveDraft(row: SavedDraft) {
  return transact("readwrite",store => store.put(row,draftKey(row.network,row.mint)));
}
export function removeDraft(network: Network, mint: string) {
  return transact("readwrite",store => store.delete(draftKey(network,mint)));
}
