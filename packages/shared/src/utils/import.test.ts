import { it, expect } from "vitest";
import { parseCsv, parseIcs, parseScheduleFile } from "./import";
import { canRespondToRequest } from "./calendar";
const meta = {
  title: "My classes",
  semester: "Fall 2026",
  startDate: "2026-09-01",
  endDate: "2026-12-20",
  timezone: "America/Chicago",
};
const csv =
  'code,title,weekdays,start_time,end_time,start_date,end_date\nCSCI 2021,"Machine, Architecture",MO WE,09:00,10:15,2026-09-01,2026-12-20';
const ics = (extra = "") =>
  `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART;TZID=America/Chicago:20260902T090000\nDTEND;TZID=America/Chicago:20260902T101500\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261220T235959Z\nSUMMARY:CSCI 2021 Lecture\nLOCATION:Keller Hall\\, 3-210\n${extra}\nEND:VEVENT\nEND:VCALENDAR`;
it("parses quoted CSV and normalizes repeated imports identically", () => {
  const parsed = parseCsv(csv, meta);
  expect(parsed.courses[0].title).toBe("Machine, Architecture");
  expect(parsed.courses[0].meetings[0].weekdays).toEqual([1, 3]);
  expect(parseCsv(csv, meta)).toEqual(parsed);
});
it("rejects missing headers, invalid dates, invalid days and reversed times", () => {
  expect(() => parseCsv("foo,bar\na,b", meta)).toThrow("columns");
  expect(() => parseCsv(csv.replace("MO WE", "XX"), meta)).toThrow("Row 2");
  expect(() => parseCsv(csv.replace("10:15", "08:00"), meta)).toThrow();
  expect(() =>
    parseCsv(
      csv.replace("2026-09-01,2026-12-20", "2026-13-01,2026-12-20"),
      meta,
    ),
  ).toThrow();
});
it("parses weekly ICS with timezone and exception dates", () => {
  const parsed = parseIcs(
    ics("EXDATE;TZID=America/Chicago:20261118T090000"),
    meta,
  );
  expect(parsed.courses[0].meetings[0]).toMatchObject({
    weekdays: [1, 3],
    startTime: "09:00",
    exceptions: ["2026-11-18"],
    location: "Keller Hall, 3-210",
  });
});
it("unfolds ICS content and handles UTC dates", () => {
  const parsed = parseIcs(
    ics()
      .replace(/RRULE:[^\n]*\n/, "")
      .replace(
        "DTSTART;TZID=America/Chicago:20260902T090000",
        "DTSTART:20260902T140000Z",
      )
      .replace("CSCI 2021 Lecture", "CSCI 2021 Long\n title"),
    meta,
  );
  expect(parsed.courses[0].title).toBe("CSCI 2021 Longtitle");
});
it("supports single instances and bounded COUNT", () => {
  const single = parseIcs(ics().replace(/RRULE:[^\n]*\n/, ""), meta);
  expect(single.courses[0].meetings[0].endDate).toBe("2026-09-02");
  const count = parseIcs(
    ics().replace(/RRULE:[^\n]*/, "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3"),
    meta,
  );
  expect(count.courses[0].meetings[0].endDate).toBe("2026-09-09");
});
it("rejects unsupported recurrence and overrides instead of silently dropping data", () => {
  expect(() =>
    parseIcs(ics().replace("FREQ=WEEKLY", "FREQ=DAILY"), meta),
  ).toThrow("weekly");
  expect(() => parseIcs(ics("RECURRENCE-ID:20260902T090000"), meta)).toThrow(
    "overrides",
  );
  expect(() => parseScheduleFile(csv, "data.exe", meta)).toThrow("Choose");
});
it("only the recipient can respond to a friend request", () => {
  expect(canRespondToRequest("a", "b")).toBe(false);
  expect(canRespondToRequest("b", "b")).toBe(true);
});

it("rejects UTC-fixed recurrence across DST instead of shifting classes", () => {
  const utc = ics()
    .replace(
      "DTSTART;TZID=America/Chicago:20260902T090000",
      "DTSTART:20260902T140000Z",
    )
    .replace(
      "DTEND;TZID=America/Chicago:20260902T101500",
      "DTEND:20260902T151500Z",
    );
  expect(() => parseIcs(utc, meta)).toThrow("DST");
});
it("rejects mismatched exclusions and recurrence weekdays", () => {
  expect(() =>
    parseIcs(ics("EXDATE;TZID=America/Chicago:20261118T100000"), meta),
  ).toThrow("EXDATE");
  expect(() =>
    parseIcs(ics().replace("BYDAY=MO,WE", "BYDAY=TU,TH"), meta),
  ).toThrow("DTSTART");
});

it("validates semester metadata before recurrence work", () => {
  expect(() => parseIcs(ics(), { ...meta, endDate: "2099-01-01" })).toThrow(
    "one year",
  );
  expect(() => parseCsv(csv, { ...meta, timezone: "Mars/Olympus" })).toThrow(
    "timezone",
  );
});
