import { createMockBackend, type MockBackend, type MockEvent, type MockRecordings, type MockTransport } from "@melodix/shared/mock";

// Mock mode: the whole backend runs in this browser. Data is kept in localStorage and shared
// by every tab of the same browser, so a room's TV screen and remote can be two tabs.

const DEFAULT_LATENCY_MS = 200;
let instance: { backend: MockBackend; recordings: MockRecordings } | undefined;

function mock() {
  if (!instance) {
    const recordings = browserRecordings();
    const backend = createMockBackend({ storage: browserStorage(), transport: tabTransport(), recordings, latencyMs: latency() });
    instance = { backend, recordings };
  }
  return instance;
}

/** The in-browser demo backend (created on first use). */
export const mockBackend = (): MockBackend => mock().backend;
/** Where mock "uploads" of recordings go. */
export const mockRecordings = (): MockRecordings => mock().recordings;

function latency(): number {
  const value = Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? DEFAULT_LATENCY_MS);
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_LATENCY_MS;
}

/** localStorage when it works; otherwise undefined, and the demo data lives in memory until reload. */
function browserStorage(): Storage | undefined {
  try {
    const storage = window.localStorage;
    storage.setItem("melodix.mock.probe", "1");
    storage.removeItem("melodix.mock.probe");
    return storage;
  } catch {
    return undefined;
  }
}

/** Carries room updates and playback control to the other tabs of this browser. */
function tabTransport(): MockTransport | undefined {
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel("melodix-mock");
  } catch {
    return undefined;
  }
  return {
    post: (event) => channel.postMessage(event),
    subscribe: (listener) => {
      const onMessage = (message: MessageEvent<MockEvent>) => listener(message.data);
      channel.addEventListener("message", onMessage);
      return () => channel.removeEventListener("message", onMessage);
    }
  };
}

const RECORDINGS_DB = "melodix-mock";
const RECORDINGS_STORE = "recordings";

/** Keeps recordings in IndexedDB so they survive a reload, or in memory when it is unavailable. */
function browserRecordings(): MockRecordings {
  const database = openRecordingsDatabase();
  const memory = new Map<string, Blob>();
  const urls = new Map<string, string>();

  const forget = (path: string) => {
    const url = urls.get(path);
    if (url) URL.revokeObjectURL(url);
    urls.delete(path);
  };
  async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    const db = await database;
    if (!db) return undefined;
    return new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(RECORDINGS_STORE, mode).objectStore(RECORDINGS_STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
    });
  }

  return {
    async put(path, data) {
      forget(path);
      if (await database) await run("readwrite", (store) => store.put(data, path));
      else memory.set(path, data);
    },
    async url(path) {
      const cached = urls.get(path);
      if (cached) return cached;
      const blob = memory.get(path) ?? await run<unknown>("readonly", (store) => store.get(path));
      if (!(blob instanceof Blob)) return null;
      const url = URL.createObjectURL(blob);
      urls.set(path, url);
      return url;
    },
    async remove(path) {
      forget(path);
      memory.delete(path);
      await run("readwrite", (store) => store.delete(path));
    },
    async clear() {
      for (const path of [...urls.keys()]) forget(path);
      memory.clear();
      await run("readwrite", (store) => store.clear());
    }
  };
}

function openRecordingsDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(RECORDINGS_DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(RECORDINGS_STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
