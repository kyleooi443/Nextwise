import type { FocusSession } from "../types/nextwise";

export function focusSecondsLeft(session: FocusSession, now = Date.now()): number {
  const asOf = session.pausedAt ? Date.parse(session.pausedAt) : now;
  const elapsed = Math.max(0, (asOf - Date.parse(session.startedAt)) / 1000 - session.pausedSeconds);
  return Math.max(0, Math.ceil(session.plannedMinutes * 60 - elapsed));
}
