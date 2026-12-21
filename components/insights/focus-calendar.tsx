import { useState, type KeyboardEvent } from "react";
import { CalendarDays } from "lucide-react";
import type { InsightDay } from "@/lib/insights";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LEGEND = ["0", "<15", "15–29", "30–59", "60+"];
const ARROW_OFFSETS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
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

export function FocusCalendar({ days }: { days: InsightDay[] }) {
  const [selectedKey, setSelectedKey] = useState<string>();
  const today = days[days.length - 1];
  const selected = days.find((day) => day.dateKey === selectedKey) ?? today;
  const weeks = Array.from({ length: 12 }, (_, index) => days[index * 7]);
  const activeDays = days.filter((day) => day.minutes > 0).length;

  function moveDay(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const shift = ARROW_OFFSETS[event.key];
    if (shift === undefined) return;
    event.preventDefault();
    const nextIndex = index + shift;
    if ((shift === -1 && index % 7 === 0) || (shift === 1 && index % 7 === 6)) return;
    event.currentTarget.closest("table")?.querySelector<HTMLButtonElement>(`[data-day-index="${nextIndex}"]`)?.focus();
  }

  return (
    <section className="focus-calendar surface" aria-labelledby="focus-calendar-title">
      <header className="focus-calendar-head">
        <div>
          <span className="focus-calendar-icon"><CalendarDays size={19} aria-hidden="true" /></span>
          <div>
            <h2 id="focus-calendar-title">Focus activity</h2>
            <p>Recorded focus minutes over 12 weeks</p>
          </div>
        </div>
        <span>{shortDate.format(atNoon(days[0].dateKey))} – {shortDate.format(atNoon(today.dateKey))}</span>
      </header>

      <div className="focus-calendar-body">
        <div className="focus-calendar-plot">
          <p id="focus-calendar-keys" className="sr-only">Use the arrow keys to move between days. Select a day to see its focus minutes and sessions.</p>
          <div className="focus-calendar-scroll">
            <table aria-label="Focus minutes by week and day" aria-describedby="focus-calendar-keys">
              <thead>
                <tr>
                  <td />
                  {weeks.map((week, index) => {
                    const showMonth = index === 0 || week.dateKey.slice(0, 7) !== weeks[index - 1].dateKey.slice(0, 7);
                    return <th key={week.dateKey} scope="col" aria-label={`Week of ${fullDate.format(atNoon(week.dateKey))}`}>
                      {showMonth ? shortMonth.format(atNoon(week.dateKey)) : null}
                    </th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((weekday, weekdayIndex) => <tr key={weekday}>
                  <th scope="row" aria-label={weekday}>{weekday.slice(0, 1)}</th>
                  {weeks.map((week, weekIndex) => {
                    const index = weekIndex * 7 + weekdayIndex;
                    const day = days[index];
                    if (!day) return <td key={week.dateKey} />;
                    const isSelected = selected.dateKey === day.dateKey;
                    const label = `${fullDate.format(atNoon(day.dateKey))}, ${number.format(day.minutes)} focus minutes, ${day.sessionCount} ${day.sessionCount === 1 ? "session" : "sessions"}`;
                    return <td key={week.dateKey}>
                      <button type="button" className="focus-calendar-day" data-level={activityLevel(day.minutes)} data-day-index={index}
                        aria-label={label} title={label} aria-pressed={isSelected} aria-current={day.dateKey === today.dateKey ? "date" : undefined}
                        tabIndex={isSelected ? 0 : -1} onClick={() => setSelectedKey(day.dateKey)}
                        onFocus={() => setSelectedKey(day.dateKey)} onKeyDown={(event) => moveDay(event, index)} />
                    </td>;
                  })}
                </tr>)}
              </tbody>
            </table>
          </div>
          <div className="focus-calendar-legend" aria-label="Color scale in minutes">
            <span>Minutes</span>
            {LEGEND.map((label, level) => <span key={label}><i data-level={level} aria-hidden="true" />{label}</span>)}
          </div>
        </div>

        <div className="focus-calendar-details">
          <div aria-live="polite">
            <time dateTime={selected.dateKey}>{fullDate.format(atNoon(selected.dateKey))}</time>
            <div className="focus-calendar-value"><b>{number.format(selected.minutes)}</b> min</div>
            <p>{selected.sessionCount} {selected.sessionCount === 1 ? "session" : "sessions"} ended</p>
          </div>
          <p className="focus-calendar-total">{activeDays ? `${activeDays} ${activeDays === 1 ? "day" : "days"} with recorded focus` : "No focus minutes in this period"}</p>
        </div>
      </div>
    </section>
  );
}
