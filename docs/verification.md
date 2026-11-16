# Verification report

Executed in this coding session on **2026-11-16**, using Linux Node **24.22.3**, the committed npm lockfile, and Chromium from Playwright. Development/browser tools and missing Chromium libraries were installed temporarily outside the repository; no machine-specific paths are part of application configuration.

| Check               | Actual result                                                     |
| ------------------- | ----------------------------------------------------------------- |
| `npm run typecheck` | Passed: strict shared, web, extension, and tooling/e2e TypeScript |
| `npm run lint`      | Passed                                                            |
| `npm test`          | **25 passed**, 4 test files                                       |
| `npm run test:db`   | **30 passed** SQL assertions; migration executed successfully     |
| `npm run build`     | Passed: web and Manifest V3 extension production builds           |
| `npm run test:e2e`  | **7 passed**, including a real unpacked Chromium extension        |

The final browser suite exercised protected navigation/session restoration in demo mode, actual FullCalendar rendering, no-request schedule toggles and persistence, availability view, validated CSV preview and explicit replacement, invalid-import feedback, friend acceptance/removal and sharing preference changes, mobile navigation/layout, and the extension fixture → handoff → website preview → approved save workflow. Reusing the consumed extension handoff was rejected and yielded no pending import.

Unit tests cover normalization/deduplication, different meeting patterns, visible-range recurrence, inclusive semester bounds and exclusions, DST conversion, the example partial overlaps, nested/duplicate same-user events, adjacent intervals, free windows, empty selections, CSV quotes/validation, timed/weekly ICS and COUNT/EXDATE/unfolding, rejection of unsupported recurrence or ambiguous timezone conversion, metadata bounds, synthetic MyU parsing, and auth-dependent UI/toggles.

Database tests use **actual PostgreSQL behavior through PGlite**, with minimal `auth.users`, `auth.uid()`, `anon`, and `authenticated` scaffolding. They verify profile triggers, import bounds/ownership/confirmation/rollback/idempotency, private schedules and child-table isolation, accepted friendship plus sharing requirements, removal revocation, direct-write restrictions, forged sender/friendship/acceptance rejection, pending request visibility, cancellation/decline, profile discovery/opt-out, and anonymous denial. They do not implement substitute authorization in TypeScript.

A separate runtime smoke test served the built production SPA on a local preview server: **20 class meetings rendered**, the event details dialog opened, availability view rendered, and **zero page errors** were observed. Desktop and 390-pixel mobile screenshots were inspected; the mobile page fit the viewport and the calendar scrolled within its own container.

## Verification limits

- No hosted Supabase project or Google OAuth credentials were provided. The real authentication/profile/database client implementations are present, but a live Google redirect, refresh cycle, hosted PostgREST nested response, and a two-account hosted workflow were **not executed**.
- A full Docker-backed Supabase stack was not started. Run the portable SQL assertions on a disposable migrated Supabase instance before public release.
- No current signed-in MyU DOM was accessible. The parser is verified against an explicitly synthetic fixture based on historical interface observations; **live MyU extraction and semester-wide import are not verified**.
- Vercel hosting and Chrome Web Store publication were prepared/documented, **not deployed/published**. No university or Google credentials were accessed.
- GitHub Actions configuration is included. Local check results should not be described as remote CI results without inspecting the specific pushed run.

## Production artifacts

`apps/web/dist` contains the SPA and lazy route assets. FullCalendar is lazy-loaded with the dashboard; friends/import/settings are separate route chunks. The latest measured dashboard JS chunk was approximately **276 kB (77 kB gzip)**. These are build output sizes, not a Lighthouse score or a claim of measured runtime latency.

`apps/extension/dist` contains `manifest.json`, popup assets, bundled worker/content/bridge scripts, and the synthetic fixture. It is an unpacked development build targeting the configured website origin. Generated `dist` files are ignored by Git and can be reproduced with `npm run build`.
