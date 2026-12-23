"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Check, ChevronDown, ChevronRight, Ellipsis, Moon, Play, SlidersHorizontal, Sun, TriangleAlert, Undo2, X } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { FocusCalendar } from "@/components/insights/focus-calendar";
import { deriveTodayActivity, describeScheduleChanges, describeTodayDeadlines } from "@/lib/today";
import { formatInTimeZone } from "@/lib/date-time";
import { deriveFocusYear } from "@/lib/insights";
import { formatRelative, recommendNext } from "@/lib/scheduler";

const TIME_WINDOWS = [
  { label: "15 min", value: 15 },
  { label: "30 min", value: 30 },
  { label: "1 hr", value: 60 },
  { label: "2 hr+", value: 120 },
];

const ENERGY_LEVELS = ["low", "medium", "high"] as const;

function shortTime(value: string, timeZone: string) {
  return formatInTimeZone(value, timeZone, { hour: "numeric", minute: "2-digit" });
}

function deadlineLabel(value: string, now: Date, timeZone: string) {
  const relative = formatRelative(value, now, timeZone);
  return relative === "overdue" ? "Overdue" : `Due ${relative}`;
}

function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== "Escape" || !event.currentTarget.open) return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
}

export function TodayScreen() {
  const router = useRouter();
  const { state, hydrated, setPreferences, setRecommendationOverride, startFocus, snoozeTask, blockTask, completeTask, acceptRevision, undoLatestRevision } = useNextwise();
  const taskHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    function dismiss(event: Event) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      document.querySelectorAll<HTMLDetailsElement>(".today-focus-settings[open], .task-actions[open]").forEach(menu => {
        if (!menu.contains(target)) menu.open = false;
      });
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  const focusSuggestedTask = useRef(false);
  const scheduleHeading = useRef<HTMLHeadingElement>(null);
  const energySlider = useRef<HTMLInputElement>(null);
  const [energyPreview, setEnergyPreview] = useState<number | null>(null);

  useEffect(() => {
    const slider = energySlider.current;
    if (!hydrated || !slider) return;

    const commitEnergy = () => {
      const energy = ENERGY_LEVELS[slider.valueAsNumber];
      if (energy) setPreferences({ energy });
      setEnergyPreview(null);
    };

    // The native change event commits the selection after a drag.
    slider.addEventListener("change", commitEnergy);
    return () => slider.removeEventListener("change", commitEnergy);
  }, [hydrated, setPreferences]);

  useEffect(() => {
    if (!focusSuggestedTask.current) return;
    focusSuggestedTask.current = false;
    taskHeading.current?.focus();
  }, [state.recommendationOverrideId]);

  if (!hydrated) return <div className="loading-line" role="status">Loading your plan…</div>;

  const now = new Date();
  const timeZone = state.preferences.timezone;
  const { blocks, dayKey } = deriveTodayActivity(state, now);
  const dateText = formatInTimeZone(now, timeZone, { weekday: "short", month: "short", day: "numeric" });
  const timeWindow = TIME_WINDOWS.find((window) => window.value === state.preferences.availableMinutes)?.label ?? `${state.preferences.availableMinutes} min`;
  const energyStep = energyPreview ?? Math.max(0, ENERGY_LEVELS.indexOf(state.preferences.energy));
  const energy = ENERGY_LEVELS[energyStep];
  const eye = energy === "high" ? "^" : energy === "low" ? "˘" : "•";
  const deadlineSummary = describeTodayDeadlines(state.tasks, dayKey, timeZone);
  const { ranked, risks, unavailable } = recommendNext(state, now);
  const urgentTasks = risks.sort((a, b) => Date.parse(a.deadlineAt!) - Date.parse(b.deadlineAt!)).slice(0, 3);
  const recommendation = ranked.find((item) => item.taskId === state.recommendationOverrideId) ?? ranked[0];
  const task = state.tasks.find((item) => item.id === recommendation?.taskId);
  const suggestedDeadline = task?.deadlineAt ? deadlineLabel(task.deadlineAt, now, timeZone) : undefined;
  const alternatives = ranked.filter((item) => item.taskId !== recommendation?.taskId).slice(0, 3);
  const completed = state.tasks.filter((item) => item.status === "completed").length;
  const revision = state.revisions[0];
  const scheduleUpdate = revision && !revision.accepted && !revision.undoneAt
    ? describeScheduleChanges(revision)
    : "";
  const sortedBlocks = [...blocks].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const remainingBlocks = sortedBlocks.filter((block) => Date.parse(block.endAt) > now.getTime());
  const schedule = remainingBlocks.length ? remainingBlocks.slice(0, 3) : sortedBlocks.slice(-3);

  const focusColor = state.preferences.focusColor ?? "energy";
  return <div className="today-screen" data-energy={energy} data-accent={focusColor === "energy" ? undefined : focusColor}>
    <header className="today-heading">
      <div>
        <div className="today-title">
          <h1>Today</h1>
          <span className="today-companion" aria-hidden="true">
            (<span>{eye}</span>{urgentTasks.length ? "﹏" : "‿"}<span>{eye}</span>)
          </span>
          <time dateTime={dayKey}>{dateText}</time>
        </div>
        <p className="today-brief">{timeWindow} free · {deadlineSummary.replace(/\.$/, "")}</p>
      </div>
      <div className="today-controls">
        <details className="today-focus-settings" onKeyDown={closeOnEscape}>
          <summary aria-label={`Focus settings, ${timeWindow} available, ${energy} energy`}>
            <span className="focus-settings-icon"><SlidersHorizontal key={energy} size={17} aria-hidden="true" /></span>
            <span><b>Focus settings</b><small>{energy} energy</small></span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <div className="today-control-panel surface">
            <h2>Focus settings</h2>
            <div className="control-label" id="time-window-label">Available time</div>
            <div className="segmented-control" role="group" aria-labelledby="time-window-label">
              {TIME_WINDOWS.map(({ label, value }) => <button type="button" key={value} aria-pressed={state.preferences.availableMinutes === value} onClick={() => setPreferences({ availableMinutes: value })}>{label}</button>)}
            </div>
            <div className="control-label energy-label">
              <label htmlFor="focus-energy">Energy</label>
              <span>{energy}</span>
            </div>
            <div className="energy-slider" data-energy={energy}>
              <div className="energy-stops" aria-hidden="true">
                {ENERGY_LEVELS.map((level, index) => <span key={level} data-filled={index <= energyStep} />)}
              </div>
              <input
                ref={energySlider}
                id="focus-energy"
                type="range"
                min={0}
                max={ENERGY_LEVELS.length - 1}
                step={1}
                value={energyStep}
                aria-valuetext={energy}
                onInput={(event) => setEnergyPreview(event.currentTarget.valueAsNumber)}
              />
            </div>
          </div>
        </details>
        <button className="today-appearance" type="button" aria-label="Toggle light or dark appearance" title="Toggle appearance" onClick={() => {
          setPreferences({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });
        }}>
          <Moon className="appearance-moon" size={19} aria-hidden="true" />
          <Sun className="appearance-sun" size={19} aria-hidden="true" />
        </button>
      </div>
    </header>

    <FocusCalendar days={deriveFocusYear(state, now)} availableMinutes={state.preferences.availableMinutes} />

    {state.preferences.contextPanelOpen && (risks.length > 0 || unavailable.length > 0) && <section className="today-attention" aria-labelledby="attention-title">
      <div className="today-section-head">
        <h2 id="attention-title">
          <span className="attention-icon" aria-hidden="true"><TriangleAlert size={17} /></span>
          Needs attention
        </h2>
        <Link href="/inbox">View inbox <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      {urgentTasks.length > 0 && <ul className="risk-list">
        {urgentTasks.map((risk) => {
          const deadline = deadlineLabel(risk.deadlineAt!, now, timeZone);
          return <li key={risk.id}>
            <Link className="risk-task" href={`/inbox?q=${encodeURIComponent(risk.title)}`}>
              <span className="today-row-detail">
                <b>{risk.title}</b>
                <span>{risk.remainingMinutes} min left</span>
              </span>
              <time className={`tag ${deadline === "Overdue" ? "tag-danger" : "tag-warning"}`} dateTime={risk.deadlineAt}>{deadline}</time>
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </li>;
        })}
      </ul>}
      {unavailable.length > 0 && <p className="dependency-note">{unavailable.length} {unavailable.length === 1 ? "task is" : "tasks are"} waiting on dependencies.</p>}
    </section>}

    <section className="recommendation surface" aria-labelledby="next-action-title">
      {task && recommendation ? <>
        <div className="recommendation-content">
          <div className="recommendation-meta">
            <span>Suggested task</span>
            {suggestedDeadline && <time className={`tag ${suggestedDeadline === "Overdue" ? "tag-danger" : "tag-warning"}`} dateTime={task.deadlineAt}>{suggestedDeadline}</time>}
          </div>
          <h2 id="next-action-title" ref={taskHeading} tabIndex={-1}>{task.title}</h2>
          {task.microStep && <div className="recommendation-step">
            <span>First step</span>
            <p>{task.microStep}</p>
          </div>}
        </div>
        <div className="action-row">
          <button className="button today-start" onClick={() => { startFocus(task.id, recommendation.durationMinutes); router.push("/focus"); }}>
            <Play size={15} fill="currentColor" aria-hidden="true" /> Start focus <span>{recommendation.durationMinutes} min</span>
          </button>
          <details className="task-actions" key={task.id} onKeyDown={closeOnEscape}>
            <summary aria-label="Task options"><Ellipsis size={20} aria-hidden="true" /></summary>
            <div className="task-action-list surface">
              <button type="button" onClick={() => completeTask(task.id)}><Check size={16} aria-hidden="true" /> Mark complete</button>
              <button type="button" onClick={() => snoozeTask(task.id)}>Snooze for 1 hour</button>
              <button type="button" onClick={() => blockTask(task.id)}>Mark as blocked</button>
              <details className="recommendation-reasons">
                <summary>Why this task? <ChevronDown size={14} aria-hidden="true" /></summary>
                <ul className="factor-list">
                  {recommendation.factors.filter((factor) => factor.key !== "penalty" || factor.points < 0).map((factor) => (
                    <li key={factor.key}><b>{factor.label}</b><span>{factor.reason}</span></li>
                  ))}
                </ul>
              </details>
            </div>
          </details>
        </div>
      </> : <>
        <div className="recommendation-content">
          <h2 id="next-action-title">No tasks ready</h2>
          <p>{unavailable.length ? "Some tasks are waiting on dependencies. Check your inbox for what’s blocking them." : "Open your inbox to review tasks or add something new."}</p>
        </div>
        <Link href="/inbox" className="button today-start">Open inbox <ArrowRight size={16} aria-hidden="true" /></Link>
      </>}
    </section>

    <section className="today-summary" aria-label="Workspace progress">
      <div><span className="completion-track" aria-hidden="true"><i style={{ transform: `scaleX(${completed / (state.tasks.length || 1)})` }} /></span><span><b>{completed} of {state.tasks.length}</b> tasks complete</span></div>
      <Link href="/insights">View insights <ArrowRight size={15} aria-hidden="true" /></Link>
    </section>

    {(alternatives.length > 0 || state.preferences.contextPanelOpen) && <div className={`today-grid${state.preferences.contextPanelOpen && alternatives.length > 0 ? "" : " context-closed"}`}>
      {alternatives.length > 0 && <section className="today-alternatives" aria-labelledby="alternative-tasks-title">
        <div className="today-section-head">
          <h2 id="alternative-tasks-title">Other tasks</h2>
          <Link href="/inbox">All tasks <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <ul className="alternative-list">
          {alternatives.map((item) => {
            const alternative = state.tasks.find((candidate) => candidate.id === item.taskId)!;
            return <li key={item.taskId}>
              <button type="button" aria-label={`Suggest ${alternative.title}, ${item.durationMinutes} minutes`} onClick={() => {
                focusSuggestedTask.current = true;
                setRecommendationOverride(item.taskId);
              }}>
                <span className="task-color" data-level={alternative.reasoningLevel} aria-hidden="true" />
                <span className="alternative-name">{alternative.title}</span>
                <span className="duration">{item.durationMinutes} min</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>;
          })}
        </ul>
      </section>}

      {state.preferences.contextPanelOpen && <aside className="today-context" aria-label="Today’s context">
        <section className="context-section" aria-labelledby="today-schedule-title">
          <div className="today-section-head">
            <h2 id="today-schedule-title" ref={scheduleHeading} tabIndex={-1}>Today’s schedule</h2>
            <Link href="/timeline">View timeline <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {schedule.length ? <ul className="day-schedule">
            {schedule.map((block) => {
              const kind = block.kind === "break" ? "break" : block.locked ? "fixed" : block.kind;
              return <li key={block.id} data-kind={kind}>
                <div className="schedule-times">
                  <time dateTime={block.startAt}>{shortTime(block.startAt, timeZone)}</time>
                  <span>to <time dateTime={block.endAt}>{shortTime(block.endAt, timeZone)}</time></span>
                </div>
                <div className="today-row-detail">
                  <b>{block.title}</b>
                  <span className="schedule-kind"><i aria-hidden="true" />{kind}</span>
                </div>
              </li>;
            })}
          </ul> : <p className="schedule-empty">No blocks scheduled today.</p>}

          {revision && scheduleUpdate && <div className="schedule-update">
            <div role="status">
              <h3>Schedule updated</h3>
              <p>{scheduleUpdate}</p>
            </div>
            <div className="schedule-update-actions">
              <button type="button" className="schedule-undo" aria-label="Undo schedule update" onClick={() => {
                undoLatestRevision();
                scheduleHeading.current?.focus();
              }}><Undo2 size={15} aria-hidden="true" /> Undo</button>
              <button type="button" className="icon-button" aria-label="Dismiss schedule update" onClick={() => {
                acceptRevision(revision.id);
                scheduleHeading.current?.focus();
              }}><X size={16} aria-hidden="true" /></button>
            </div>
          </div>}
        </section>
      </aside>}
    </div>}
  </div>;
}
