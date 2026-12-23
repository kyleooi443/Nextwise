import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { focusWaves } from "@/lib/focus-art";
import type { InsightDay } from "@/lib/insights";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LEGEND = ["0", "<15", "15–29", "30–59", "60+"];
const ARROW_OFFSETS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const fullMonth = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });
const monthAndYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const summaryDate = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function atNoon(dateKey: string) {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

function activityLevel(minutes: number) {
  if (minutes <= 0) return 0;
  if (minutes < 15) return 1;
  if (minutes < 30) return 2;
  if (minutes < 60) return 3;
  return 4;
}

function FocusSummary({ day, isToday, available }: { day: InsightDay; isToday: boolean; available: number }) {
  const progress = available > 0 ? Math.min(day.minutes / available, 1) : 0;
  const remaining = available - day.minutes;
  const date = atNoon(day.dateKey);

  return <div className="daily-focus-summary" aria-live="polite" aria-atomic="true">
    <time dateTime={day.dateKey} title={fullDate.format(date)}>
      <strong>{isToday ? "Today" : weekday.format(date)}</strong>
      {shortDate.format(date)}
    </time>
    <div>
      <div className="daily-focus-minutes"><b>{number.format(day.minutes)}</b> min</div>
      {isToday ? `of ${number.format(available)} min available` : `Today’s availability: ${number.format(available)} min`}
    </div>
    <div>
      <div className="daily-focus-track" aria-hidden="true">
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <strong>{day.sessionCount} {day.sessionCount === 1 ? "session" : "sessions"}</strong>
      {isToday && ` · ${number.format(Math.abs(remaining))} min ${remaining < 0 ? "over" : "left"}`}
    </div>
  </div>;
}

export function FocusCalendar({ days, availableMinutes }: { days: InsightDay[]; availableMinutes?: number }) {
  const yearly = availableMinutes !== undefined;
  const [selectedKey, setSelectedKey] = useState<string>();
  const tooltip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hide = () => tooltip.current?.hidePopover?.();
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; scrollLeft: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const today = days[days.length - 1];
  const selectedIndex = days.findIndex((day) => day.dateKey === selectedKey);
  const currentIndex = selectedIndex < 0 ? days.length - 1 : selectedIndex;
  const selected = days[currentIndex];
  const leadingDays = (atNoon(days[0].dateKey).getUTCDay() + 6) % 7;
  const weekCount = Math.ceil((leadingDays + days.length) / 7);
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const start = index * 7 - leadingDays;
    const week = days.slice(Math.max(0, start), start + 7);
    return {
      start,
      first: week[0],
      month: week.find((day) => day.dateKey.endsWith("-01")) ?? (index === 0 ? week[0] : undefined),
    };
  });
  const activeDays = days.filter((day) => day.minutes > 0).length;

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollLeft = scroll.scrollWidth;
  }, [yearly, today.dateKey]);

  function browseDay(offset: number) {
    const index = currentIndex + offset;
    const day = days[index];
    const scroll = scrollRef.current;
    const cell = scroll?.querySelector<HTMLButtonElement>(`[data-day-index="${index}"]`);
    if (!day || !scroll || !cell) return;

    setSelectedKey(day.dateKey);
    const viewport = scroll.getBoundingClientRect();
    const bounds = cell.getBoundingClientRect();
    const gutter = 32;
    if (bounds.left < viewport.left + gutter) {
      scroll.scrollLeft += bounds.left - viewport.left - gutter;
    } else if (bounds.right > viewport.right - 4) {
      scroll.scrollLeft += bounds.right - viewport.right + 4;
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    tooltip.current?.hidePopover?.();
    skipClick.current = false;
    const scroll = event.currentTarget;
    if (event.pointerType === "touch" || event.button !== 0 || scroll.scrollWidth <= scroll.clientWidth) return;
    drag.current = { pointerId: event.pointerId, x: event.clientX, scrollLeft: scroll.scrollLeft, moved: false };
  }

  function dragTimeline(event: PointerEvent<HTMLDivElement>) {
    const interaction = drag.current;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    const delta = event.clientX - interaction.x;
    if (!interaction.moved && Math.abs(delta) < 5) return;

    const scroll = event.currentTarget;
    if (!interaction.moved) {
      interaction.moved = true;
      skipClick.current = true;
      scroll.setPointerCapture(event.pointerId);
      scroll.dataset.dragging = "true";
    }
    scroll.scrollLeft = interaction.scrollLeft - delta;
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  function moveDay(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const shift = ARROW_OFFSETS[event.key];
    if (shift === undefined) return;
    event.preventDefault();
    const nextIndex = index + shift;
    const weekday = (index + leadingDays) % 7;
    if ((shift === -1 && weekday === 0) || (shift === 1 && weekday === 6)) return;
    const target = scrollRef.current?.querySelector<HTMLButtonElement>(`[data-day-index="${nextIndex}"]`);
    if (target) {
      setSelectedKey(days[nextIndex].dateKey);
      target.focus();
    }
  }

  function renderDay(day: InsightDay, index: number) {
    const isSelected = selected.dateKey === day.dateKey;
    const label = `${fullDate.format(atNoon(day.dateKey))}, ${number.format(day.minutes)} focus minutes, ${day.sessionCount} ${day.sessionCount === 1 ? "session" : "sessions"}`;
    function showTooltip(cell: HTMLButtonElement) {
      const bounds = cell.getBoundingClientRect();
      const left = Math.max(132, Math.min(innerWidth - 132, bounds.left + bounds.width / 2));
      const top = bounds.top < 144 ? bounds.bottom + 6 : bounds.top - 6;
      const tip = tooltip.current;
      if (!tip?.showPopover) return;
      tip.textContent = label;
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
      tip.style.translate = bounds.top < 144 ? "-50% 0" : "-50% -100%";
      tip.showPopover();
    }
    return <button key={day.dateKey} type="button" className="focus-calendar-day" data-level={activityLevel(day.minutes)} data-day-index={index}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !event.buttons) showTooltip(event.currentTarget);
      }}
      onPointerLeave={() => tooltip.current?.hidePopover?.()}
      onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) showTooltip(event.currentTarget); }}
      onBlur={() => tooltip.current?.hidePopover?.()}
      aria-label={label} aria-pressed={isSelected} aria-current={day.dateKey === today.dateKey ? "date" : undefined}
      tabIndex={isSelected ? 0 : -1} onClick={() => setSelectedKey(day.dateKey)}
      onKeyDown={(event) => moveDay(event, index)} />;
  }

  return (
    <section id="focus-activity" className={`focus-calendar surface${yearly ? " focus-calendar-year" : ""}`} aria-labelledby="focus-calendar-title" tabIndex={yearly ? undefined : -1}>
      <div ref={tooltip} className="activity-tooltip" aria-hidden="true" popover="manual" />
      <header className="focus-calendar-head">
        <div>
          {yearly && <span className="focus-calendar-icon"><CalendarDays size={19} aria-hidden="true" /></span>}
          <div>
            <h2 id="focus-calendar-title">Focus activity</h2>
            <p>{yearly ? "Recorded focus minutes over 12 months" : "Last 12 weeks"}</p>
          </div>
        </div>
        <span>{(yearly ? monthAndYear : shortDate).format(atNoon(days[0].dateKey))} – {(yearly ? monthAndYear : shortDate).format(atNoon(today.dateKey))}</span>
      </header>

      <div className="focus-calendar-body">
        <div className="focus-calendar-plot">
          <p id="focus-calendar-keys" className="sr-only">Use the arrow keys to move between days. Select a day to see its focus minutes and sessions.</p>
          <div className="focus-calendar-scroll" ref={scrollRef}
            onPointerDown={startDrag} onPointerMove={dragTimeline} onPointerUp={endDrag}
            onPointerCancel={endDrag} onLostPointerCapture={endDrag}
            onPointerLeave={(event) => { if (!drag.current?.moved) endDrag(event); }}
            onClickCapture={(event) => {
              if (skipClick.current && event.detail > 0) {
                event.stopPropagation();
                skipClick.current = false;
              }
            }}>
            <table aria-label="Focus minutes by week and day" aria-describedby="focus-calendar-keys">
              <thead>
                <tr>
                  <td />
                  {weeks.map((week) => (
                    <th key={week.start} scope="col" aria-label={`Week of ${fullDate.format(atNoon(week.first.dateKey))}`}>
                      {week.month ? (yearly ? fullMonth : shortMonth).format(atNoon(week.month.dateKey)) : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((weekday, weekdayIndex) => <tr key={weekday}>
                  <th scope="row" aria-label={weekday}>{weekday.slice(0, yearly ? 1 : 3)}</th>
                  {weeks.map((week) => {
                    const index = week.start + weekdayIndex;
                    const day = days[index];
                    return <td key={week.start}>{day ? renderDay(day, index) : null}</td>;
                  })}
                </tr>)}
              </tbody>
            </table>
          </div>
          <div className="focus-calendar-legend" aria-label="Color scale in minutes">
            <span>Minutes</span>
            {LEGEND.map((label, level) => <span key={label}><i data-level={level} aria-hidden="true" />{label}</span>)}
            {yearly && <span className="focus-calendar-drag-hint">Drag or swipe to browse</span>}
          </div>
        </div>

        <div className="focus-calendar-details">
          {yearly && <div className="focus-calendar-art" aria-hidden="true"><pre>{focusWaves}</pre></div>}
          {yearly ? <FocusSummary day={selected} isToday={selected === today} available={availableMinutes} /> : <>
          <div aria-live="polite" aria-atomic="true"><div key={selected.dateKey} className="activity-reading">
            <time dateTime={selected.dateKey} title={fullDate.format(atNoon(selected.dateKey))}>
              {selected === today && "Today · "}
              {summaryDate.format(atNoon(selected.dateKey))}
            </time>
            <div className="focus-calendar-value"><b>{number.format(selected.minutes)}</b> min</div>
            <p>{selected.sessionCount} {selected.sessionCount === 1 ? "session" : "sessions"} ended</p>
          </div></div>
          <div className="focus-calendar-browse" role="group" aria-label="Browse focus activity">
            <button type="button" aria-label="Previous day" aria-disabled={currentIndex === 0} onClick={() => browseDay(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
            <button type="button" aria-label="Next day" aria-disabled={currentIndex === days.length - 1} onClick={() => browseDay(1)}><ChevronRight size={17} aria-hidden="true" /></button>
          </div>
          <p className="focus-calendar-total">{activeDays ? `${activeDays} ${activeDays === 1 ? "day" : "days"} with recorded focus` : "No focus minutes in this period"}</p>
          </>}
        </div>
      </div>
    </section>
  );
}
