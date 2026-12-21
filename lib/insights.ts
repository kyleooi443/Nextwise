import { addDaysToDayKey, dayKeyInTimeZone } from "./date-time.ts";
import type { AppState, FocusOutcome, FocusSession } from "@/types/nextwise";

export type InsightDay = { dateKey: string; label: string; minutes: number; sessionCount: number };
export type InsightSuggestion = {
  id: string;
  title: string;
  evidence: string;
  actionLabel: string;
  href: "/focus" | "/inbox" | "/timeline" | "/settings";
};
export type InsightReport = {
  rangeDays: 7 | 30;
  focusByDay: InsightDay[];
  outcomes: Record<FocusOutcome, number>;
  metrics: { endedSessions: number; completedSessions: number; focusMinutes: number; averageActualMinutes?: number };
  eligibleSampleCount: number;
  suggestions: InsightSuggestion[];
};

const OUTCOMES: FocusOutcome[] = ["completed", "partial", "blocked", "skipped"];
const REFLECTIONS = [
  "A small, clear next step is enough to begin.",
  "Protect one useful block of attention today.",
  "Progress grows when the next action feels doable.",
  "Make room for the work that matters most.",
  "A thoughtful pause can help you choose what comes next.",
  "Keep the plan flexible and the next step concrete.",
  "Steady effort gives important work a place to land.",
  "Start with what you can move forward now.",
];

function collectFocusDays(sessions: FocusSession[], start: string, dayCount: number, timeZone: string) {
  const days = new Map(Array.from({ length: dayCount }, (_, index) => {
    const dateKey = addDaysToDayKey(start, index);
    return [dateKey, { dateKey, label: "", minutes: 0, sessionCount: 0 }];
  }));
  const rangedSessions: FocusSession[] = [];
  let actualMinutesTotal = 0;
  let actualMinutesCount = 0;

  for (const session of sessions) {
    if (!session.endedAt || !Number.isFinite(Date.parse(session.endedAt))) continue;
    const day = days.get(dayKeyInTimeZone(session.endedAt, timeZone));
    if (!day) continue;
    rangedSessions.push(session);
    day.sessionCount += 1;
    const minutes = session.actualMinutes;
    if (typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0) {
      day.minutes += minutes;
      actualMinutesTotal += minutes;
      actualMinutesCount += 1;
    }
  }

  return { days: [...days.values()], rangedSessions, actualMinutesTotal, actualMinutesCount };
}

export function deriveFocusCalendar(
  state: Pick<AppState, "sessions" | "preferences">,
  now = new Date(),
) {
  const timeZone = state.preferences.timezone;
  const today = dayKeyInTimeZone(now, timeZone);
  const weekday = new Date(`${today}T12:00:00.000Z`).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const daysBeforeToday = 11 * 7 + daysSinceMonday;
  const start = addDaysToDayKey(today, -daysBeforeToday);
  return collectFocusDays(state.sessions, start, daysBeforeToday + 1, timeZone).days;
}

export function deriveFocusYear(
  state: Pick<AppState, "sessions" | "preferences">,
  now = new Date(),
) {
  const timeZone = state.preferences.timezone;
  const today = new Date(`${dayKeyInTimeZone(now, timeZone)}T00:00:00Z`);
  const start = new Date(today);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 11);
  const dayCount = (today.getTime() - start.getTime()) / 86_400_000 + 1;
  return collectFocusDays(state.sessions, start.toISOString().slice(0, 10), dayCount, timeZone).days;
}

