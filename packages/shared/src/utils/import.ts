import Papa from "papaparse";
import { DateTime } from "luxon";
import {
  normalizeSchedule,
  importMetadataSchema,
  type Course,
  type ImportMetadata,
  type ScheduleImport,
  type Meeting,
} from "../schemas/schedule";
const weekdays: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};
export const MAX_IMPORT_BYTES = 1024 * 1024;
function checkSize(text: string) {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES)
    throw new Error("File exceeds the 1 MB import limit.");
}
export function parseCsv(
  text: string,
  inputMetadata: ImportMetadata,
): ScheduleImport {
  checkSize(text);
  const metadata = importMetadataSchema.parse(inputMetadata);
  const { data, errors, meta } = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  if (errors.length) throw new Error(`CSV: ${errors[0].message}`);
  const required = [
    "code",
    "title",
    "weekdays",
    "start_time",
    "end_time",
    "start_date",
    "end_date",
  ];
  if (required.some((k) => !meta.fields?.includes(k)))
    throw new Error(`CSV requires columns: ${required.join(", ")}.`);
  if (data.length > 1000) throw new Error("Too many CSV rows (maximum 1,000).");
  const courses: Course[] = data.map((row, index) => {
    const days = row.weekdays
      .toUpperCase()
      .split(/[\s,;|]+/)
      .filter(Boolean);
    if (!days.length || days.some((d) => !(d in weekdays)))
      throw new Error(
        `Row ${index + 2}: weekdays must use MO TU WE TH FR SA SU.`,
      );
    return {
      code: row.code,
      title: row.title,
      section: row.section ?? "",
      meetings: [
        {
          type: row.type || "Class",
          weekdays: days.map((d) => weekdays[d]),
          startTime: row.start_time,
          endTime: row.end_time,
          startDate: row.start_date,
          endDate: row.end_date,
          location: row.location ?? "",
          instructor: row.instructor ?? "",
          exceptions: row.exceptions?.split(/[;|]/).filter(Boolean) ?? [],
        },
      ],
    };
  });
  return normalizeSchedule({ ...metadata, courses });
}
type Property = { name: string; params: Record<string, string>; value: string };
function property(line: string): Property {
  const colon = line.indexOf(":");
  if (colon < 1) throw new Error("Malformed iCalendar property.");
  const [name, ...params] = line.slice(0, colon).split(";");
  return {
    name: name.toUpperCase(),
    params: Object.fromEntries(
      params.map((p) => {
        const i = p.indexOf("=");
        return [
          p.slice(0, i).toUpperCase(),
          p.slice(i + 1).replace(/^"|"$/g, ""),
        ];
      }),
    ),
    value: line.slice(colon + 1),
  };
}
function icsDate(p: Property, fallbackZone: string): DateTime {
  if (!/^\d{8}T\d{6}Z?$/.test(p.value))
    throw new Error(
      "Only timed iCalendar events are supported; all-day dates are not class meetings.",
    );
  const zone = p.value.endsWith("Z") ? "UTC" : p.params.TZID || fallbackZone;
  const dt = DateTime.fromFormat(
    p.value.replace(/Z$/, ""),
    "yyyyMMdd'T'HHmmss",
    { zone },
  );
  if (!dt.isValid)
    throw new Error(`Invalid iCalendar date/time or timezone: ${p.value}`);
  return dt;
}
const unescapeIcs = (v: string) =>
  v.replace(/\\[nN]/g, "\n").replace(/\\([,;\\])/g, "$1");
