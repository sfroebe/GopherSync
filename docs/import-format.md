# Schedule import contract

All sources normalize to `ScheduleImport` in `packages/shared/src/schemas/schedule.ts`. This contract represents a course with multiple meeting patterns; each pattern has its own days, times, date range, location, type, instructor, and exception dates.

## CSV

UTF-8 with a header and one row per meeting pattern. Required columns:

```csv
code,title,weekdays,start_time,end_time,start_date,end_date
CSCI 2021,Machine Architecture,MO WE FR,09:05,10:00,2026-09-08,2026-12-22
```

Optional columns: `section`, `type`, `location`, `instructor`, `exceptions`. Separate exception dates with `;` or `|`. Use `SU MO TU WE TH FR SA` (space, comma, semicolon, or pipe separators). Quote CSV fields containing commas. Times must be 24-hour `HH:mm`; dates must be `YYYY-MM-DD`. Each meeting must end after it starts on the same date; split overnight patterns manually.

Set the semester, title, term bounds, and IANA timezone on the import form. Pattern dates must fall within the entered term bounds. Defaults are editable convenience values, not an authoritative university calendar. Repeated rows are deduplicated. Courses are grouped by normalized code/title/section. See `apps/web/public/sample-schedule.csv`.

## iCalendar (.ics)

Supported: timed VEVENTs with DTSTART and DTEND, TZID or UTC times or floating times in the selected schedule timezone; single instances; weekly RRULE with INTERVAL=1, BYDAY, UNTIL or COUNT; EXDATE; folded lines; escaped text.

Rejected with visible feedback: all-day events; overnight events; nonweekly recurrence; BYSETPOS/BYMONTH/etc.; RDATE/EXRULE; RECURRENCE-ID overrides; canceled events. This bounded subset prevents silent data loss. Convert unsupported patterns to CSV. Event summaries become course labels/titles; sections/instructors cannot reliably be inferred from generic ICS files.

UTC instants are converted into the selected schedule timezone. Recurring wall times then follow that timezone's daylight-saving changes. Events originally defined as UTC recurring series need special care: UTC-fixed recurrence can change local wall time across DST, so the importer rejects such recurring series when their source timezone changes offset relative to the selected timezone over the term. Single UTC events are supported.

The parser does not contact URLs in ICS properties. Maximum file size: 1 MB. Maximum raw events/CSV rows: 1,000. Normalized schedules: at most 80 courses, 50 patterns per course, 366 exception dates per pattern, and a term of at most one year.

## GopherSync JSON / extension

JSON files contain the version-1 normalized contract, including metadata. Their own metadata is authoritative; form defaults do not override it. JSON is validated identically to an extension handoff. Unknown keys are stripped by the schema. Data from a website message is untrusted even when it originated from our extension.

New semesters start private. One schedule exists per account/semester label. Importing an existing label requires explicit confirmation and atomically replaces its courses/meetings while preserving its sharing preference and schedule ID. Importing under a different semester label creates another semester. Original source files are not stored by the server.
