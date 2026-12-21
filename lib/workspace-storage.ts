import { isValidTimeZone } from "./date-time.ts";
import type { AppState } from "../types/nextwise";

export function loadWorkspace(browser: Pick<Window, "localStorage">, key: string, fallback: AppState) {
  try {
    const raw = browser.localStorage.getItem(key);
    if (raw === null) return { state: fallback, canSave: true };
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
    return { state, canSave: true };
  } catch {
    return { state: fallback, canSave: false };
  }
}

export function saveWorkspace(
  browser: Pick<Window, "localStorage">,
  key: string,
  state: AppState,
  canSave: boolean,
) {
  if (!canSave) return false;
  try {
    browser.localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
