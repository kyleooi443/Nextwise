"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { workspaceStorageKey } from "@/lib/auth/workspace";
import { createSeedState, newId } from "@/data/seed";
import { rebuildPlan, undoRevision } from "@/lib/reschedule";
import { loadWorkspace, saveWorkspace } from "@/lib/workspace-storage";
import type { AppState, FocusOutcome, Task, TaskDraft, UserPreferences } from "@/types/nextwise";

function emptyWorkspace(name = "My workspace"): AppState {
  const seed = createSeedState();
  return { ...seed, tasks: [], blocks: [], sessions: [], revisions: [], preferences: { ...seed.preferences, name } };
}

type AppContextValue = {
  state: AppState;
  hydrated: boolean;
  isGuest: boolean;
  canSignIn: boolean;
  storageWarning: boolean;
  updateTask: (id: string, updates: Partial<Task>) => void;
  addTask: (draft: TaskDraft) => void;
  deleteTask: (id: string) => void;
  setPreferences: (updates: Partial<UserPreferences>) => void;
  setSelectedTask: (id: string) => void;
  setRecommendationOverride: (id: string | undefined) => void;
  startFocus: (taskId: string, minutes: number) => void;
  adjustFocus: (minutes: number) => void;
  toggleFocusPause: () => void;
  finishFocus: (outcome: FocusOutcome, actualMinutes?: number, remainingMinutes?: number) => void;
  snoozeTask: (id: string) => void;
  blockTask: (id: string) => void;
  completeTask: (id: string) => void;
  acceptRevision: (id: string) => void;
  toggleBlockLock: (id: string) => void;
  undoLatestRevision: () => void;
  resetDemo: () => boolean;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children, userId, canSignIn, displayName }: { children: React.ReactNode; userId?: string; canSignIn: boolean; displayName: string }) {
  const isGuest = !userId;
  const storageKey = userId ? workspaceStorageKey(userId) : "nextwise-guest-v1";
  // Keep a single in-memory undo point. Any subsequent workspace write expires it.
  const [workspace, setWorkspace] = useState<{
    state: AppState;
    undo?: { previous: AppState; message: string };
  }>(() => ({ state: emptyWorkspace(displayName) }));
  const { state, undo } = workspace;
  const setState = useCallback((update: React.SetStateAction<AppState>, message?: string) => {
    setWorkspace((current) => {
      const next = typeof update === "function" ? update(current.state) : update;
      if (current.state === next) return current;
      return { state: next, undo: message ? { previous: current.state, message } : undefined };
    });
  }, []);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => {
      if (document.querySelector(".task-toast:is(:focus-within, :hover)")) return;
      setWorkspace(current => current.undo === undo ? { state: current.state } : current);
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const [loaded, setLoaded] = useState<{ key: string; canSave: boolean } | null>(null);
  const hydrated = loaded?.key === storageKey;
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const stored = loadWorkspace(window, storageKey, emptyWorkspace(displayName));
      setState(stored.state);
      setStorageWarning(!stored.canSave);
      setLoaded({ key: storageKey, canSave: stored.canSave });
    }, 0);
    return () => window.clearTimeout(id);
  }, [storageKey, displayName, setState]);

  useEffect(() => {
    if (loaded?.key !== storageKey) return;
    const saved = saveWorkspace(window, storageKey, state, loaded.canSave);
    const id = window.setTimeout(() => setStorageWarning(!saved), 0);
    return () => window.clearTimeout(id);
  }, [state, loaded, storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.dataset.accent = state.preferences.accent ?? "blue";
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      document.documentElement.dataset.theme = state.preferences.theme === "system"
        ? (media.matches ? "dark" : "light")
        : state.preferences.theme;
    };
    applyTheme();
    if (state.preferences.theme !== "system") return;
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [hydrated, state.preferences.theme, state.preferences.accent]);

  const reviseTask = useCallback((id: string, updates: Partial<Task>, trigger: string, feedback?: string) => {
    setState((current) => {
      const base = { ...current, tasks: current.tasks.map((task) => task.id === id ? { ...task, ...updates } : task) };
      const revision = rebuildPlan(base, trigger);
      return { ...base, blocks: revision.updatedPlan, revisions: [revision, ...base.revisions] };
    }, feedback);
  }, [setState]);
  const updateTask = useCallback((id: string, updates: Partial<Task>) => reviseTask(id, updates, "task details changed"), [reviseTask]);
  const addTask = useCallback((draft: TaskDraft) => {
    const task: Task = { ...draft, id: newId("task"), createdAt: new Date().toISOString(), status: "todo", dependencies: draft.dependencies ?? [], dismissals: 0 };
    setState((current) => ({ ...current, tasks: [task, ...current.tasks], selectedTaskId: task.id }));
  }, [setState]);
  const deleteTask = useCallback((id: string) => setState((current) => {
    const base = { ...current, tasks: current.tasks.filter((task) => task.id !== id).map((task) => ({ ...task, dependencies: task.dependencies.filter((dependency) => dependency !== id) })), blocks: current.blocks.filter((block) => block.taskId !== id) };
    const revision = rebuildPlan(base, "a task was removed");
    return { ...base, blocks: revision.updatedPlan, revisions: [revision, ...base.revisions] };
  }, "Task deleted"), [setState]);
  const setPreferences = useCallback((updates: Partial<UserPreferences>) => setState((current) => {
    const preferences = { ...current.preferences, ...updates };
    const availabilityChanged = preferences.availableMinutes !== current.preferences.availableMinutes
      || preferences.workStart !== current.preferences.workStart
      || preferences.workEnd !== current.preferences.workEnd
      || preferences.timezone !== current.preferences.timezone
      || preferences.energy !== current.preferences.energy;
    const base = { ...current, preferences };
    if (!availabilityChanged) return base;
    const revision = rebuildPlan(base, "schedule preferences changed");
    return { ...base, blocks: revision.updatedPlan, revisions: [revision, ...base.revisions] };
  }), [setState]);
  const setSelectedTask = useCallback((id: string) => setState((current) => ({ ...current, selectedTaskId: id })), [setState]);
  const setRecommendationOverride = useCallback((id: string | undefined) => setState((current) => ({ ...current, recommendationOverrideId: id })), [setState]);
  const startFocus = useCallback((taskId: string, minutes: number) => {
    setState((current) => {
      const session = { id: newId("session"), taskId, startedAt: new Date().toISOString(), plannedMinutes: minutes, pausedSeconds: 0 };
      return { ...current, selectedTaskId: taskId, activeSessionId: session.id, sessions: [session, ...current.sessions], tasks: current.tasks.map((task) => task.id === taskId ? { ...task, status: "in_progress" } : task) };
    });
  }, [setState]);
  const adjustFocus = useCallback((minutes: number) => setState((current) => ({ ...current, sessions: current.sessions.map((session) => session.id === current.activeSessionId ? { ...session, plannedMinutes: Math.max(1, minutes) } : session) })), [setState]);
  const toggleFocusPause = useCallback(() => setState((current) => ({ ...current, sessions: current.sessions.map((session) => {
    if (session.id !== current.activeSessionId) return session;
    if (!session.pausedAt) return { ...session, pausedAt: new Date().toISOString() };
    return { ...session, pausedSeconds: session.pausedSeconds + Math.max(0, (Date.now() - Date.parse(session.pausedAt)) / 1000), pausedAt: undefined };
  }) })), [setState]);
  const finishFocus = useCallback((outcome: FocusOutcome, actualMinutes?: number, remainingMinutes?: number) => {
    setState((current) => {
      const session = current.sessions.find((item) => item.id === current.activeSessionId);
      if (!session) return current;
      const ended = { ...session, endedAt: new Date().toISOString(), actualMinutes: actualMinutes ?? Math.max(0, Math.round((Date.now() - new Date(session.startedAt).getTime()) / 60_000)), outcome };
      const tasks = current.tasks.map((task) => {
        if (task.id !== session.taskId) return task;
        if (outcome === "completed") return { ...task, status: "completed" as const, remainingMinutes: 0 };
        if (outcome === "blocked") return { ...task, status: "blocked" as const };
        return { ...task, status: "todo" as const, remainingMinutes: remainingMinutes ?? Math.max(5, task.remainingMinutes - (outcome === "partial" ? ended.actualMinutes ?? 0 : 0)), dismissals: task.dismissals + (outcome === "skipped" ? 1 : 0) };
      });
      const base = { ...current, tasks, sessions: current.sessions.map((item) => item.id === ended.id ? ended : item), activeSessionId: undefined };
      const trigger = outcome === "completed" ? "a completed focus session" : outcome === "skipped" ? "a missed focus session" : outcome === "partial" ? "a partial focus session" : "a blocked task";
      const revision = rebuildPlan(base, trigger);
      return { ...base, blocks: revision.updatedPlan, revisions: [revision, ...base.revisions] };
    });
  }, [setState]);
  const snoozeTask = useCallback((id: string) => reviseTask(id, { snoozedUntil: new Date(Date.now() + 60 * 60_000).toISOString(), dismissals: (state.tasks.find((task) => task.id === id)?.dismissals ?? 0) + 1 }, "a task snoozed for one hour"), [reviseTask, state.tasks]);
  const blockTask = useCallback((id: string) => reviseTask(id, { status: "blocked" }, "a task marked blocked"), [reviseTask]);
  const completeTask = useCallback((id: string) => reviseTask(id, { status: "completed", remainingMinutes: 0 }, "a task was completed", "Task completed"), [reviseTask]);
  const acceptRevision = useCallback((id: string) => setState((current) => ({ ...current, revisions: current.revisions.map((revision) => revision.id === id ? { ...revision, accepted: true } : revision) })), [setState]);
  const toggleBlockLock = useCallback((id: string) => setState((current) => ({ ...current, blocks: current.blocks.map((block) => block.id === id ? { ...block, locked: !block.locked } : block) })), [setState]);
  const undoLatestRevision = useCallback(() => setState((current) => current.revisions[0] ? undoRevision(current, current.revisions[0].id) : current), [setState]);
  const resetDemo = useCallback(() => {
    if (!hydrated || !window.confirm("Replace your workspace, including tasks, schedule, focus history, and preferences, with demo data?")) {
      return false;
    }
    setState(createSeedState());
    return true;
  }, [hydrated, setState]);

  const value = useMemo(() => ({ state, hydrated, isGuest, canSignIn, storageWarning, updateTask, addTask, deleteTask, setPreferences, setSelectedTask, setRecommendationOverride, startFocus, adjustFocus, toggleFocusPause, finishFocus, snoozeTask, blockTask, completeTask, acceptRevision, toggleBlockLock, undoLatestRevision, resetDemo }), [state, hydrated, isGuest, canSignIn, storageWarning, updateTask, addTask, deleteTask, setPreferences, setSelectedTask, setRecommendationOverride, startFocus, adjustFocus, toggleFocusPause, finishFocus, snoozeTask, blockTask, completeTask, acceptRevision, toggleBlockLock, undoLatestRevision, resetDemo]);
  return <AppContext.Provider value={value}>
    {children}
    {undo && <div className="task-toast" key={state.revisions[0]?.id}>
      <Check size={16} aria-hidden="true" /><span role="status">{undo.message}</span>
      <button type="button" onClick={() => setWorkspace(current => current.undo === undo ? { state: undo.previous } : current)}>Undo</button>
      <button type="button" aria-label="Dismiss task notification" onClick={() => setWorkspace(current => ({ state: current.state }))}><X size={15} aria-hidden="true" /></button>
    </div>}
  </AppContext.Provider>;
}

export function useNextwise(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useNextwise must be used inside AppProvider");
  return context;
}
