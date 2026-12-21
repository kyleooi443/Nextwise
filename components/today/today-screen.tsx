"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ArrowRight, Check, ChevronDown, ChevronRight, Clock3, Play, RefreshCw, TriangleAlert, Undo2 } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { LevelTag } from "@/components/level-tag";
import { deriveTodayActivity } from "@/lib/today";
import { formatInTimeZone } from "@/lib/date-time";
import { formatRelative, recommendNext } from "@/lib/scheduler";

const TIME_WINDOWS = [
  { label: "15 min", value: 15 },
  { label: "30 min", value: 30 },
  { label: "1 hr", value: 60 },
  { label: "2 hr+", value: 120 },
];

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function shortTime(value: string, timeZone: string) {
  return formatInTimeZone(value, timeZone, { hour: "numeric", minute: "2-digit" });
}

function deadlineLabel(value: string, now: Date, timeZone: string) {
  const relative = formatRelative(value, now, timeZone);
  return relative === "overdue" ? "Overdue" : `Due ${relative}`;
}

export function TodayScreen() {
  const router = useRouter();
  const { state, hydrated, setPreferences, setRecommendationOverride, startFocus, snoozeTask, blockTask, completeTask, acceptRevision, undoLatestRevision } = useNextwise();
  const taskHeading = useRef<HTMLHeadingElement>(null);

  if (!hydrated) return <div className="loading-line" role="status">Loading your plan…</div>;

  const now = new Date();
  const timeZone = state.preferences.timezone;
  const { blocks, focusMinutes } = deriveTodayActivity(state, now);
  const localHour = Number(formatInTimeZone(now, timeZone, { hour: "2-digit", hourCycle: "h23" }));
  const dateText = formatInTimeZone(now, timeZone, { weekday: "long", month: "short", day: "numeric" });
  const name = state.preferences.name.split(" ")[0] || "there";
  const { ranked, risks, unavailable } = recommendNext(state, now);
  const recommendation = ranked.find((item) => item.taskId === state.recommendationOverrideId) ?? ranked[0];
  const task = state.tasks.find((item) => item.id === recommendation?.taskId);
  const alternatives = ranked.filter((item) => item.taskId !== recommendation?.taskId).slice(0, 3);
  const completed = state.tasks.filter((item) => item.status === "completed").length;
  const revision = state.revisions[0];
  const sortedBlocks = [...blocks].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const remainingBlocks = sortedBlocks.filter((block) => Date.parse(block.endAt) > now.getTime());
  const schedule = (remainingBlocks.length ? remainingBlocks : sortedBlocks).slice(0, 3);

  return <div className="today-screen">
    <header className="page-heading today-heading">
      <div className="date-line">{dateText}</div>
      <h1>{greeting(localHour)}, {name}.</h1>
    </header>

    <div className={`today-grid${state.preferences.contextPanelOpen ? "" : " context-closed"}`}>
      <div className="today-main-column">
        <section className="recommendation surface" aria-labelledby="next-action-title">
          <div className="recommendation-label">Recommended next</div>
          {task && recommendation ? <>
            <h2 id="next-action-title" ref={taskHeading} tabIndex={-1}>{task.title}</h2>
            <div className="task-meta">
              <span className="duration"><Clock3 size={15} aria-hidden="true" />{recommendation.durationMinutes} min</span>
              <LevelTag level={task.reasoningLevel} />
              {task.importance >= 0.8 && <span className="tag">High priority</span>}
              {task.deadlineAt && <span className={`tag${Date.parse(task.deadlineAt) < now.getTime() ? " tag-danger" : ""}`}>{deadlineLabel(task.deadlineAt, now, timeZone)}</span>}
            </div>
            <div className="micro-step">
              <span>First step</span>
              <p>{task.microStep}</p>
            </div>
            <div className="action-row">
              <button className="button button-primary" onClick={() => { startFocus(task.id, recommendation.durationMinutes); router.push("/focus"); }}>
                <Play size={15} fill="currentColor" aria-hidden="true" /> Start focus
              </button>
              <button className="button" onClick={() => completeTask(task.id)}><Check size={16} aria-hidden="true" /> Mark complete</button>
              <details className="task-actions" key={task.id}>
                <summary className="button">More actions <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="task-action-list surface">
                  <button type="button" onClick={() => snoozeTask(task.id)}>Snooze for 1 hour</button>
                  <button type="button" onClick={() => blockTask(task.id)}>Mark as blocked</button>
                </div>
              </details>
            </div>
            <details className="recommendation-reasons">
              <summary>Why this task? <ChevronDown size={14} aria-hidden="true" /></summary>
              <ul className="factor-list">
                {recommendation.factors.filter((factor) => factor.key !== "penalty" || factor.points < 0).map((factor) => (
                  <li key={factor.key}><b>{factor.label}</b><span>{factor.reason}</span></li>
                ))}
              </ul>
            </details>
          </> : <div className="empty-recommendation">
            <h2 id="next-action-title">No tasks ready</h2>
            <p>{unavailable.length ? "Some tasks are waiting on dependencies. Check your inbox for what’s blocking them." : "Open your inbox to review tasks or add something new."}</p>
            <Link href="/inbox" className="button button-primary">Open inbox <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>}
        </section>

        {alternatives.length > 0 && <section className="today-alternatives" aria-labelledby="alternative-tasks-title">
          <div className="today-section-head">
            <h2 id="alternative-tasks-title">Other tasks you could start</h2>
            <Link href="/inbox">View inbox <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <ul className="alternative-list surface">
            {alternatives.map((item) => {
              const alternative = state.tasks.find((candidate) => candidate.id === item.taskId)!;
              return <li key={item.taskId}>
                <button type="button" onClick={() => { setRecommendationOverride(item.taskId); taskHeading.current?.focus(); }}>
                  <span>{alternative.title}</span>
                  <span className="duration">{item.durationMinutes} min</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul>
        </section>}

        <section className="today-summary surface" aria-label="Workspace progress">
          <div>
            <h2>Tasks completed</h2>
            <p><b>{completed}</b> of {state.tasks.length}</p>
          </div>
          <div>
            <h2>Focus today</h2>
            <p><b>{focusMinutes}</b> min</p>
          </div>
          <Link href="/insights">View insights <ArrowRight size={14} aria-hidden="true" /></Link>
        </section>
      </div>

      {state.preferences.contextPanelOpen && <aside className="today-context" aria-label="Today’s context">
        <section className="context-section surface" aria-labelledby="focus-settings-title">
          <div className="today-section-head"><h2 id="focus-settings-title">Focus settings</h2></div>
          <div className="time-checkin">
            <div className="control-label" id="time-window-label">Available time</div>
            <div className="segmented-control" role="group" aria-labelledby="time-window-label">
              {TIME_WINDOWS.map(({ label, value }) => <button type="button" key={value} aria-pressed={state.preferences.availableMinutes === value} onClick={() => setPreferences({ availableMinutes: value })}>{label}</button>)}
            </div>
            <div className="control-label energy-label" id="energy-label">Energy</div>
            <div className="energy-control" role="group" aria-labelledby="energy-label">
              {(["low", "medium", "high"] as const).map((energy) => <button type="button" key={energy} aria-pressed={state.preferences.energy === energy} onClick={() => setPreferences({ energy })}>{energy}</button>)}
            </div>
          </div>
        </section>

        <section className="context-section surface" aria-labelledby="today-schedule-title">
          <div className="today-section-head">
            <h2 id="today-schedule-title">Today’s schedule</h2>
            <Link href="/timeline">View timeline <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {schedule.length ? <ul className="day-schedule">
            {schedule.map((block) => <li key={block.id} data-kind={block.kind}>
              <time dateTime={block.startAt}>{shortTime(block.startAt, timeZone)}</time>
              <div><b>{block.title}</b><span>{block.kind === "break" ? "Break" : block.locked || block.kind === "fixed" ? "Fixed" : "Flexible"} · ends {shortTime(block.endAt, timeZone)}</span></div>
            </li>)}
          </ul> : <p className="schedule-empty">No blocks scheduled today.</p>}
        </section>

        {(risks.length > 0 || unavailable.length > 0) && <section className="context-section surface" aria-labelledby="attention-title">
          <div className="today-section-head"><h2 id="attention-title"><TriangleAlert size={16} aria-hidden="true" /> Needs attention</h2><Link href="/inbox">View inbox <ArrowRight size={14} aria-hidden="true" /></Link></div>
          {risks.length > 0 && <ul className="risk-list">
            {risks.slice(0, 3).map((risk) => <li key={risk.id}><b>{risk.title}</b><span>{deadlineLabel(risk.deadlineAt!, now, timeZone)} · {risk.remainingMinutes} min remaining</span></li>)}
          </ul>}
          {unavailable.length > 0 && <p className="dependency-note">{unavailable.length} {unavailable.length === 1 ? "task is" : "tasks are"} waiting on dependencies.</p>}
        </section>}

        {revision && !revision.accepted && !revision.undoneAt && <section className="revision-card surface">
          <RefreshCw size={16} aria-hidden="true" />
          <div><h2>Plan updated</h2><p>{revision.explanation}</p></div>
          <button className="icon-button" aria-label="Undo latest schedule revision" onClick={undoLatestRevision}><Undo2 size={16} aria-hidden="true" /></button>
          <button className="revision-accept" onClick={() => acceptRevision(revision.id)}>Accept</button>
        </section>}
      </aside>}
    </div>
  </div>;
}
