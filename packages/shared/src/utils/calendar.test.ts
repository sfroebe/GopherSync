import { describe, it, expect } from "vitest";
import { expandSchedule, sweepAvailability, zonedTime } from "./calendar";
import { normalizeSchedule, type StoredSchedule } from "../schemas/schedule";
const schedule: StoredSchedule = {
  ...normalizeSchedule({
    title: "My classes",
    semester: "Fall 2026",
    startDate: "2026-09-01",
    endDate: "2026-12-20",
    timezone: "America/Chicago",
    courses: [
      {
        code: "csci 2021",
        title: "Machine Architecture",
        meetings: [
          {
            weekdays: [1, 3, 5],
            startTime: "09:00",
            endTime: "10:15",
            startDate: "2026-09-01",
            endDate: "2026-12-20",
            exceptions: ["2026-11-18"],
          },
        ],
      },
    ],
  }),
  id: "s",
  ownerId: "a",
  visibility: "private",
  importedAt: "",
};
describe("normalization and recurrence", () => {
  it("normalizes and deduplicates courses, weekdays, meetings, and exceptions", () => {
    const course = schedule.courses[0];
    const m = course.meetings[0];
    const n = normalizeSchedule({
      ...schedule,
      courses: [
        course,
        {
          ...course,
          meetings: [
            {
              ...m,
              weekdays: [5, 3, 1, 1],
              exceptions: [...m.exceptions, ...m.exceptions],
            },
          ],
        },
      ],
    });
    expect(n.courses).toHaveLength(1);
    expect(n.courses[0].code).toBe("CSCI 2021");
    expect(n.courses[0].meetings).toHaveLength(1);
    expect(normalizeSchedule(n)).toEqual(n);
  });
  it("expands only visible dates, with inclusive semester boundaries and exclusions", () => {
    const events = expandSchedule(
      schedule,
      "2026-11-16T00:00:00-06:00",
      "2026-11-23T00:00:00-06:00",
    );
    expect(events).toHaveLength(2);
    expect(events[0].start).toBe("2026-11-16T15:00:00.000Z");
    expect(
      expandSchedule(schedule, "2027-01-01T00:00:00Z", "2027-01-08T00:00:00Z"),
    ).toEqual([]);
  });
  it("converts local wall times across daylight-saving changes", () => {
    expect(zonedTime("2026-10-26", "09:00", "America/Chicago")).toBe(
      "2026-10-26T14:00:00.000Z",
    );
    expect(zonedTime("2026-11-02", "09:00", "America/Chicago")).toBe(
      "2026-11-02T15:00:00.000Z",
    );
    expect(() => zonedTime("2026-03-08", "02:30", "America/Chicago")).toThrow();
  });
  it("preserves different meeting patterns within a course", () => {
    const custom = {
      ...schedule,
      courses: [
        {
          ...schedule.courses[0],
          meetings: [
            schedule.courses[0].meetings[0],
            {
              ...schedule.courses[0].meetings[0],
              weekdays: [2],
              startTime: "14:00",
              endTime: "16:00",
            },
          ],
        },
      ],
    };
    const events = expandSchedule(
      custom,
      "2026-11-16T00:00:00-06:00",
      "2026-11-23T00:00:00-06:00",
    );
    expect(events).toHaveLength(3);
    expect(events.some((e) => e.start === "2026-11-17T20:00:00.000Z")).toBe(
      true,
    );
  });
});
describe("sweep-line availability", () => {
  it("splits partial overlaps at every boundary", () => {
    const result = sweepAvailability(
      [
        { userId: "a", start: 0, end: 75 },
        { userId: "b", start: 30, end: 105 },
        { userId: "c", start: 60, end: 120 },
      ],
      ["a", "b", "c"],
      0,
      120,
    );
    expect(result.map((s) => [s.start, s.end, s.busyCount])).toEqual([
      [0, 30, 1],
      [30, 60, 2],
      [60, 75, 3],
      [75, 105, 2],
      [105, 120, 1],
    ]);
  });
  it("does not double-count nested or duplicate events for a person", () => {
    const result = sweepAvailability(
      [
        { userId: "a", start: 0, end: 10 },
        { userId: "a", start: 0, end: 10 },
        { userId: "a", start: 2, end: 5 },
      ],
      ["a"],
      0,
      20,
    );
    expect(result.map((s) => [s.start, s.end, s.busyCount])).toEqual([
      [0, 10, 1],
      [10, 20, 0],
    ]);
  });
  it("handles adjacent intervals without a false overlap", () => {
    const result = sweepAvailability(
      [
        { userId: "a", start: 0, end: 5 },
        { userId: "b", start: 5, end: 10 },
      ],
      ["a", "b"],
      0,
      10,
    );
    expect(result.map((s) => s.busyCount)).toEqual([1, 1]);
  });
  it("clips to bounds, ignores invalid or unselected events, and finds free time", () => {
    const result = sweepAvailability(
      [
        { userId: "a", start: -10, end: 3 },
        { userId: "b", start: 2, end: 8 },
        { userId: "a", start: 9, end: 8 },
      ],
      ["a"],
      0,
      10,
    );
    expect(result.map((s) => [s.start, s.end, s.busyCount])).toEqual([
      [0, 3, 1],
      [3, 10, 0],
    ]);
  });
  it("handles empty selections and empty events", () => {
    expect(sweepAvailability([], [], 0, 10)).toEqual([]);
    expect(sweepAvailability([], ["a"], 0, 10)).toEqual([
      { start: 0, end: 10, busyCount: 0, userIds: [] },
    ]);
  });
});
