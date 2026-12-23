import { isValidTimeZone } from "./date-time.ts";
import type { AppState } from "../types/nextwise";

type Snapshot = { state: AppState; canSave: boolean; raw?: string | null };

function decode(raw: string | null, fallback: AppState, cached?: Snapshot): Snapshot {
  try {
    if (cached && cached.raw === raw) return cached;
    if (raw === null) return { state: fallback, canSave: true, raw };
    const parsed = JSON.parse(raw) as AppState;
    if (
      parsed.version !== 1
      || !Array.isArray(parsed.tasks)
      || !Array.isArray(parsed.blocks)
      || !parsed.preferences
      || typeof parsed.preferences !== "object"
      || Array.isArray(parsed.preferences)
      || (parsed.sessions !== undefined && !Array.isArray(parsed.sessions))
      || (parsed.revisions !== undefined && !Array.isArray(parsed.revisions))
    ) {
      return { state: fallback, canSave: false };
    }

    const state: AppState = {
      ...parsed,
      tasks: parsed.tasks.map((task) => ({
        ...task,
        splittable: task.splittable ?? true,
        dependencies: task.dependencies ?? [],
        dismissals: task.dismissals ?? 0,
      })),
      preferences: {
        ...fallback.preferences,
        ...parsed.preferences,
        timezone: typeof parsed.preferences.timezone === "string" && isValidTimeZone(parsed.preferences.timezone)
          ? parsed.preferences.timezone
          : fallback.preferences.timezone,
        theme: parsed.preferences.theme ?? "system",
      },
      sessions: (parsed.sessions ?? []).map((session) => ({ ...session, pausedSeconds: session.pausedSeconds ?? 0 })),
      revisions: parsed.revisions ?? [],
    };
    return { state, canSave: true, raw };
  } catch {
    return { state: fallback, canSave: false };
  }
}

// Read the legacy key only until the first successful IndexedDB write.
export function loadWorkspace(browser: Pick<Window, "localStorage">, key: string, fallback: AppState): Snapshot {
  try {
    return decode(browser.localStorage.getItem(key), fallback);
  } catch {
    return { state: fallback, canSave: false };
  }
}

type Transaction = (key: string, apply: (raw?: string) => string | undefined, write: boolean) => Promise<void>;

// IndexedDB serializes overlapping read/write transactions across browser tabs.
// The read, application of the user action and put must stay in one transaction.
export const transactWorkspace: Transaction = (key, apply, write) => new Promise((resolve, reject) => {
  const open = indexedDB.open("nextwise-workspaces", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("workspaces");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result;
    try {
      const tx = db.transaction("workspaces", write ? "readwrite" : "readonly");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const store = tx.objectStore("workspaces");
      const read = store.get(key);
      read.onsuccess = () => {
        try {
          const next = apply(read.result);
          if (next !== undefined) store.put(next, key);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    } catch (error) {
      reject(error);
    } finally {
      db.close();
    }
  };
});

export function createWorkspaceStore(
  browser: Pick<Window, "localStorage">,
  key: string,
  fallback: AppState,
  transact: Transaction = transactWorkspace,
) {
  let snapshot: Snapshot = { state: fallback, canSave: true };
  let initialized = false;
  let failed = false;
  let queue = Promise.resolve();
  function run(change?: (state: AppState) => AppState) {
    const result = queue.then(async () => {
      let previous = snapshot.state;
      let applied = false;
      let changing = false;
      function apply(raw?: string) {
        if (!initialized && raw === undefined) snapshot = loadWorkspace(browser, key, fallback);
        initialized = true;
        if (raw !== undefined) {
          const latest = decode(raw, fallback, snapshot);
          snapshot = latest.canSave ? latest : { ...snapshot, canSave: false };
        }
        previous = snapshot.state;
        applied = true;
        changing = true;
        const state = change ? change(previous) : previous;
        changing = false;
        if (state === previous) return;
        snapshot = { state, canSave: snapshot.canSave };
        if (snapshot.canSave) {
          snapshot.raw = JSON.stringify(state);
          return snapshot.raw;
        }
      }
      if (failed) {
        apply();
      } else {
        try {
          await transact(key, apply, !!change);
        } catch (error) {
          if (changing) throw error;
          initialized = true;
          failed = true;
          snapshot = { state: snapshot.state, canSave: false };
          if (!applied) apply();
        }
      }
      if (!snapshot.canSave) failed = true;
      return { state: snapshot.state, canSave: snapshot.canSave, previous };
    });
    queue = result.then(() => {}, () => {});
    return result;
  }
  return { refresh: () => run(), update: run };
}
