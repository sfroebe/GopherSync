# MyU integration research

Inspected 2026-11-16: [samyok/gophergrades](https://github.com/samyok/gophergrades), commit `afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd` (the `main` tree returned during this session).

## Relevant original files

- [`chrome-extension/calendar/calendar.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/calendar/calendar.js): adds a calendar-export button to the academics screen, detects the displayed week, starts semester scraping, opens its export UI.
- [`calendar/utils/scraper.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/calendar/utils/scraper.js): fetches weekly academic schedules, fetches class details, compares observed meetings against a recurring model.
- [`calendar/utils/icsFile.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/calendar/utils/icsFile.js): constructs recurring and individual VEVENT entries, RRULEs, and exception dates.
- [`calendar/utils/date.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/calendar/utils/date.js): date and weekday formatting.
- [`background.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/background.js), [`frontend/gcal/add.js`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/frontend/gcal/add.js), and [`manifest.json`](https://github.com/samyok/gophergrades/blob/afb1c9560ed6d55aaa6a3f50c1fbb2004aa7b0bd/chrome-extension/manifest.json): extension coordination, preview/export, permissions, and Google Calendar integration.

## Historical structures actually observed in that source

The weekly endpoint is:

```text
https://www.myu.umn.edu/psp/psprd/EMPLOYEE/CAMP/s/WEBLIB_IS_DS.ISCRIPT1.FieldFormula.IScript_DrawSection
  ?group=UM_SSS&section=UM_SSS_ACAD_SCHEDULE&pslnk=1&cmd=smartnav&effdt=YYYY-MM-DD
```

The class detail endpoint uses the same path with `section=UM_SSS_CLASS_DETAIL`, `STRM`, `INSTITUTION`, and `CLASS_NBR` parameters. These are source observations, not current live endpoint verification.

The weekly scraper reads `.myu_calendar`, `.myu_calendar-class`, `.myu_calendar-class-details`, `.myu_calendar-class-name`, `.myu_calendar-class-name-color-referencer`, and the `data-strm`, `data-class-nbr`, `data-fulldate`, and institution attributes. Details include meeting type, time range, and room. The detail table uses `data-th` headings including “Days and Times”, “Meeting Dates”, and “Room”.

Its semester model collects class identifiers from a representative week, reads date ranges and weekdays from detail rows, then fetches every week to infer excluded dates and additional meetings. The inspected implementation warns when there is more than one synchronous detail row, so its single-row assumption is unsuitable for GopherSync's multiple-pattern data model. ICS generation combines weekly RRULEs (BYDAY and end bound), EXDATE exclusions, and individual VEVENTs for exceptions/additions.

## Licensing decision

No project-level LICENSE/COPYING file or license declaration applicable to this extension was found in the inspected tree/source. Third-party dependency licenses in its committed `node_modules` directory do not license the project itself. Public GitHub visibility is insufficient permission to copy its implementation. **No GopherGrades source has been copied or adapted into GopherSync.** Links here credit the research source; they do not assert legal reuse permission. Obtain an explicit license or author permission before any future source reuse.

GopherSync's adapter is independently written. It uses observed interface facts and independently authored synthetic fixtures. Third-party dependency licenses still apply to installed packages; their license texts ship with those packages.

## What works now

- Manifest V3 popup, service worker, isolated content-script injection initiated by the user.
- Strict historically observed URL validation; no broad University host permissions.
- Independent, fail-closed parser for **observed single-date meetings** on a recognized weekly DOM.
- Multiple times/patterns/sections are preserved as separate meetings; no semester recurrence is guessed.
- Synthetic fixture preview, shared normalization, user approval, short-lived one-time website handoff, website preview, authenticated transactional save.
- No MyU fetches, authentication bypass, password access, cookie access, header access, Google Calendar scopes, or Supabase tokens in the extension.

## Exact remaining integration work

A current authenticated MyU schedule page was not available. Therefore real MyU extraction and full-semester import are **not verified**.

1. On your own signed-in MyU account, inspect the actual schedule DOM and its URL/frame origins. Capture a redacted schedule-only fixture: remove account data, IDs, scripts, hidden inputs, tokens, and unrelated page content. Never commit credentials or full authenticated HTML.
2. Compare the current URL, frame boundaries, selectors, date attributes, `<br>` separators, titles, sections, and time formats to `apps/extension/src/lib/myu.ts`. Add the redacted fixture and assertions before updating the adapter. If MyU uses an iframe, verify the exact frame URL and add a narrowly scoped user-initiated frame target; the current build reads only the top frame.
3. Verify the official semester/date-pattern source and every pattern for each course. Decide how to obtain semester-wide observations with explicit user approval and within university terms. Preserve holidays, cancellations, irregular labs, exams, asynchronous courses, and differing date ranges. The current version intentionally imports a visible week only.
4. Test manually on a real account. Update the compatibility notice only after this succeeds. Manual CSV/ICS import is available regardless of extension compatibility.
