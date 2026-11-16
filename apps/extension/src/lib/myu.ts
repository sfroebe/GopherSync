import { DateTime } from "luxon";
import {
  dateSchema,
  normalizeSchedule,
  type ScheduleImport,
} from "@gophersync/shared";
export const MYU_SCHEDULE_PATH =
  "/psp/psprd/EMPLOYEE/CAMP/s/WEBLIB_IS_DS.ISCRIPT1.FieldFormula.IScript_DrawSection";
/** URL observed in GopherGrades source, not a claim of current MyU compatibility. */
export function isHistoricalScheduleUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      ["myu.umn.edu", "www.myu.umn.edu"].includes(u.hostname) &&
      u.pathname === MYU_SCHEDULE_PATH &&
      u.searchParams.get("group") === "UM_SSS" &&
      u.searchParams.get("section") === "UM_SSS_ACAD_SCHEDULE"
    );
  } catch {
    return false;
  }
}
export type ObservedMeeting = {
  code: string;
  title: string;
  section: string;
  date: string;
  startTime: string;
  endTime: string;
  type: string;
  location: string;
};
function clock(hour: string, minute: string, meridiem: string) {
  const h = Number(hour),
    m = Number(minute);
  if (h < 1 || h > 12 || m > 59) throw new Error("Unrecognized MyU time.");
  return (h % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);
}
export function parseMyuTimeRange(value: string): [string, string] {
  const match = value.match(
    /^(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i,
  );
  if (!match) throw new Error(`Unrecognized meeting time: ${value}`);
  const [, sh, sm, sa, eh, em, ea] = match;
  let startHour = clock(sh, sm, sa || ea);
  const endHour = clock(eh, em, ea);
  if (!sa && startHour * 60 + Number(sm) >= endHour * 60 + Number(em))
    startHour -= 12;
  const start = `${String(startHour).padStart(2, "0")}:${sm}`,
    end = `${String(endHour).padStart(2, "0")}:${em}`;
  if (startHour < 0 || end <= start)
    throw new Error(
      "Overnight or reversed meetings require manual correction.",
    );
  return [start, end];
}
/** Independent parser. Reads only observed class nodes; never fetches MyU or extrapolates recurrence. */
export function parseObservedMyu(doc: Document): ObservedMeeting[] {
  const calendar = doc.querySelector(".myu_calendar");
  if (!calendar)
    throw new Error(
      "No recognized schedule structure. Current MyU HTML must be verified before this adapter can be enabled for your page.",
    );
  const nodes = [
    ...calendar.querySelectorAll(".myu_calendar-class:not(.no-class)"),
  ];
  if (!nodes.length)
    throw new Error("No timed classes found in the visible week.");
  if (nodes.length > 400) throw new Error("Too many class nodes.");
  return nodes.map((node, index) => {
    const rawDate = node.getAttribute("data-fulldate") ?? "";
    if (!/^\d{8}$/.test(rawDate))
      throw new Error(`Class ${index + 1}: missing meeting date.`);
    const date = dateSchema.parse(
      `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6)}`,
    );
    const header =
      node.querySelector(".myu_calendar-class-name")?.textContent?.trim() ?? "";
    const code =
      node
        .querySelector(".myu_calendar-class-name-color-referencer")
        ?.textContent?.trim() ?? "";
    const details = node
      .querySelector(".myu_calendar-class-details")
      ?.cloneNode(true) as HTMLElement | undefined;
    if (!header || !code || !details)
      throw new Error(
        `Class ${index + 1}: missing known schedule fields. No partial import was produced.`,
      );
    details.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    const lines = (details.textContent ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const timeLine = lines.find((l) => /^\d{1,2}:\d{2}/.test(l));
    if (!timeLine)
      throw new Error(`Class ${index + 1}: no recognized timed meeting.`);
    const [startTime, endTime] = parseMyuTimeRange(timeLine);
    const type =
      lines.find((l) =>
        /^(lecture|laboratory|lab|discussion|seminar|recitation)$/i.test(l),
      ) ?? "Class";
    const room = lines.filter((l) => l !== timeLine && l !== type);
    if (room.length > 1)
      throw new Error(
        `Class ${index + 1}: ambiguous location/details; use manual CSV.`,
      );
    return {
      code,
      title: header.replace(/^.*?\(\d+\)\s*/, "") || header,
      section: header.match(/\((\d+)\)/)?.[1] ?? "",
      date,
      startTime,
      endTime,
      type,
      location: room[0] ?? "",
    };
  });
}
export function observedToImport(
  meetings: ObservedMeeting[],
  semester: string,
): ScheduleImport {
  if (!meetings.length) throw new Error("No meetings to import.");
  const dates = meetings.map((m) => m.date).sort();
  return normalizeSchedule({
    version: 1,
    title: "MyU visible week (not a full semester)",
    semester,
    startDate: dates[0],
    endDate: dates.at(-1),
    timezone: "America/Chicago",
    courses: meetings.map((m) => ({
      code: m.code,
      title: m.title,
      section: m.section,
      meetings: [
        {
          type: m.type,
          weekdays: [DateTime.fromISO(m.date).weekday % 7],
          startTime: m.startTime,
          endTime: m.endTime,
          startDate: m.date,
          endDate: m.date,
          location: m.location,
          exceptions: [],
        },
      ],
    })),
  });
}
