import assert from "node:assert/strict";
import test from "node:test";
import { deriveFocusCalendar, deriveFocusYear, deriveInsightReport, getDailyReflection } from "./insights.ts";

const prefs = { name: "Ari", timezone: "Asia/Manila", workStart: "09:00", workEnd: "17:00", availableMinutes: 60, energy: "medium", theme: "system", contextPanelOpen: true };
const stateWith = (sessions = [], tasks = []) => ({ version: 1, tasks, blocks: [], sessions, revisions: [], preferences: prefs });
const session = (date, outcome = "completed", actualMinutes = 20, plannedMinutes = 25) => ({ id: `${date}-${outcome}`, taskId: "task", startedAt: `${date}T01:00:00.000Z`, endedAt: `${date}T01:20:00.000Z`, actualMinutes, plannedMinutes, outcome, pausedSeconds: 0 });

test("builds every saved-zone day, including zero buckets, with no invented activity", () => {
  const report = deriveInsightReport(stateWith(), 7, new Date("2026-10-26T01:00:00.000Z"));
  assert.equal(report.focusByDay.length, 7);
  assert.equal(report.focusByDay.at(-1).dateKey, "2026-10-26");
  assert.equal(report.focusByDay.at(-1).minutes, 0);
  assert.equal(report.metrics.endedSessions, 0);
  assert.equal(report.metrics.focusMinutes, 0);
  assert.equal(report.suggestions[0].href, "/focus");
});

test("aggregates only ended records in range and recognized outcome categories", () => {
  const records = [
    session("2026-10-26", "completed", 30),
    session("2026-10-25", "partial", 12),
    { ...session("2026-10-24", "blocked"), actualMinutes: undefined },
    session("2026-10-23", "skipped", 0),
    { ...session("2026-10-22", undefined, 8), endedAt: undefined },
    session("2026-09-01", "completed", 50),
    { ...session("2026-10-21", "unknown", 9) },
  ];
  const report = deriveInsightReport(stateWith(records), 7, new Date("2026-10-26T01:00:00.000Z"));
  assert.equal(report.metrics.endedSessions, 5);
  assert.equal(report.metrics.completedSessions, 1);
  assert.equal(report.metrics.focusMinutes, 51);
  assert.equal(report.focusByDay.find((day) => day.dateKey === "2026-10-26").minutes, 30);
  assert.deepEqual(report.outcomes, { completed: 1, partial: 1, blocked: 1, skipped: 1 });
});

test("limits comparative suggestions below five eligible samples and offers useful actions", () => {
  const tasks = [{ id: "open", status: "todo", remainingMinutes: 10 }];
  const sparse = deriveInsightReport(stateWith([session("2026-10-26"), session("2026-10-25", "blocked", 15), session("2026-10-24", "skipped", 0)], tasks), 7, new Date("2026-10-26T01:00:00.000Z"));
  assert.deepEqual(sparse.suggestions.map(({ id }) => id), ["shorter-session", "inbox", "keep-recording"]);
  assert.equal(sparse.eligibleSampleCount, 2);

  const records = Array.from({ length: 5 }, (_, index) => session(`2026-10-2${6 - index}`, "completed", 31, 25));
  const enough = deriveInsightReport(stateWith(records, tasks), 7, new Date("2026-10-26T01:00:00.000Z"));
  assert.equal(enough.eligibleSampleCount, 5);
  assert.ok(enough.suggestions.some(({ id }) => id === "estimates"));
  assert.ok(enough.suggestions.length <= 3);
});

test("daily reflection is stable by saved-zone day and changes across local midnight", () => {
  const first = getDailyReflection(new Date("2026-10-25T16:00:00.000Z"), "Asia/Manila");
  const sameDay = getDailyReflection(new Date("2026-10-26T01:00:00.000Z"), "Asia/Manila");
  const nextDay = getDailyReflection(new Date("2026-10-26T16:00:00.000Z"), "Asia/Manila");
  assert.deepEqual(first, sameDay);
  assert.notEqual(first.dayKey, nextDay.dayKey);
  assert.notEqual(first.text, "");
  assert.notEqual(getDailyReflection(new Date("2026-10-30T16:00:00.000Z"), "Asia/Manila").text, getDailyReflection(new Date("2026-10-31T16:00:00.000Z"), "Asia/Manila").text);
});

test("assigns sessions to the saved-zone end date across UTC midnight", () => {
  const justAfterLocalMidnight = { ...session("2026-10-25"), endedAt: "2026-10-25T16:30:00.000Z" };
  const report = deriveInsightReport(stateWith([justAfterLocalMidnight]), 7, new Date("2026-10-26T01:00:00.000Z"));
  assert.equal(report.focusByDay.find((day) => day.dateKey === "2026-10-26").sessionCount, 1);
});

test("focus calendar starts on a Monday and ends today in the saved time zone", () => {
  const days = deriveFocusCalendar(stateWith(), new Date("2026-10-25T16:30:00.000Z"));
  assert.equal(days.length, 78);
  assert.equal(days[0].dateKey, "2026-08-10");
  assert.equal(days.at(-1).dateKey, "2026-10-26");
  assert.ok(days.every((day) => day.minutes === 0 && day.sessionCount === 0));
});

test("focus calendar combines ended sessions on the local end date and leaves future days out", () => {
  const records = [
    { ...session("2026-10-25", "completed", 25), endedAt: "2026-10-25T16:30:00.000Z" },
    session("2026-10-26", "partial", 10),
    session("2026-10-26", "skipped", 0),
    { ...session("2026-10-26", "blocked", 60), endedAt: undefined },
    session("2026-10-27", "completed", 45),
    session("2026-08-09", "completed", 45),
  ];
  const days = deriveFocusCalendar(stateWith(records), new Date("2026-10-26T04:00:00.000Z"));
  assert.deepEqual(days.at(-1), { dateKey: "2026-10-26", label: "", minutes: 35, sessionCount: 3 });
  assert.equal(days.reduce((total, day) => total + day.minutes, 0), 35);
});

test("the year view starts on the first day of the earliest of twelve calendar months", () => {
  const days = deriveFocusYear(stateWith(), new Date("2024-08-15T08:00:00Z"));
  assert.equal(days[0].dateKey, "2023-09-01");
  assert.equal(days.at(-1).dateKey, "2024-08-15");
  assert.equal(new Set(days.map((day) => day.dateKey.slice(0, 7))).size, 12);
  assert.ok(days.some((day) => day.dateKey === "2024-02-29"));
});

test("the year view includes the local start and end dates and excludes surrounding dates", () => {
  const records = [
    { ...session("2026-01-31", "completed", 25), endedAt: "2026-01-31T16:10:00.000Z" },
    { ...session("2027-01-04", "partial", 30), endedAt: "2027-01-04T16:10:00.000Z" },
    session("2026-01-31", "completed", 60),
    session("2027-01-06", "completed", 60),
  ];
  const days = deriveFocusYear(stateWith(records), new Date("2027-01-04T17:00:00Z"));
  assert.equal(days[0].dateKey, "2026-02-01");
  assert.equal(days[0].minutes, 25);
  assert.equal(days.at(-1).dateKey, "2027-01-05");
  assert.equal(days.at(-1).minutes, 30);
  assert.equal(days.reduce((total, day) => total + day.minutes, 0), 55);
});
