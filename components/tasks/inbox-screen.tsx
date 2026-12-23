"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, Circle, Clock3, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { LevelTag } from "@/components/level-tag";
import { dayKeyInTimeZone } from "@/lib/date-time";
import { TaskEditor } from "@/components/tasks/task-editor";
import { formatRelative } from "@/lib/scheduler";
import type { Task } from "@/types/nextwise";

type Filter = "all" | "today" | "upcoming" | "completed" | "overdue" | "blocked";
const filters: { key: Filter; label: string }[] = [{ key: "all", label: "All tasks" }, { key: "today", label: "Today" }, { key: "upcoming", label: "Upcoming" }, { key: "completed", label: "Completed" }, { key: "overdue", label: "Overdue" }, { key: "blocked", label: "Blocked" }];

function matchesFilter(task: Task, filter: Filter, timeZone: string): boolean {
  const deadline = task.deadlineAt ? new Date(task.deadlineAt) : undefined;
  const now = new Date();
  if (filter === "all") return task.status !== "completed";
  if (filter === "completed") return task.status === "completed";
  if (filter === "blocked") return task.status === "blocked";
  if (filter === "overdue") return task.status !== "completed" && Boolean(deadline && deadline < now);
  if (filter === "today") return task.status !== "completed" && Boolean(deadline && dayKeyInTimeZone(deadline, timeZone) === dayKeyInTimeZone(now, timeZone));
  return task.status !== "completed" && Boolean(deadline && deadline > now && dayKeyInTimeZone(deadline, timeZone) !== dayKeyInTimeZone(now, timeZone));
}

