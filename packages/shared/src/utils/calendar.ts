import { DateTime } from "luxon";
import type { StoredSchedule } from "../schemas/schedule";
export type Occurrence = {
  id: string;
  userId: string;
  scheduleId: string;
  title: string;
  courseTitle: string;
  section: string;
  type: string;
  location: string;
  instructor: string;
  start: string;
  end: string;
  timezone: string;
};
export function zonedTime(date: string, time: string, zone: string): string {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone });
  if (!dt.isValid || dt.toFormat("HH:mm") !== time)
    throw new Error(`Invalid local time: ${date} ${time} in ${zone}`);
  return dt.toUTC().toISO()!;
}
/** Expand only the visible range; recurrence is in each schedule's local timezone, including DST. */
export function expandSchedule(
  schedule: StoredSchedule,
  rangeStart: string,
  rangeEnd: string,
): Occurrence[] {
  const startMs = Date.parse(rangeStart),
    endMs = Date.parse(rangeEnd);
  let day = DateTime.fromMillis(startMs, { zone: schedule.timezone }).startOf(
    "day",
  );
  const endDay = DateTime.fromMillis(endMs, { zone: schedule.timezone });
  const events: Occurrence[] = [];
  for (; day < endDay; day = day.plus({ days: 1 })) {
    const date = day.toISODate()!;
    if (date < schedule.startDate || date > schedule.endDate) continue;
    schedule.courses.forEach((c, ci) =>
      c.meetings.forEach((m, mi) => {
        if (
          date < m.startDate ||
          date > m.endDate ||
          !m.weekdays.includes(day.weekday % 7) ||
          m.exceptions.includes(date)
        )
          return;
        const start = zonedTime(date, m.startTime, schedule.timezone),
          end = zonedTime(date, m.endTime, schedule.timezone);
        if (Date.parse(end) > startMs && Date.parse(start) < endMs)
          events.push({
            id: `${schedule.id}-${ci}-${mi}-${date}`,
            userId: schedule.ownerId,
            scheduleId: schedule.id,
            title: c.code,
            courseTitle: c.title,
            section: c.section,
            type: m.type,
            location: m.location,
            instructor: m.instructor,
            start,
            end,
            timezone: schedule.timezone,
          });
      }),
    );
  }
  return events;
}
export type BusyInterval = { userId: string; start: number; end: number };
export type BusySegment = {
  start: number;
  end: number;
  busyCount: number;
  userIds: string[];
};
/** Half-open intervals, per-user reference counts: concurrent classes never double-count a person. */
export function sweepAvailability(
  intervals: BusyInterval[],
  selectedUsers: string[],
  windowStart: number,
  windowEnd: number,
): BusySegment[] {
  const selected = new Set(selectedUsers);
  if (!selected.size || windowEnd <= windowStart) return [];
  const boundaries = new Map<number, { userId: string; delta: number }[]>();
  boundaries.set(windowStart, []);
  boundaries.set(windowEnd, []);
  const add = (time: number, userId: string, delta: number) =>
    boundaries.set(time, [...(boundaries.get(time) ?? []), { userId, delta }]);
  for (const i of intervals) {
    if (
      !selected.has(i.userId) ||
      !Number.isFinite(i.start) ||
      !Number.isFinite(i.end)
    )
      continue;
    const start = Math.max(i.start, windowStart),
      end = Math.min(i.end, windowEnd);
    if (end <= start) continue;
    add(start, i.userId, 1);
    add(end, i.userId, -1);
  }
  const points = [...boundaries.keys()].sort((a, b) => a - b),
    active = new Map<string, number>(),
    result: BusySegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i],
      end = points[i + 1];
    for (const { userId, delta } of boundaries.get(start)!) {
      const count = (active.get(userId) ?? 0) + delta;
      if (count <= 0) active.delete(userId);
      else active.set(userId, count);
    }
    const userIds = [...active.keys()].sort(),
      last = result.at(-1);
    if (
      last &&
      last.end === start &&
      last.userIds.join("|") === userIds.join("|")
    )
      last.end = end;
    else result.push({ start, end, busyCount: userIds.length, userIds });
  }
  return result;
}
export function canRespondToRequest(actorId: string, recipientId: string) {
  return actorId === recipientId;
}
