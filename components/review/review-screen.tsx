"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, Play } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { LevelTag } from "@/components/level-tag";
import { addDaysToDayKey, dayKeyInTimeZone } from "@/lib/date-time";
import type { CalendarBlock, ScheduleRevision } from "@/types/nextwise";

type Period = "today" | "week";
type BlockChange = {
  id: string;
  title: string;
  kind: "Added" | "Removed" | "Rescheduled";
  before?: CalendarBlock;
  after?: CalendarBlock;
};

const OUTCOME_LABELS = { completed: "Completed", partial: "Partial", blocked: "Blocked", skipped: "Skipped" };
const REVISION_LABELS = new Map([
  ["task details changed", "Task details changed"],
  ["a task was removed", "Task removed"],
  ["schedule preferences changed", "Schedule preferences changed"],
  ["a completed focus session", "Focus session completed"],
  ["a missed focus session", "Focus session skipped"],
  ["a blocked task", "Task blocked"],
  ["a partial focus session", "Focus session partially completed"],
]);
const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
});

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${remaining} min`;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
}

function getBlockChanges(revision: ScheduleRevision): BlockChange[] {
  const beforeById = new Map(revision.previousPlan.map((block) => [block.id, block]));
  const afterById = new Map(revision.updatedPlan.map((block) => [block.id, block]));
  const changes: BlockChange[] = [];
  for (const after of revision.updatedPlan) {
    const before = beforeById.get(after.id);
    if (!before) changes.push({ id: after.id, title: after.title, kind: "Added", after });
    else if (Date.parse(before.startAt) !== Date.parse(after.startAt) || Date.parse(before.endAt) !== Date.parse(after.endAt)) {
      changes.push({ id: after.id, title: after.title, kind: "Rescheduled", before, after });
    }
  }
  for (const before of revision.previousPlan) {
    if (!afterById.has(before.id)) changes.push({ id: before.id, title: before.title, kind: "Removed", before });
  }
  return changes;
}

function PlanChange({ revision, isLatest, timeZone }: { revision: ScheduleRevision; isLatest: boolean; timeZone: string }) {
  const dateTime = new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone,
  });
  const changes = getBlockChanges(revision);
  const summary = (["Rescheduled", "Added", "Removed"] as const).flatMap((kind) => {
    const count = changes.filter((change) => change.kind === kind).length;
    return count ? [`${count} ${kind.toLowerCase()}`] : [];
  }).join(" · ");
  const status = revision.undoneAt ? "Undone" : revision.accepted ? "Accepted" : isLatest ? "Awaiting acceptance" : null;
  const title = REVISION_LABELS.get(revision.trigger) ?? revision.trigger;

  return <details className="review-revision">
    <summary>
      <span className="review-revision-heading">
        <b>{title}</b>
        <time dateTime={revision.createdAt}>{dateTime.format(new Date(revision.createdAt))}</time>
      </span>
      <span className="review-revision-meta">
        <span>{summary || "No block changes"}</span>
        {status && <span className="review-status">{status}</span>}
      </span>
      <ChevronDown size={16} className="review-revision-chevron" aria-hidden="true" />
    </summary>
    <div className="review-revision-details">
      <p>{revision.explanation}</p>
      {changes.length > 0 && <ul className="review-block-changes">{changes.map(({ id, title, kind, before, after }) => (
        <li key={id}>
          <div className="review-block-title"><b>{title}</b><span>{kind}</span></div>
          {before && <p><span>{kind === "Removed" ? "Was scheduled for" : "Before"}</span> {dateTime.formatRange(new Date(before.startAt), new Date(before.endAt))}</p>}
          {after && <p><span>{kind === "Added" ? "Scheduled for" : "After"}</span> {dateTime.formatRange(new Date(after.startAt), new Date(after.endAt))}</p>}
        </li>
      ))}</ul>}
    </div>
  </details>;
}

export function ReviewScreen() {
  const { state, hydrated } = useNextwise();
  const [period, setPeriod] = useState<Period>("today");
  const [showAllChanges, setShowAllChanges] = useState(false);
  const now = new Date();
  const timeZone = state.preferences.timezone;
  const todayKey = dayKeyInTimeZone(now, timeZone);
  const startKey = period === "today" ? todayKey : addDaysToDayKey(todayKey, -6);
  const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone });

  const sessions = state.sessions
    .flatMap((session) => {
      if (!session.endedAt) return [];
      const endedAt = new Date(session.endedAt);
      if (!(endedAt <= now)) return [];
      const day = dayKeyInTimeZone(endedAt, timeZone);
      return day >= startKey ? [{ session, endedAt, day }] : [];
    })
    .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime());
  const sessionsByDay = new Map<string, typeof sessions>();
  for (const entry of sessions) {
    const daySessions = sessionsByDay.get(entry.day) ?? [];
    daySessions.push(entry);
    sessionsByDay.set(entry.day, daySessions);
  }

  const completedTasks = state.tasks.filter((task) => task.status === "completed");
  const focusMinutes = sessions.reduce((sum, { session }) => sum + (session.actualMinutes ?? 0), 0);
  const measured = sessions.filter(({ session }) => session.outcome === "completed" && session.actualMinutes !== undefined);
  const averageDifference = measured.length
    ? Math.round(measured.reduce((sum, { session }) => sum + ((session.actualMinutes ?? 0) - session.plannedMinutes), 0) / measured.length)
    : undefined;
  const levelCounts = ([1, 2, 3, 4] as const).map((level) => ({
    level,
    count: completedTasks.filter((task) => task.reasoningLevel === level).length,
  }));
  const disruptions = sessions.filter(({ session }) => session.outcome === "skipped" || session.outcome === "blocked");
  const recentChanges = state.revisions.slice(0, showAllChanges ? undefined : 5);

  if (!hydrated) return <div className="loading-line">Loading your review…</div>;

  return <div className="review-screen">
    <div className="page-heading"><h1>Review</h1></div>

    <div className="review-columns review-history">
      <section className="review-panel surface session-history" aria-labelledby="review-sessions-title">
        <div className="review-panel-head">
          <div>
            <h2 id="review-sessions-title">Session history</h2>
            <p>{sessions.length} ended {sessions.length === 1 ? "session" : "sessions"}</p>
          </div>
          <div className="review-period-toggle" role="group" aria-label="Session history period">
            <button type="button" aria-pressed={period === "today"} onClick={() => setPeriod("today")}>Today</button>
            <button type="button" aria-pressed={period === "week"} onClick={() => setPeriod("week")}>7 days</button>
          </div>
        </div>

        <dl key={period} className="review-metrics">
          <div className="review-metric"><dt>Focus time</dt><dd>{formatDuration(focusMinutes)}</dd></div>
          <div className="review-metric">
            <dt>Avg. vs estimate</dt>
            <dd>{averageDifference === undefined ? "—" : `${averageDifference > 0 ? "+" : ""}${averageDifference} min`}</dd>
            <small>Completed sessions</small>
          </div>
          <div className="review-metric"><dt>Disruptions</dt><dd>{disruptions.length}</dd><small>Blocked or skipped</small></div>
        </dl>

        {sessions.length ? Array.from(sessionsByDay, ([day, entries]) => <section className="review-session-day" key={day} aria-labelledby={`review-session-${day}`}>
          <h3 id={`review-session-${day}`}><time dateTime={day}>{day === todayKey ? "Today · " : ""}{dayFormat.format(new Date(`${day}T12:00:00Z`))}</time></h3>
          <ul className="session-list">{entries.map(({ session, endedAt }) => {
            const task = state.tasks.find((item) => item.id === session.taskId);
            return <li className="session-row" key={session.id}>
              <div className="session-main">
                <b>{task?.title ?? "Removed task"}</b>
                <div className="session-meta">
                  <time dateTime={session.endedAt}>{clock.format(endedAt)}</time>
                  <span className="session-status" data-outcome={session.outcome}>{session.outcome ? OUTCOME_LABELS[session.outcome] ?? "No outcome" : "No outcome"}</span>
                </div>
              </div>
              <div className="session-time">
                <b>{session.actualMinutes === undefined ? "Unrecorded" : `${formatDuration(session.actualMinutes)} actual`}</b>
                <span>{formatDuration(session.plannedMinutes)} planned</span>
              </div>
            </li>;
          })}</ul>
        </section>) : <div className="review-empty">
          <p>{period === "today" ? "No sessions ended today." : "No sessions ended in the last 7 days."}</p>
          <Link className="button button-primary" href="/focus"><Play size={14} aria-hidden="true" /> Start a focus session</Link>
        </div>}
      </section>

      <section className="review-panel surface" aria-labelledby="review-revisions-title">
        <div className="review-panel-head">
          <div><h2 id="review-revisions-title">Plan changes</h2><p>All time</p></div>
          <Link className="review-timeline-link" href="/timeline">Open Timeline <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        {recentChanges.length ? <div id="review-revisions">{recentChanges.map((revision, index) =>
          <PlanChange key={revision.id} revision={revision} isLatest={index === 0} timeZone={timeZone} />,
        )}</div> : <div className="review-empty"><p>Schedule updates will appear here when your plan changes.</p></div>}
        {state.revisions.length > 5 && <button type="button" className="button review-more" aria-expanded={showAllChanges} aria-controls="review-revisions" onClick={() => setShowAllChanges((value) => !value)}>
          {showAllChanges ? "Show recent changes" : `Show all ${state.revisions.length} changes`}
        </button>}
      </section>
    </div>

    <div className="review-columns">
      <section className="review-panel surface" aria-labelledby="review-completed-title">
        <div className="review-panel-head">
          <div><h2 id="review-completed-title">Completed work</h2><p>{completedTasks.length} {completedTasks.length === 1 ? "task" : "tasks"} · all time</p></div>
        </div>
        {completedTasks.length ? <ul className="review-task-list">{completedTasks.map((task) => <li className="review-task" key={task.id}>
          <span className="review-check"><Check size={13} aria-hidden="true" /></span>
          <div className="review-task-copy"><b>{task.title}</b><small>{task.project ?? "Personal"}</small></div>
          <LevelTag level={task.reasoningLevel} />
        </li>)}</ul> : <div className="review-empty">
          <p>No tasks marked complete yet.</p>
          <Link className="button" href="/inbox">View tasks <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>}
      </section>

      <section className="review-panel surface" aria-labelledby="review-reasoning-title">
        <div className="review-panel-head">
          <div><h2 id="review-reasoning-title">Reasoning mix</h2><p>Completed tasks · all time</p></div>
        </div>
        {completedTasks.length ? <div className="reasoning-bars">{levelCounts.map(({ level, count }) => <div className="reasoning-bar" key={level}>
          <LevelTag level={level} />
          <div className="reasoning-track" aria-hidden="true"><i style={{ width: `${count / completedTasks.length * 100}%` }} /></div>
          <span>{count}</span>
        </div>)}</div> : <div className="review-empty"><p>Reasoning levels will appear once you complete tasks.</p></div>}
      </section>
    </div>
  </div>;
}