function TaskRow({ task, onEdit, onComplete, onDelete }: { task: Task; onEdit: () => void; onComplete: () => void; onDelete: () => void }) {
  const { state } = useNextwise();
  const timeZone = state.preferences.timezone;
  const [expanded, setExpanded] = useState(false);
  const blockedBy = task.dependencies.map((id) => state.tasks.find((item) => item.id === id)).filter((item) => item && item.status !== "completed");
  const relative = task.deadlineAt ? formatRelative(task.deadlineAt, new Date(), timeZone) : undefined;
  const overdue = relative === "overdue" && task.status !== "completed";
  return <article data-task={task.id} className={`inbox-row ${task.status === "completed" ? "is-complete" : ""}`}>
    <button type="button" className="task-check" onClick={onComplete} aria-label={task.status === "completed" ? `Reopen ${task.title}` : `Complete ${task.title}`}>
      {task.status === "completed" ? <Check size={17} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
    </button>
    <div className="inbox-task-main">
      <button type="button" className="inbox-task-title" onClick={onEdit}>{task.title}</button>
      <div className="inbox-meta">
        {relative && <time dateTime={task.deadlineAt} className={`tag ${overdue ? "tag-danger" : relative === "today" && task.status !== "completed" ? "tag-warning" : ""}`}><Clock3 size={12} aria-hidden="true" />{relative === "overdue" ? overdue ? "Overdue" : "Past deadline" : `Due ${relative}`}</time>}
        {(task.status === "blocked" || blockedBy.length > 0) && <span className="dependency-chip">{blockedBy.length ? `Waiting on ${blockedBy[0]?.title}` : "Blocked"}</span>}
        {task.importance >= .85 && <span className="task-priority">{task.importance >= 1 ? "Critical" : "High priority"}</span>}
        <LevelTag level={task.reasoningLevel} />
        {task.project && <span className="project-label">{task.project}</span>}
      </div>
      <button className="task-disclosure" aria-expanded={expanded} type="button" onClick={() => setExpanded(!expanded)}>
        {expanded ? "Hide details" : "Details"}<ChevronDown size={13} aria-hidden="true" />
      </button>
      <div className="task-fields" inert={!expanded}>
        <div className="task-notes">
          <p>{task.estimatedMinutes} min estimated · {task.splittable ? "Can split" : "Single block"}</p>
          {task.microStep && <p>First step · {task.microStep}</p>}
          {task.description && <p>{task.description}</p>}
        </div>
      </div>
    </div>
    <div className="task-effort"><b>{task.remainingMinutes}</b><span>min left</span></div>
    <div className="task-row-actions">
      <button type="button" className="icon-button" onClick={onEdit} aria-label={`Edit ${task.title}`} title="Edit task"><Pencil size={16} aria-hidden="true" /></button>
      <button type="button" className="icon-button delete-task" onClick={onDelete} aria-label={`Delete ${task.title}`} title="Delete task"><Trash2 size={16} aria-hidden="true" /></button>
    </div>
  </article>;
}

export function InboxScreen() {
  const searchParams = useSearchParams();
  const { state, hydrated, updateTask, completeTask, deleteTask } = useNextwise();
  const timeZone = state.preferences.timezone;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("deadline");
  const [reasoning, setReasoning] = useState("any");
  const [effort, setEffort] = useState("any");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Task | undefined>();
  const [captureText, setCaptureText] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q") ?? "";
    const id = window.setTimeout(() => setQuery(q), 0);
    return () => window.clearTimeout(id);
  }, [searchParams]);

  const searchTerm = query.trim().toLowerCase();
  const visible = useMemo(() => state.tasks.filter((task) => {
    if (!matchesFilter(task, filter, timeZone)) return false;
    if (searchTerm && !`${task.title} ${task.description ?? ""} ${task.project ?? ""}`.toLowerCase().includes(searchTerm)) return false;
    if (reasoning !== "any" && task.reasoningLevel !== Number(reasoning)) return false;
    if (effort === "short" && task.remainingMinutes > 25 || effort === "medium" && (task.remainingMinutes <= 25 || task.remainingMinutes > 60) || effort === "long" && task.remainingMinutes <= 60) return false;
    return true;
  }).sort((a, b) => {
    if (sort === "importance") return b.importance - a.importance;
    if (sort === "effort") return a.remainingMinutes - b.remainingMinutes;
    if (sort === "reasoning") return a.reasoningLevel - b.reasoningLevel;
    if (!a.deadlineAt) return b.deadlineAt ? 1 : 0;
    if (!b.deadlineAt) return -1;
    return new Date(a.deadlineAt).getTime() - new Date(b.deadlineAt).getTime();
  }), [state.tasks, filter, searchTerm, reasoning, effort, sort, timeZone]);

  const list = useRef<HTMLElement>(null);
  const positions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const rows = list.current?.querySelectorAll<HTMLElement>("[data-task]");
    if (!rows || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = new Map<string, number>();
    for (const row of rows) next.set(row.dataset.task!, row.offsetTop);
    for (const row of rows) {
      const id = row.dataset.task!;
      const previous = positions.current.get(id);
      const top = next.get(id)!;
      if (previous !== undefined && previous !== top) {
        row.animate([{ transform: `translateY(${previous - top}px)` }, { transform: "none" }], {
          duration: 220, easing: "cubic-bezier(.2,.75,.2,1)",
        });
      }
    }
    positions.current = next;
  }, [visible, hydrated]);

  function edit(task?: Task, initialText = "") { setEditing(task); setCaptureText(initialText); setEditorOpen(true); }

  if (!hydrated) return <div className="loading-line" role="status">Loading your tasks…</div>;

  return <div className="inbox-screen">
    <div className="page-heading"><div><h1>Inbox</h1></div><button className="button button-primary" onClick={() => edit()}><Plus size={16} /> Add task</button></div>
    <form className="quick-capture surface" onSubmit={(event) => { event.preventDefault(); const value = (event.currentTarget.elements.namedItem("quick-task") as HTMLInputElement).value.trim(); if (value) edit(undefined, value); }}><div className="quick-capture-icon"><Plus size={16} /></div><input name="quick-task" aria-label="Quick add a task" placeholder="Quick add a task…" /><button type="submit" className="capture-submit" aria-label="Open task editor"><Plus size={17} /></button></form>
    <div className="inbox-toolbar">
      <div className="inbox-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search Inbox tasks" placeholder="Search tasks…" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => setQuery("")}><X size={15} aria-hidden="true" /></button>}
      </div>
      <button type="button" className={`button filter-toggle ${filtersOpen ? "is-active" : ""}`} aria-expanded={filtersOpen} aria-controls="inbox-filters" onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={14} aria-hidden="true" /> Filters <ChevronDown size={13} aria-hidden="true" /></button>
      <div className="filter-tabs" role="group" aria-label="Filter tasks">
        {filters.map(item => <button type="button" aria-pressed={filter === item.key} className={filter === item.key ? "active" : ""} key={item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}
      </div>
    </div>
    {filtersOpen && <div className="filter-panel surface" id="inbox-filters"><label>Reasoning<select className="field" value={reasoning} onChange={(event) => setReasoning(event.target.value)}><option value="any">Any level</option><option value="1">L1 · Light</option><option value="2">L2 · Moderate</option><option value="3">L3 · Deep</option><option value="4">L4 · Intensive</option></select></label><label>Effort<select className="field" value={effort} onChange={(event) => setEffort(event.target.value)}><option value="any">Any duration</option><option value="short">25 min or less</option><option value="medium">26–60 min</option><option value="long">Over 60 min</option></select></label><label>Sort by<select className="field" value={sort} onChange={(event) => setSort(event.target.value)}><option value="deadline">Deadline</option><option value="importance">Importance</option><option value="effort">Effort</option><option value="reasoning">Reasoning level</option></select></label><button className="button" onClick={() => { setReasoning("any"); setEffort("any"); setSort("deadline"); }}>Clear filters</button></div>}
    <div className="inbox-list-head"><span>{filter === "all" ? "Tasks" : filters.find((item) => item.key === filter)?.label}</span><span role="status">{visible.length} {visible.length === 1 ? "task" : "tasks"}</span></div>
    <section ref={list} className="inbox-list surface" aria-label="Task list">{visible.length ? visible.map((task) => <TaskRow key={task.id} task={task} onEdit={() => edit(task)} onComplete={() => task.status === "completed" ? updateTask(task.id, { status: "todo", remainingMinutes: task.estimatedMinutes }) : completeTask(task.id)} onDelete={() => { if (window.confirm(`Delete “${task.title}”?`)) deleteTask(task.id); }} />) : <div className="empty-inbox"><div className="empty-mark"><Check size={19} /></div><h2>{searchTerm ? "No matching tasks" : "Nothing in this view"}</h2><p>{searchTerm ? "Try a different task name or project." : "Tasks that match this view will appear here."}</p>{searchTerm ? <button type="button" className="button" onClick={() => setQuery("")}>Clear search</button> : filter === "all" && <button type="button" className="button button-primary" onClick={() => edit()}><Plus size={15} /> Add a task</button>}</div>}</section>
    {editorOpen && <TaskEditor key={editing?.id ?? `new-${captureText}`} task={editing} initialText={captureText} onClose={() => { setEditorOpen(false); setEditing(undefined); setCaptureText(""); }} />}
  </div>;
}
