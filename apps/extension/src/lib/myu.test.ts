import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  isHistoricalScheduleUrl,
  parseMyuTimeRange,
  parseObservedMyu,
  observedToImport,
  MYU_SCHEDULE_PATH,
} from "./myu";
const fixture = readFileSync(
  "apps/extension/fixtures/observed-week.html",
  "utf8",
);
describe("independent fixture-driven MyU adapter", () => {
  it("accepts only the verified historical URL shape", () => {
    expect(
      isHistoricalScheduleUrl(
        `https://www.myu.umn.edu${MYU_SCHEDULE_PATH}?group=UM_SSS&section=UM_SSS_ACAD_SCHEDULE`,
      ),
    ).toBe(true);
    expect(isHistoricalScheduleUrl("https://evil.test/?myu.umn.edu")).toBe(
      false,
    );
    expect(isHistoricalScheduleUrl("https://www.myu.umn.edu/unknown")).toBe(
      false,
    );
  });
  it("parses a synthetic observed week without inventing semester recurrence", () => {
    const doc = new DOMParser().parseFromString(fixture, "text/html");
    const meetings = parseObservedMyu(doc);
    expect(meetings).toHaveLength(3);
    const schedule = observedToImport(meetings, "Fixture week");
    expect(schedule.courses).toHaveLength(2);
    expect(
      schedule.courses[0].meetings.every((m) => m.startDate === m.endDate),
    ).toBe(true);
    expect(schedule.startDate).toBe("2026-11-16");
    expect(schedule.endDate).toBe("2026-11-18");
  });
  it("fails closed on unknown structure and ambiguous data", () => {
    expect(() =>
      parseObservedMyu(
        new DOMParser().parseFromString("<div>New UI</div>", "text/html"),
      ),
    ).toThrow("structure");
    expect(() =>
      parseObservedMyu(
        new DOMParser().parseFromString(
          fixture.replace("9:05 - 10:00 AM", "TBA"),
          "text/html",
        ),
      ),
    ).toThrow("timed");
  });
  it("interprets noon, midnight, and omitted AM/PM deliberately", () => {
    expect(parseMyuTimeRange("11:00 - 1:00 PM")).toEqual(["11:00", "13:00"]);
    expect(parseMyuTimeRange("12:00 PM - 1:00 PM")).toEqual(["12:00", "13:00"]);
    expect(parseMyuTimeRange("12:00 AM - 1:00 AM")).toEqual(["00:00", "01:00"]);
    expect(() => parseMyuTimeRange("14:00 - 15:00 PM")).toThrow();
  });
});
