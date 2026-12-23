"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Quote } from "lucide-react";
import { useNextwise } from "@/components/app-provider";
import { FocusCalendar } from "@/components/insights/focus-calendar";
import { addDaysToDayKey, dayKeyInTimeZone, localDateTimeToInstant } from "@/lib/date-time";
import { deriveFocusCalendar, deriveInsightReport, getDailyReflection, type InsightDay, type InsightReport } from "@/lib/insights";

const OUTCOME_LABELS = ["completed", "partial", "blocked", "skipped"] as const;
const OUTCOME_COLORS: Record<(typeof OUTCOME_LABELS)[number], string> = { completed: "var(--chart-completed)", partial: "var(--chart-partial)", blocked: "var(--chart-blocked)", skipped: "var(--chart-skipped)" };
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

function reportDate(dateKey: string) {
  return new Date(`${dateKey}T12:00:00Z`);
}

function durationLabel(minutes?: number) {
  if (minutes === undefined || !minutes) return "0 min";
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} hr${remainder ? ` ${remainder} min` : ""}` : `${minutes} min`;
}

function FocusChart({ days, rangeDays, totalMinutes }: { days: InsightDay[]; rangeDays: 7 | 30; totalMinutes: number }) {
  const max = Math.max(30, Math.ceil(Math.max(...days.map((day) => day.minutes)) / 30) * 30);
  return <section className="insights-chart surface" aria-labelledby="focus-chart-title">
    <h3 id="focus-chart-title">Focus time by day</h3>
    {totalMinutes === 0 ? <div className="insights-chart-empty">
      <p>No focus minutes recorded in this range.</p>
      <Link href="/focus">Start a focus session <ArrowRight size={14} aria-hidden="true" /></Link>
    </div> : <>
      <div className="focus-chart-plot" aria-hidden="true">
        <div className="focus-chart-axis"><span>{max} min</span><span>{max / 2}</span><span>0</span></div>
        <div className="focus-chart-bars" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day, index) => {
            const showTick = rangeDays === 7 || (index % 7 === 0 && index < days.length - 4) || index === days.length - 1;
            const tick = rangeDays === 7 ? day.label.slice(0, 3) : `${Number(day.dateKey.slice(5, 7))}/${Number(day.dateKey.slice(8))}`;
            return <div className="focus-chart-day" key={day.dateKey} title={`${day.dateKey}: ${day.minutes} min · ${day.sessionCount} ${day.sessionCount === 1 ? "session" : "sessions"}`}>
              <div className="focus-chart-track">{day.minutes > 0 && <i className="focus-chart-bar" style={{ height: `${day.minutes / max * 100}%` }} />}</div>
              <span className="focus-chart-tick">{showTick ? tick : ""}</span>
            </div>;
          })}
        </div>
      </div>
      <ul className="sr-only">{days.map((day) => <li key={day.dateKey}>{day.dateKey}: {day.minutes} focus minutes from {day.sessionCount} sessions</li>)}</ul>
    </>}
  </section>;
}

function OutcomeChart({ report }: { report: InsightReport }) {
  const total = report.metrics.endedSessions;
  return <section className="insights-chart surface" aria-labelledby="outcome-chart-title">
    <h3 id="outcome-chart-title">Session outcomes</h3>
    {total ? <ul className="outcome-chart-list">
      {OUTCOME_LABELS.map((key) => <li className="outcome-chart-row" key={key}>
        <span className="outcome-chart-name">{key}</span>
        <div className="outcome-track" aria-hidden="true"><i style={{ width: `${(report.outcomes[key] / total) * 100}%`, background: OUTCOME_COLORS[key] }} /></div>
        <b>{report.outcomes[key]}</b>
      </li>)}
    </ul> : <div className="insights-chart-empty"><p>No sessions ended in this range.</p></div>}
  </section>;
}

export default function InsightsPage() {
  const { state, hydrated } = useNextwise();
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [now, setNow] = useState(() => new Date());
  const timeZone = state.preferences.timezone;
  useEffect(() => {
    const currentDay = dayKeyInTimeZone(new Date(), timeZone);
    const nextDay = addDaysToDayKey(currentDay, 1);
    const nextMidnight = localDateTimeToInstant(nextDay, "00:00", timeZone);
    const timer = window.setTimeout(() => setNow(new Date()), Math.max(1000, nextMidnight.getTime() - Date.now() + 1000));
    return () => window.clearTimeout(timer);
  }, [timeZone, now]);
  if (!hydrated) return <div className="loading-line">Loading your insights…</div>;
  const report = deriveInsightReport(state, rangeDays, now);
  const reportPeriod = shortDate.formatRange(reportDate(report.focusByDay[0].dateKey), reportDate(report.focusByDay[rangeDays - 1].dateKey));
  const calendar = deriveFocusCalendar(state, now);
  const reflection = getDailyReflection(now, timeZone);
  const openTaskCount = state.tasks.filter((task) => task.status !== "completed").length;
  return <div className="insights-screen">
    <div className="page-heading insights-heading"><h1>Insights</h1></div>
    <FocusCalendar days={calendar} />
    <section className="insights-stats" aria-labelledby="insights-stats-title">
      <div className="insights-stats-head">
        <div><h2 id="insights-stats-title">Focus stats</h2><p className="insights-period">{reportPeriod}</p></div>
        <div className="insights-range" role="group" aria-label="Focus stats date range">
          <button type="button" aria-pressed={rangeDays === 7} onClick={() => setRangeDays(7)}>7 days</button>
          <button type="button" aria-pressed={rangeDays === 30} onClick={() => setRangeDays(30)}>30 days</button>
        </div>
      </div>
      <dl key={rangeDays} className="insights-metrics surface">
        <div className="insights-metric"><dt>Focus time</dt><dd>{durationLabel(report.metrics.focusMinutes)}</dd></div>
        <div className="insights-metric"><dt>Ended sessions</dt><dd>{report.metrics.endedSessions}</dd></div>
        <div className="insights-metric"><dt>Completed sessions</dt><dd>{report.metrics.completedSessions}</dd></div>
        <div className="insights-metric"><dt>Average session</dt><dd>{report.metrics.averageActualMinutes === undefined ? "—" : durationLabel(report.metrics.averageActualMinutes)}</dd></div>
      </dl>
      <div className="insights-charts"><FocusChart days={report.focusByDay} rangeDays={rangeDays} totalMinutes={report.metrics.focusMinutes} /><OutcomeChart report={report} /></div>
    </section>
    <section className="insights-reflection surface"><span className="reflection-icon"><Quote size={18} /></span><div><span className="eyebrow">A thought for today</span><blockquote>{reflection.text}</blockquote><small>{reflection.dayKey}</small></div></section>
    <section className="insights-suggestions-section">
      <div className="insights-section-head"><div><h2>Suggestions</h2><p>Small actions grounded in this date range.</p></div><span>{report.suggestions.length} actions</span></div>
      {report.suggestions.length ? <div className="insights-suggestions">{report.suggestions.map((suggestion) => <article className="insights-suggestion surface" key={suggestion.id}><span className="suggestion-mark"><ArrowRight size={16} /></span><div><h3>{suggestion.title}</h3><p>{suggestion.evidence}</p></div><Link href={suggestion.href} className="button">{suggestion.actionLabel}<ArrowRight size={14} /></Link></article>)}</div> : <article className="insights-no-suggestions surface"><h3>{openTaskCount ? "Keep building a useful sample" : "Your workspace is clear"}</h3><p>{openTaskCount ? `${report.eligibleSampleCount} eligible sessions are recorded. Comparative suggestions appear after five.` : "There are no open tasks to act on right now. Add your next task whenever you are ready."}</p><Link href={openTaskCount ? "/focus" : "/inbox"} className="button">{openTaskCount ? "Start a focus session" : "Open Inbox"}<ArrowRight size={14} /></Link></article>}
      {!openTaskCount && <article className="insights-no-tasks surface"><h3>No open tasks</h3><p>Your current tasks are complete. Add another task when you are ready.</p><Link href="/inbox" className="button">Add a task <ArrowRight size={14} /></Link></article>}
    </section>
    <p className="insights-method">Insights use completed session records and task details stored in this browser. No activity is generated or sent elsewhere.</p>
  </div>;
}