export function deriveInsightReport(state: AppState, rangeDays: 7 | 30, now: Date = new Date()): InsightReport {
  const timeZone = state.preferences.timezone;
  const today = dayKeyInTimeZone(now, timeZone);
  const firstDay = addDaysToDayKey(today, -(rangeDays - 1));
  const { days, rangedSessions, actualMinutesTotal, actualMinutesCount } = collectFocusDays(state.sessions, firstDay, rangeDays, timeZone);
  const outcomes: Record<FocusOutcome, number> = { completed: 0, partial: 0, blocked: 0, skipped: 0 };
  for (const session of rangedSessions) {
    if (OUTCOMES.includes(session.outcome as FocusOutcome)) outcomes[session.outcome as FocusOutcome] += 1;
  }
  const labels = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...(rangeDays === 7 ? { weekday: "short" } : {}), month: rangeDays === 7 ? "short" : "numeric", day: "numeric" });
  const focusByDay = days.map((day) => ({ ...day, label: labels.format(new Date(`${day.dateKey}T12:00:00.000Z`)) }));
  const eligible = rangedSessions.filter((session) => OUTCOMES.includes(session.outcome as FocusOutcome)
    && session.outcome !== "skipped"
    && typeof session.actualMinutes === "number"
    && Number.isFinite(session.actualMinutes));
  const completed = rangedSessions.filter((session) => session.outcome === "completed");
  const suggestions: InsightSuggestion[] = [];
  if (rangedSessions.length === 0) {
    suggestions.push({ id: "start-focus", title: "Start with a short focus block", evidence: "There are no ended focus sessions in this date range yet.", actionLabel: "Start focus", href: "/focus" });
  } else {
    const interruptions = outcomes.blocked + outcomes.skipped;
    if (interruptions >= 2) suggestions.push({ id: "shorter-session", title: "Try a shorter focus block", evidence: `${interruptions} sessions were blocked or skipped in this range.`, actionLabel: "Choose a focus block", href: "/focus" });
    const completedWithActual = rangedSessions.filter((session) => session.outcome === "completed" && typeof session.actualMinutes === "number" && Number.isFinite(session.actualMinutes));
    const averageOverPlan = completedWithActual.length
      ? completedWithActual.reduce((sum, session) => sum + session.actualMinutes! - session.plannedMinutes, 0) / completedWithActual.length
      : 0;
    if (eligible.length >= 5 && completedWithActual.length >= 2 && averageOverPlan >= 5) {
      suggestions.push({ id: "estimates", title: "Refresh task time estimates", evidence: `${completedWithActual.length} completed sessions averaged ${Math.round(averageOverPlan)} minutes longer than planned.`, actionLabel: "Review tasks", href: "/inbox" });
    }
  }
  const openTaskCount = state.tasks.filter((task) => task.status !== "completed").length;
  if (openTaskCount > 0) suggestions.push({ id: "inbox", title: "Choose what to work on next", evidence: `${openTaskCount} open ${openTaskCount === 1 ? "task is" : "tasks are"} available in your Inbox.`, actionLabel: "Open Inbox", href: "/inbox" });
  if (suggestions.length < 3 && rangedSessions.length > 0 && eligible.length < 5) {
    suggestions.push({ id: "keep-recording", title: "Keep recording focus sessions", evidence: `${eligible.length} eligible session${eligible.length === 1 ? "" : "s"} so far; comparisons need at least 5.`, actionLabel: "View timeline", href: "/timeline" });
  }
  return {
    rangeDays,
    focusByDay,
    outcomes,
    metrics: {
      endedSessions: rangedSessions.length,
      completedSessions: completed.length,
      focusMinutes: actualMinutesTotal,
      ...(actualMinutesCount ? { averageActualMinutes: Math.round(actualMinutesTotal / actualMinutesCount) } : {}),
    },
    eligibleSampleCount: eligible.length,
    suggestions: suggestions.slice(0, 3),
  };
}

export function getDailyReflection(now: Date, timeZone: string): { text: string; dayKey: string } {
  const dayKey = dayKeyInTimeZone(now, timeZone);
  const dayNumber = Math.floor(Date.parse(`${dayKey}T12:00:00.000Z`) / 86_400_000);
  return { text: REFLECTIONS[dayNumber % REFLECTIONS.length], dayKey };
}