/** Deliberately bounded subset. Unsupported recurrence fails visibly instead of silently losing classes. */
export function parseIcs(
  text: string,
  inputMetadata: ImportMetadata,
): ScheduleImport {
  checkSize(text);
  const metadata = importMetadataSchema.parse(inputMetadata);
  if (!text.includes("BEGIN:VCALENDAR") || !text.includes("END:VCALENDAR"))
    throw new Error("Expected an iCalendar (.ics) file.");
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
  const events: Property[][] = [];
  let current: Property[] | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      if (current) throw new Error("Nested VEVENT is invalid.");
      current = [];
    } else if (line === "END:VEVENT") {
      if (!current) throw new Error("Invalid VEVENT.");
      events.push(current);
      current = null;
    } else if (
      current &&
      line &&
      !line.startsWith("BEGIN:") &&
      !line.startsWith("END:")
    )
      current.push(property(line));
  }
  if (current) throw new Error("Unclosed VEVENT.");
  if (!events.length || events.length > 1000)
    throw new Error("Expected 1–1,000 calendar events.");
  const courses = events.map((props) => {
    const get = (name: string) => props.find((p) => p.name === name);
    if (get("RECURRENCE-ID") || get("RDATE") || get("EXRULE"))
      throw new Error(
        "Recurrence overrides, RDATE, and EXRULE are not supported. Export a weekly class calendar or use CSV.",
      );
    if (get("STATUS")?.value === "CANCELLED")
      throw new Error(
        "Calendar contains canceled events; remove them or use CSV.",
      );
    const startProp = get("DTSTART"),
      endProp = get("DTEND");
    if (!startProp || !endProp)
      throw new Error("Each event needs DTSTART and DTEND.");
    const sourceStart = icsDate(startProp, metadata.timezone);
    const start = sourceStart.setZone(metadata.timezone),
      end = icsDate(endProp, metadata.timezone).setZone(metadata.timezone);
    if (start.second || end.second)
      throw new Error(
        "Class times must use whole minutes. Convert this event to CSV.",
      );
    if (end <= start || end.toISODate() !== start.toISODate())
      throw new Error(
        "Meetings must end after they start on the same local date.",
      );
    const rule = get("RRULE");
    let endDate = start.toISODate()!,
      days = [start.weekday % 7];
    if (rule) {
      const r: Record<string, string> = Object.fromEntries(
        rule.value.split(";").map((v) => v.split("=")),
      );
      if (
        r.FREQ !== "WEEKLY" ||
        (r.INTERVAL && r.INTERVAL !== "1") ||
        Object.keys(r).some(
          (k) =>
            !["FREQ", "INTERVAL", "BYDAY", "UNTIL", "COUNT", "WKST"].includes(
              k,
            ),
        )
      )
        throw new Error(
          "Only weekly recurrence with interval 1 is supported. Use CSV for other patterns.",
        );
      if (r.BYDAY) {
        days = r.BYDAY.split(",").map((d) => {
          if (!(d in weekdays)) throw new Error(`Unsupported BYDAY: ${d}`);
          return weekdays[d];
        });
      }
      if (!days.includes(start.weekday % 7))
        throw new Error(
          "DTSTART must match a BYDAY weekday. Correct the event or use CSV.",
        );
      endDate = metadata.endDate;
      if (r.UNTIL) {
        const until =
          r.UNTIL.length === 8
            ? DateTime.fromFormat(r.UNTIL, "yyyyMMdd", {
                zone: metadata.timezone,
              }).endOf("day")
            : icsDate(
                { name: "UNTIL", params: startProp.params, value: r.UNTIL },
                metadata.timezone,
              ).setZone(metadata.timezone);
        if (!until.isValid) throw new Error("Invalid recurrence UNTIL.");
        // UNTIL is inclusive of occurrence start, not merely its date.
        const last =
          until.toFormat("HH:mm:ss") < start.toFormat("HH:mm:ss")
            ? until.minus({ days: 1 })
            : until;
        endDate = last.toISODate()! < endDate ? last.toISODate()! : endDate;
      }
      if (r.COUNT) {
        const count = Number(r.COUNT);
        if (!Number.isInteger(count) || count < 1 || count > 1000 || r.UNTIL)
          throw new Error("Invalid or unsupported recurrence COUNT.");
        let day = start,
          seen = 0;
        for (let i = 0; i < 7300; i++, day = day.plus({ days: 1 })) {
          if (days.includes(day.weekday % 7) && ++seen === count) {
            endDate = day.toISODate()! < endDate ? day.toISODate()! : endDate;
            break;
          }
        }
      }
      // A UTC-fixed series cannot be represented as a single local wall-time pattern
      // when relative offsets change. Reject rather than shift classes after DST.
      const offsetDifference = start.offset - sourceStart.offset;
      for (
        let day = start;
        day.toISODate()! <= endDate;
        day = day.plus({ days: 1 })
      ) {
        if (
          day.offset - day.setZone(sourceStart.zoneName!).offset !==
          offsetDifference
        )
          throw new Error(
            "Recurring source timezone changes relative to the schedule timezone across DST. Use the original timezone or split the pattern in CSV.",
          );
      }
    }
    const exceptions = props
      .filter((p) => p.name === "EXDATE")
      .flatMap((p) =>
        p.value.split(",").map((v) => {
          const excluded = icsDate(
            { ...p, value: v },
            metadata.timezone,
          ).setZone(metadata.timezone);
          if (excluded.toFormat("HH:mm:ss") !== start.toFormat("HH:mm:ss"))
            throw new Error(
              "EXDATE must match the meeting start time. Correct the event or use CSV.",
            );
          return excluded.toISODate()!;
        }),
      );
    const summary = unescapeIcs(get("SUMMARY")?.value ?? "Imported class");
    const code =
      summary.match(/^([A-Za-z]{2,8}\s?\d{3,5}[A-Za-z]?)/)?.[1] ??
      summary.slice(0, 40);
    const meeting: Meeting = {
      type: "Class",
      weekdays: days,
      startTime: start.toFormat("HH:mm"),
      endTime: end.toFormat("HH:mm"),
      startDate: start.toISODate()!,
      endDate,
      location: unescapeIcs(get("LOCATION")?.value ?? ""),
      instructor: "",
      exceptions,
    };
    return { code, title: summary, section: "", meetings: [meeting] };
  });
  return normalizeSchedule({ ...metadata, courses });
}
export function parseScheduleFile(
  text: string,
  filename: string,
  metadata: ImportMetadata,
) {
  if (filename.toLowerCase().endsWith(".csv")) return parseCsv(text, metadata);
  if (filename.toLowerCase().endsWith(".ics")) return parseIcs(text, metadata);
  throw new Error("Choose a .csv or .ics file.");
}
