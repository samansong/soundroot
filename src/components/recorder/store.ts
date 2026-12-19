// Drafts live on the artist's own device (IndexedDB). Nothing is uploaded until they enter the challenge.
import type { Lane, TakeInfo } from "../../lib/recorder/arrange.ts";
import type { StyleId } from "../../lib/recorder/dsp.ts";

export type Take = TakeInfo & { project: string; rate: number; pcm: Int16Array; n: number; createdAt: number; tagged?: boolean /* sung over the tagged beat */ };
export type Mix = { style: StyleId; voice: number; adlib: number; fx: number; nudge: number; trim: boolean };
export type Draft = { key: string; chosen: Record<Lane, (string | null)[]>; mix: Mix; title: string; artist: string; count: number };

let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise((ok, bad) => {
  const r = indexedDB.open("soundzroot-recorder", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("drafts", { keyPath: "key" }); r.result.createObjectStore("takes", { keyPath: "id" }).createIndex("project", "project"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = null; bad(r.error); };
}));
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  return new Promise((ok, bad) => {
    const t = d.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => bad(t.error ?? r.error);
  });
}

export const loadDraft = (key: string) => tx<Draft | undefined>("drafts", "readonly", (s) => s.get(key));
export const saveDraft = (d: Draft) => tx("drafts", "readwrite", (s) => s.put(d));
export const loadTakes = (project: string) => tx<Take[]>("takes", "readonly", (s) => s.index("project").getAll(project));
export const saveTake = (t: Take) => tx("takes", "readwrite", (s) => s.put(t));
export const deleteTake = (id: string) => tx("takes", "readwrite", (s) => s.delete(id));
export const dropDraft = (key: string) => tx("drafts", "readwrite", (s) => s.delete(key));
export async function clearProject(key: string) {
  for (const t of await loadTakes(key)) await deleteTake(t.id);
  await tx("drafts", "readwrite", (s) => s.delete(key));
}
