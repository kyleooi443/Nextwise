import { dayKeyInTimeZone } from "./date-time.ts";
import type { AppState, ScheduleRevision } from "@/types/nextwise";

export function deriveTodayActivity(state: Pick<AppState, "blocks" | "sessions" | "preferences">, now: Date = new Date()) {
  const { timezone } = state.preferences;
  const dayKey = dayKeyInTimeZone(now, timezone);
  const blocks = state.blocks.filter((block) => dayKeyInTimeZone(block.startAt, timezone) === dayKey);
  const focusMinutes = state.sessions.reduce((total, session) => {
    if (!session.endedAt || dayKeyInTimeZone(session.endedAt, timezone) !== dayKey) return total;
    return typeof session.actualMinutes === "number" && Number.isFinite(session.actualMinutes) && session.actualMinutes > 0
      ? total + session.actualMinutes
      : total;
  }, 0);
  return { dayKey, blocks, focusMinutes };
}

export function describeTodayDeadlines(tasks: Pick<AppState["tasks"][number], "deadlineAt" | "status">[], dayKey: string, timeZone: string) {
  let dueToday = 0;
  let overdue = 0;
  for (const { deadlineAt, status } of tasks) {
    if (!deadlineAt || status === "completed" || !Number.isFinite(Date.parse(deadlineAt))) continue;
    const deadlineDay = dayKeyInTimeZone(deadlineAt, timeZone);
    if (deadlineDay === dayKey) dueToday++;
    if (deadlineDay < dayKey) overdue++;
  }
  if (dueToday && overdue) return `${dueToday} due today, ${overdue} overdue.`;
  if (dueToday) return `${dueToday} ${dueToday === 1 ? "task" : "tasks"} due today.`;
  if (overdue) return `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}.`;
  return "Nothing due today.";
}

export function describeScheduleChanges(revision: Pick<ScheduleRevision, "previousPlan" | "updatedPlan">) {
  const previous = new Map(revision.previousPlan.map((block) => [block.id, block]));
  let added = 0;
  let rescheduled = 0;
  let edited = 0;

  for (const block of revision.updatedPlan) {
    const old = previous.get(block.id);
    if (!old) {
      added++;
      continue;
    }
    previous.delete(block.id);
    if (Date.parse(block.startAt) !== Date.parse(old.startAt) || Date.parse(block.endAt) !== Date.parse(old.endAt)) {
      rescheduled++;
    } else if (block.title !== old.title || block.locked !== old.locked || block.kind !== old.kind || block.taskId !== old.taskId) {
      edited++;
    }
  }

  return [
    { count: added, action: "added" },
    { count: rescheduled, action: "rescheduled" },
    { count: edited, action: "edited" },
    { count: previous.size, action: "removed" },
  ].filter(({ count }) => count > 0)
    .map(({ count, action }) => `${count} ${count === 1 ? "block" : "blocks"} ${action}.`)
    .join(" ");
}
