"use client";

import Link from "next/link";
import { Dialog } from "@/components/dialog";
import { BrandSymbol } from "@/components/brand-symbol";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Clock3, LockKeyhole, Pause, Play, SkipForward, X } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { LevelTag } from "@/components/level-tag";
import { focusWaves } from "@/lib/focus-art";
import { focusSecondsLeft } from "@/lib/focus-timer";
import { recommendNext } from "@/lib/scheduler";
import type { FocusOutcome, Task } from "@/types/nextwise";

function clock(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${`${Math.floor(safe / 60)}`.padStart(2, "0")}:${`${safe % 60}`.padStart(2, "0")}`;
}

function FocusStage({ children }: { children: ReactNode }) {
  return <main className="focus-screen" onPointerMove={(event) => {
    if (event.pointerType !== "mouse") return;
    const stage = event.currentTarget;
    const bounds = stage.getBoundingClientRect();
    stage.style.setProperty("--focus-art-x", `${((event.clientX - bounds.left) / bounds.width) * 100}%`);
    stage.style.setProperty("--focus-art-y", `${((event.clientY - bounds.top) / bounds.height) * 100}%`);
  }}>
    <div className="focus-backdrop-art" aria-hidden="true"><pre>{focusWaves}</pre></div>
    {children}
  </main>;
}

export function FocusScreen() {
  const router = useRouter();
  const { state, hydrated, startFocus, adjustFocus, toggleFocusPause, finishFocus, setSelectedTask } = useNextwise();
  const activeSession = state.sessions.find((session) => session.id === state.activeSessionId);
  const activeTask = state.tasks.find((task) => task.id === (activeSession?.taskId ?? state.selectedTaskId));
  const recs = useMemo(() => recommendNext(state).ranked, [state]);
  const suggested = state.tasks.find((task) => task.id === recs.find((item) => item.taskId !== activeTask?.id)?.taskId);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [outcomeSecondsLeft, setOutcomeSecondsLeft] = useState<number | null>(null);
  const [customMinutes, setCustomMinutes] = useState(25);
  function closePicker() {
    document.getElementById("focus-adjust")?.hidePopover();
    document.getElementById("adjust-trigger")?.focus();
  }

  useEffect(() => {
    if (!activeSession) return;
    let expired = false;
    const tick = () => {
      if (expired) return;
      const remainingSeconds = focusSecondsLeft(activeSession);
      setSecondsLeft(remainingSeconds);
      if (remainingSeconds === 0 && !activeSession.pausedAt) {
        expired = true;
        window.clearInterval(interval);
        setOutcomeSecondsLeft((current) => current ?? 0);
      }
    };
    const interval = activeSession.pausedAt ? undefined : window.setInterval(tick, 1000);
    const initialTick = window.setTimeout(tick, 0);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [activeSession]);

  function begin(task: Task, minutes: number) {
    setSelectedTask(task.id);
    setCustomMinutes(minutes);
    startFocus(task.id, minutes);
    setOutcomeSecondsLeft(null);
  }

  function finish(outcome: FocusOutcome) {
    if (!activeSession || outcomeSecondsLeft === null) return;
    const elapsedMinutes = Math.floor((activeSession.plannedMinutes * 60 - outcomeSecondsLeft) / 60);
    const actualMinutes = outcome === "skipped" ? 0 : Math.max(0, elapsedMinutes);
    finishFocus(outcome, actualMinutes);
    setOutcomeSecondsLeft(null);
    router.push(outcome === "completed" ? "/today" : "/timeline");
  }

  if (!hydrated) return <FocusStage><p className="focus-loading" role="status">Preparing focus…</p></FocusStage>;

  if (!activeTask || !activeSession) return <FocusStage><section className="focus-setup">
    <div className="focus-setup-top"><Link href="/today"><ArrowLeft size={15} /> Back to today</Link><span><LockKeyhole size={13} /> Your work stays on this device</span></div>
    <div className="focus-setup-content"><span className="eyebrow">Focus mode</span><h1>Make a little room for one thing.</h1><p>Choose a task and a time window. You can pause or change course whenever you need.</p>
      {recs.length ? <><div className="focus-choice-list">{recs.slice(0, 3).map((item) => { const task = state.tasks.find((candidate) => candidate.id === item.taskId)!; return <button className="focus-choice surface" key={task.id} onClick={() => begin(task, item.durationMinutes)}><span className="focus-choice-icon"><Play size={14} /></span><span className="focus-choice-main"><b>{task.title}</b><span><LevelTag level={task.reasoningLevel} /> <small>Recommended · {item.durationMinutes} min</small></span></span></button>; })}</div><div className="focus-setup-actions"><button className="button" onClick={() => { const first = state.tasks.find((task) => task.id === recs[0].taskId); if (first) begin(first, 5); }}><Play size={13} /> Try a 5-minute starter</button><label>Custom duration<input type="number" min="1" max="180" value={customMinutes} onChange={(event) => setCustomMinutes(Number(event.target.value))} /><button className="button" disabled={!Number.isInteger(customMinutes) || customMinutes < 1 || customMinutes > 180} onClick={() => { const first = state.tasks.find((task) => task.id === recs[0].taskId); if (first) begin(first, customMinutes); }}>Start</button></label></div></> : <div className="focus-empty"><p>No tasks are ready to focus on right now.</p><Link className="button" href="/inbox">Add or unblock a task</Link></div>}
      <Link className="focus-other-link" href="/inbox">Choose another task from your inbox <ArrowLeft size={13} /></Link>
    </div>
  </section></FocusStage>;

  const elapsedPercent = Math.min(100, Math.max(0, ((activeSession.plannedMinutes * 60 - secondsLeft) / (activeSession.plannedMinutes * 60)) * 100));
  return <FocusStage>
    <div className="focus-toolbar"><button className="focus-exit" onClick={() => router.push("/today")}><X size={17} /> Exit focus</button><span className="focus-wordmark"><BrandSymbol />nextwise</span><button className="focus-toolbar-action" id="adjust-trigger" popoverTarget="focus-adjust"><Clock3 size={14} /> Adjust</button></div>
    <div id="focus-adjust" className="focus-adjust" popover="auto"><span>Set session length</span><div>{[5, 15, 25, 50].map((minutes) => <button key={minutes} onClick={() => { adjustFocus(minutes); closePicker(); }}>{minutes} min</button>)}<label><input aria-label="Custom focus minutes" type="number" min="1" max="180" value={customMinutes} onChange={(event) => setCustomMinutes(Number(event.target.value))} /><button disabled={!Number.isInteger(customMinutes) || customMinutes < 1 || customMinutes > 180} onClick={() => { adjustFocus(customMinutes); closePicker(); }}>Set</button></label></div></div>
    <div className="focus-body">
      <div className="focus-task-area"><span className="focus-level"><LevelTag level={activeTask.reasoningLevel} /></span><h1>{activeTask.title}</h1><p>{activeTask.microStep}</p>
        <div className="focus-clock-wrap"><div className="focus-clock mono" aria-live="off">{clock(secondsLeft)}</div><span className="focus-clock-label">remaining</span><div className="focus-progress"><i style={{ width: `${elapsedPercent}%` }} /></div></div>
        <div className="focus-controls"><button className="pause-control" onClick={toggleFocusPause} aria-label={activeSession.pausedAt ? "Resume timer" : "Pause timer"}>{activeSession.pausedAt ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}</button><button className="focus-done" onClick={() => setOutcomeSecondsLeft(focusSecondsLeft(activeSession))}><Check size={16} /> Finish session</button></div>
      </div>
      <aside className="focus-next"><span className="eyebrow">Next up</span>{suggested ? <div className="focus-next-item"><span className="next-radio" /><span><b>{suggested.title}</b><small>{recs.find((item) => item.taskId === suggested.id)?.durationMinutes ?? 25} min · L{suggested.reasoningLevel}</small></span></div> : <p>There’s no other ready task after this one.</p>}</aside>
    </div>
    {outcomeSecondsLeft !== null && <Dialog className="outcome-modal" labelledBy="outcome-title" onDismiss={() => setOutcomeSecondsLeft(null)}><div className="modal-head"><div><span className="eyebrow">Session update</span><h2 id="outcome-title">How did it go?</h2></div><button className="icon-button" onClick={() => setOutcomeSecondsLeft(null)} aria-label="Close outcome"><X size={17} /></button></div><p className="outcome-task-name">{activeTask.title}</p><div className="outcome-options"><button onClick={() => finish("completed")}><Check size={16} /><b>Completed</b><small>That task is done</small></button><button onClick={() => finish("partial")}><Clock3 size={16} /><b>Partially done</b><small>Keep the remaining work</small></button><button onClick={() => finish("blocked")}><TriangleAlertIcon /><b>Blocked</b><small>Something is in the way</small></button><button onClick={() => finish("skipped")}><SkipForward size={16} /><b>Did not start</b><small>Replan around it</small></button></div></Dialog>}
  </FocusStage>;
}

function TriangleAlertIcon() { return <span className="warning-glyph" aria-hidden="true">!</span>; }
