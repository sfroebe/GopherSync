import { useCallback, useMemo, useRef, useState } from "react";
import FullCalendar, {
  type CalendarRef,
  type DatesSetInfo,
  type EventInput,
} from "@fullcalendar/react";
import timeGrid from "@fullcalendar/react/timegrid";
import theme from "@fullcalendar/react/themes/monarch";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/monarch/theme.css";
import "@fullcalendar/react/themes/monarch/palettes/red.css";
import { DateTime } from "luxon";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Users,
  BookOpen,
} from "lucide-react";
import {
  expandSchedule,
  sweepAvailability,
  type Occurrence,
  type Profile,
  type StoredSchedule,
} from "@gophersync/shared";
import { Modal } from "./ui";
export const DISPLAY_ZONE = "America/Chicago";
export const USER_COLORS = [
  "#8b2841",
  "#397e7a",
  "#7863a9",
  "#bd7c2c",
  "#467ca3",
  "#8b6d55",
];
export type CalendarPerson = Profile & { color: string };
const time = (iso: string) =>
  DateTime.fromISO(iso).setZone(DISPLAY_ZONE).toFormat("h:mm a");
export function WeeklyCalendar({
  schedules,
  people,
  selected,
  weekends,
  onWeekends,
}: {
  schedules: StoredSchedule[];
  people: CalendarPerson[];
  selected: string[];
  weekends: boolean;
  onWeekends: () => void;
}) {
  const now = DateTime.now().setZone(DISPLAY_ZONE),
    semester = schedules[0];
  const initial =
    semester &&
    (now.toISODate()! < semester.startDate ||
      now.toISODate()! > semester.endDate)
      ? semester.startDate
      : now.toISODate()!;
  const start = DateTime.fromISO(initial, { zone: DISPLAY_ZONE }).startOf(
    "week",
  );
  const [range, setRange] = useState({
    start: start.toISO()!,
    end: start.plus({ weeks: 1 }).toISO()!,
  });
  const [mode, setMode] = useState<"classes" | "availability">("classes"),
    [detail, setDetail] = useState<Occurrence | null>(null);
  const ref = useRef<CalendarRef>(null);
  const onDates = useCallback(
    (info: DatesSetInfo) =>
      setRange((old) =>
        old.start === info.startStr && old.end === info.endStr
          ? old
          : { start: info.startStr, end: info.endStr },
      ),
    [],
  );
  const occurrences = useMemo(
    () => schedules.flatMap((s) => expandSchedule(s, range.start, range.end)),
    [schedules, range],
  );
  const visible = useMemo(() => {
    const ids = new Set(selected);
    return occurrences.filter((e) => ids.has(e.userId));
  }, [occurrences, selected]);
  const segments = useMemo(() => {
    const intervals = visible.map((e) => ({
      userId: e.userId,
      start: Date.parse(e.start),
      end: Date.parse(e.end),
    }));
    const result = [];
    const first = DateTime.fromISO(range.start)
      .setZone(DISPLAY_ZONE)
      .startOf("week");
    for (let i = 0; i < (weekends ? 7 : 5); i++) {
      const day = first.plus({ days: i });
      // Availability is offered only inside the intersection of selected semesters.
      const date = day.toISODate()!;
      const active = schedules.filter((s) => selected.includes(s.ownerId));
      if (
        !active.length ||
        active.some((s) => date < s.startDate || date > s.endDate)
      )
        continue;
      result.push(
        ...sweepAvailability(
          intervals,
          selected,
          day.set({ hour: 8 }).toMillis(),
          day.set({ hour: 20 }).toMillis(),
        ),
      );
    }
    return result;
  }, [visible, selected, range, weekends, schedules]);
  const events = useMemo<EventInput[]>(() => {
    if (mode === "availability")
      return segments.map((s, i) => ({
        id: `busy-${i}`,
        title:
          s.busyCount === 0
            ? "Everyone’s free"
            : `${s.busyCount} of ${selected.length} busy`,
        start: new Date(s.start).toISOString(),
        end: new Date(s.end).toISOString(),
        color:
          s.busyCount === 0
            ? "#e1f0e9"
            : `rgba(122,0,25,${0.1 + (0.65 * s.busyCount) / Math.max(selected.length, 1)})`,
        contrastColor: s.busyCount > selected.length / 2 ? "#fff" : "#64303a",
        className:
          s.busyCount === 0 ? "availability-free" : "availability-busy",
        extendedProps: { aggregate: true },
      }));
    const backgrounds: EventInput[] = segments
      .filter((s) => s.busyCount >= 2)
      .map((s, i) => ({
        id: `overlap-${i}`,
        start: new Date(s.start).toISOString(),
        end: new Date(s.end).toISOString(),
        display: "background",
        color: `rgba(122,0,25,${0.06 + 0.05 * s.busyCount})`,
        title: `${s.busyCount} people busy`,
      }));
    return [
      ...backgrounds,
      ...visible.map((e) => {
        const color =
          people.find((p) => p.id === e.userId)?.color ?? USER_COLORS[0];
        return {
          id: e.id,
          title: e.title,
          start: e.start,
          end: e.end,
          color,
          contrastColor: color,
          extendedProps: { occurrence: e },
        };
      }),
    ];
  }, [visible, people, segments, mode, selected.length]);
  const free = segments.filter(
    (s) => s.busyCount === 0 && s.end - s.start >= 30 * 60000,
  );
  const weekStart = DateTime.fromISO(range.start).setZone(DISPLAY_ZONE),
    weekEnd = weekStart.plus({ days: weekends ? 6 : 4 });
  const title = `${weekStart.toFormat("MMM d")} – ${weekEnd.toFormat(weekStart.month === weekEnd.month ? "d, yyyy" : "MMM d, yyyy")}`;
  return (
    <div className="calendar-layout">
      <section className="calendar-card" aria-label="Weekly calendar">
        <div className="calendar-toolbar">
          <div className="week-controls">
            <h2>{title}</h2>
            <div className="week-buttons">
              <button
                className="icon-button"
                aria-label="Previous week"
                onClick={() => ref.current?.getApi().prev()}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                className="button small secondary"
                onClick={() => ref.current?.getApi().today()}
              >
                Today
              </button>
              <button
                className="icon-button"
                aria-label="Next week"
                onClick={() => ref.current?.getApi().next()}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <div className="segmented" aria-label="Calendar display">
            <button
              aria-pressed={mode === "classes"}
              className={mode === "classes" ? "selected" : ""}
              onClick={() => setMode("classes")}
            >
              Classes
            </button>
            <button
              aria-pressed={mode === "availability"}
              className={mode === "availability" ? "selected" : ""}
              onClick={() => setMode("availability")}
            >
              Availability
            </button>
          </div>
        </div>
        <div className="calendar-subbar">
          <span>
            <span className="tiny-dot" />
            Central time · America/Chicago
          </span>
          <label className="weekend-toggle">
            <input type="checkbox" checked={weekends} onChange={onWeekends} />{" "}
            Show weekends
          </label>
        </div>
        <div className="calendar-scroll">
          <FullCalendar
            ref={ref}
            class="gs-calendar"
            slotLaneClass="gs-slot"
            slotHeaderClass="gs-time-label"
            dayHeaderClass="gs-day-header"
            eventClass={(info) =>
              info.event.extendedProps.aggregate
                ? "gs-aggregate"
                : "gs-course-card"
            }
            backgroundEventClass="gs-overlap"
            backgroundEventContent={() => null}
            plugins={[theme, timeGrid]}
            initialView="timeGridWeek"
            initialDate={initial}
            firstDay={1}
            weekends={weekends}
            timeZone={DISPLAY_ZONE}
            headerToolbar={false}
            allDaySlot={false}
            slotMinTime="08:00:00"
            slotMaxTime="20:00:00"
            slotDuration="00:30:00"
            slotHeaderInterval="01:00:00"
            slotHeaderFormat={{
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            }}
            dayHeaderFormat={{ weekday: "short", day: "numeric" }}
            eventTimeFormat={{
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            }}
            height="auto"
            nowIndicator
            events={events}
            datesSet={onDates}
            eventClick={(info) => {
              const match = visible.find((e) => e.id === info.event.id);
              if (match) setDetail(match);
            }}
            eventContent={(info) =>
              info.event.extendedProps.aggregate ? (
                <div className="aggregate-event">
                  <strong>{info.event.title}</strong>
                  <small>{info.timeText}</small>
                </div>
              ) : (
                <div className="course-event">
                  <strong>{info.event.title}</strong>
                  <span>{info.timeText}</span>
                  <small>{info.event.extendedProps.occurrence?.location}</small>
                  <small className="course-person">
                    {
                      people
                        .find(
                          (p) =>
                            p.id ===
                            info.event.extendedProps.occurrence?.userId,
                        )
                        ?.display_name.split(" ")[0]
                    }
                  </small>
                </div>
              )
            }
          />
        </div>
        <div className="calendar-legend">
          <span>
            <i className="overlap-swatch" />
            Darker shading = more people busy
          </span>
          <span>{visible.length} class meetings this week</span>
        </div>
      </section>
      <aside className="availability-panel">
        <div className="availability-icon">
          <Clock3 size={21} />
        </div>
        <span className="eyebrow">BETTER TOGETHER</span>
        <h2>
          Find a little
          <br />
          free time.
        </h2>
        <p>Windows of 30 minutes or more when everyone selected is free.</p>
        <div className="free-summary">
          <Users size={16} />
          {selected.length} {selected.length === 1 ? "person" : "people"}{" "}
          selected
        </div>
        {selected.length === 0 ? (
          <p className="muted">Select a schedule to see availability.</p>
        ) : free.length === 0 ? (
          <p className="muted">
            No shared windows in this week’s semester dates. Try another week or
            selection.
          </p>
        ) : (
          <div className="free-list">
            {free.slice(0, 7).map((s) => (
              <div className="free-item" key={s.start}>
                <span>
                  {DateTime.fromMillis(s.start, {
                    zone: DISPLAY_ZONE,
                  }).toFormat("ccc, MMM d")}
                </span>
                <strong>
                  {time(new Date(s.start).toISOString())} –{" "}
                  {time(new Date(s.end).toISOString())}
                </strong>
                <small>
                  {Math.round((s.end - s.start) / 60000)} minutes together
                </small>
              </div>
            ))}
          </div>
        )}
        <div className="availability-footnote">
          Availability covers 8 AM–8 PM CT and imported classes only. Other
          commitments may apply.
        </div>
      </aside>
      {detail && (
        <Modal title={detail.title} onClose={() => setDetail(null)}>
          <div className="event-details">
            <h3>{detail.courseTitle}</h3>
            <span className="pill">
              {detail.type}
              {detail.section && ` · Section ${detail.section}`}
            </span>
            <p>
              <Clock3 size={18} />
              {DateTime.fromISO(detail.start)
                .setZone(DISPLAY_ZONE)
                .toFormat("cccc, MMMM d")}
              <br />
              {time(detail.start)} – {time(detail.end)} CT
            </p>
            <p>
              <MapPin size={18} />
              {detail.location || "Location not provided"}
            </p>
            <p>
              <Users size={18} />
              {people.find((p) => p.id === detail.userId)?.display_name}
            </p>
            {detail.instructor && (
              <p>
                <BookOpen size={18} />
                {detail.instructor}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
