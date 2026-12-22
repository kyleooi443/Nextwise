"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, Clock3, Pin, RotateCcw, Undo2 } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { LevelTag } from "@/components/level-tag";
import { addDaysToDayKey, dayKeyInTimeZone, formatInTimeZone, localDateTimeToInstant } from "@/lib/date-time";
import { formatRelative } from "@/lib/scheduler";
import type { CalendarBlock } from "@/types/nextwise";

type ViewMode = "day" | "week";

function time(value: string, timeZone: string) {
  return formatInTimeZone(value, timeZone, { hour: "numeric", minute: "2-digit" });
}

function duration(block: CalendarBlock) {
  return Math.round((new Date(block.endAt).getTime() - new Date(block.startAt).getTime()) / 60_000);
}

function blockLabel(block: CalendarBlock) {
  if (block.kind === "fixed") return "Fixed commitment";
  if (block.kind === "break") return "Break";
  return "Focus block";
}

export function TimelineScreen() {
  const { state, hydrated, toggleBlockLock, acceptRevision, undoLatestRevision, setPreferences } = useNextwise();
  const [view, setView] = useState<ViewMode>("day");
  const [focusOnly, setFocusOnly] = useState(false);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setToday(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const timeZone = state.preferences.timezone;
  const todayKey = dayKeyInTimeZone(today, timeZone);
  const dayName = formatInTimeZone(today, timeZone, { weekday: "long", month: "long", day: "numeric" });

  const blocks = useMemo(() => [...state.blocks]
    .filter((block) => !focusOnly || block.kind === "flexible")
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()), [state.blocks, focusOnly]);
  const todayBlocks = blocks.filter((block) => dayKeyInTimeZone(block.startAt, timeZone) === todayKey);
  const nextBlock = todayBlocks.find((block) => new Date(block.startAt) > today);
  const focusMinutes = todayBlocks.filter((block) => block.kind === "flexible").reduce((total, block) => total + duration(block), 0);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const key = addDaysToDayKey(todayKey, index);
    const date = localDateTimeToInstant(key, "12:00", timeZone);
    const scheduled = blocks
      .filter((block) => dayKeyInTimeZone(block.startAt, timeZone) === key)
      .map((block) => ({ at: block.startAt, block, kind: "block" as const }));
    const deadlines = state.tasks.flatMap((task) =>
      task.status !== "completed" && task.deadlineAt && dayKeyInTimeZone(task.deadlineAt, timeZone) === key
        ? [{ at: task.deadlineAt, task, kind: "deadline" as const }]
        : []);
    const entries = [...scheduled, ...deadlines].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    return { date, key, entries };
  });
  const upcomingDeadlines = state.tasks
    .filter((task) => task.status !== "completed" && task.deadlineAt)
    .sort((a, b) => new Date(a.deadlineAt!).getTime() - new Date(b.deadlineAt!).getTime())
    .slice(0, 4);

  if (!hydrated) return <div className="loading-line">Loading your timeline…</div>;

  const filterButton = <button type="button" className="button timeline-filter-button" aria-pressed={focusOnly} onClick={() => setFocusOnly((value) => !value)}>
    {view === "day" ? "Focus only" : "Focus + deadlines"}
  </button>;

  return <div className="timeline-screen">
    <div className="page-heading timeline-heading">
      <h1>Timeline</h1>
      <div className="heading-actions">
        <div className="view-toggle timeline-view-toggle" role="group" aria-label="Timeline view">
          <button type="button" aria-pressed={view === "day"} className={view === "day" ? "selected" : ""} onClick={() => setView("day")}>Day</button>
          <button type="button" aria-pressed={view === "week"} className={view === "week" ? "selected" : ""} onClick={() => setView("week")}>Week</button>
        </div>
      </div>
    </div>

    {state.revisions[0] && <section className="timeline-revision surface" aria-live="polite">
      <div className="revision-icon"><RotateCcw size={15} aria-hidden="true" /></div>
      <div className="timeline-revision-copy">
        <b>{state.revisions[0].undoneAt ? "Previous plan restored" : "Your plan has been updated"}</b>
        <p>{state.revisions[0].undoneAt ? "The revision is retained in your history." : state.revisions[0].explanation}</p>
      </div>
      {!state.revisions[0].accepted && !state.revisions[0].undoneAt && <div className="timeline-revision-actions">
        <button type="button" className="button" onClick={undoLatestRevision}><Undo2 size={14} aria-hidden="true" /> Undo</button>
        <button type="button" className="button button-blue" onClick={() => acceptRevision(state.revisions[0].id)}><Check size={14} aria-hidden="true" /> Accept plan</button>
      </div>}
    </section>}

    {view === "day" ? <div className="timeline-layout">
      <section className="timeline-day surface" aria-labelledby="timeline-day-title">
        <div className="timeline-day-head">
          <div><span className="eyebrow">Today</span><h2 id="timeline-day-title">{dayName}</h2></div>
          {filterButton}
        </div>
        <div className="timeline-summary" aria-label="Today's schedule summary">
          <span><b>{todayBlocks.length}</b> {todayBlocks.length === 1 ? "event" : "events"}</span>
          <span><b>{focusMinutes} min</b> planned focus</span>
          <span className="timeline-local-time">Local time <b>{time(today.toISOString(), timeZone)}</b></span>
        </div>
        <div className="timeline-events">
          {todayBlocks.length ? todayBlocks.map((block) => {
            const task = state.tasks.find((item) => item.id === block.taskId);
            const due = task?.deadlineAt ? formatRelative(task.deadlineAt, today, timeZone) : null;
            const inProgress = new Date(block.startAt) <= today && new Date(block.endAt) > today;
            const status = inProgress ? "Now" : block.id === nextBlock?.id ? "Up next" : null;
            return <article key={block.id} className={`timeline-event event-${block.kind}`}>
              <div className="timeline-time">
                <time dateTime={block.startAt}>{time(block.startAt, timeZone)}</time>
                <time dateTime={block.endAt}>{time(block.endAt, timeZone)}</time>
              </div>
              <div className="timeline-spine" aria-hidden="true"><i /></div>
              <div className={`timeline-event-card${status ? " is-highlighted" : ""}`}>
                <div className="timeline-event-info">
                  <h3>{block.title}</h3>
                  <div className="event-kind">
                    <span>{blockLabel(block)} · {duration(block)} min</span>
                    {status && <span className="timeline-event-status">{status}</span>}
                  </div>
                  {task && <>
                    <div className="timeline-task-meta"><LevelTag level={task.reasoningLevel} />{due && <span className="tag">{due === "overdue" ? "Overdue" : `Due ${due}`}</span>}</div>
                    <p>{task.microStep}</p>
                  </>}
                </div>
                {block.kind === "flexible" && <button type="button" className="button timeline-lock-button" aria-label={`Pin ${block.title} in place`} aria-pressed={block.locked} onClick={() => toggleBlockLock(block.id)}>
                  <Pin size={14} aria-hidden="true" /> {block.locked ? "Pinned" : "Pin"}
                </button>}
              </div>
            </article>;
          }) : <div className="timeline-empty">
            <span className="timeline-empty-icon"><CalendarDays size={18} aria-hidden="true" /></span>
            <h3>{focusOnly ? "No focus blocks today" : "Your day is open"}</h3>
            {focusOnly
              ? <button type="button" className="button" onClick={() => setFocusOnly(false)}>Show all events</button>
              : <Link className="button button-primary" href="/inbox">Add a task <ArrowRight size={14} aria-hidden="true" /></Link>}
          </div>}
        </div>
        {focusMinutes > 0 && <div className="timeline-note"><Pin size={14} aria-hidden="true" /><span>Pinned blocks stay in place when your plan changes.</span></div>}
      </section>

      <aside className="timeline-side" aria-label="Schedule details">
        <section className="surface timeline-side-panel">
          <div className="timeline-panel-heading"><span className="timeline-panel-icon"><Clock3 size={15} aria-hidden="true" /></span><div><h2>Available focus time</h2><p>{state.preferences.availableMinutes} min available today</p></div></div>
          <div className="timeline-availability" role="group" aria-label="Available focus time">
            {[15, 30, 60, 120].map((minutes) => <button type="button" key={minutes} aria-pressed={state.preferences.availableMinutes === minutes} className={state.preferences.availableMinutes === minutes ? "selected" : ""} onClick={() => setPreferences({ availableMinutes: minutes })}>{minutes >= 60 ? `${minutes / 60} hr` : `${minutes} min`}</button>)}
          </div>
          <Link className="timeline-settings-link" href="/settings">Change availability in settings <ArrowRight size={12} aria-hidden="true" /></Link>
        </section>

        <section className="surface timeline-side-panel">
          <div className="timeline-panel-heading"><span className="timeline-panel-icon"><CalendarDays size={15} aria-hidden="true" /></span><div><h2>Deadlines</h2>{!upcomingDeadlines.length && <p>No tasks with due dates</p>}</div></div>
          {upcomingDeadlines.length ? <div className="timeline-deadlines">{upcomingDeadlines.map((task) => <Link className="timeline-deadline" href="/inbox" key={task.id}>
            <span className="timeline-deadline-copy"><b>{task.title}</b><small>{task.remainingMinutes} min remaining</small></span><span className="tag">{formatRelative(task.deadlineAt!, today, timeZone)}</span>
          </Link>)}</div> : <Link className="timeline-settings-link" href="/inbox">Review your tasks <ArrowRight size={12} aria-hidden="true" /></Link>}
        </section>

        <section className="surface timeline-side-panel timeline-focus-panel">
          <div className="timeline-panel-heading"><span className="timeline-panel-icon"><Clock3 size={15} aria-hidden="true" /></span><div><h2>Ready to focus?</h2><p>Record a missed or partial session to rebuild your plan around what remains.</p></div></div>
          <Link className="button button-primary timeline-focus-link" href="/focus"><Clock3 size={14} aria-hidden="true" /> Start a focus session</Link>
        </section>
      </aside>
    </div> : <section className="week-agenda surface" aria-labelledby="week-agenda-title">
      <div className="week-agenda-head">
        <h2 id="week-agenda-title">Next seven days</h2>
        {filterButton}
      </div>
      <div className="week-days">
        {weekDays.map(({ date, key, entries }, index) => <section className={`week-day ${index === 0 ? "is-today" : ""}`} key={key} aria-label={formatInTimeZone(date, timeZone, { weekday: "long", month: "long", day: "numeric" })}>
          <header><b>{formatInTimeZone(date, timeZone, { weekday: "short" })}</b><time dateTime={key}>{formatInTimeZone(date, timeZone, { month: "short", day: "numeric" })}</time>{index === 0 && <small>Today</small>}</header>
          <div className="week-day-events">
            {entries.map((entry) => entry.kind === "block" ? <div className={`week-event ${entry.block.kind}`} key={`block-${entry.block.id}`}>
              <time dateTime={entry.at}>{time(entry.at, timeZone)}</time>
              <b>{entry.block.title}</b>
              <span>{blockLabel(entry.block)}{entry.block.kind === "flexible" && entry.block.locked ? " · Pinned" : ""}</span>
            </div> : <Link className="week-event deadline" href="/inbox" key={`due-${entry.task.id}`}>
              <time dateTime={entry.at}>Due {time(entry.at, timeZone)}</time>
              <b>{entry.task.title}</b>
            </Link>)}
            {!entries.length && <span className="week-empty">{focusOnly ? "No focus or deadlines" : "Nothing planned"}</span>}
          </div>
        </section>)}
      </div>
    </section>}
  </div>;
}
