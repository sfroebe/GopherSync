# GopherSync

**Find your time together.** A private group class calendar for University of Minnesota students. Import a semester, connect with friends, and find the gaps between everyone's classes.

The initial application is implemented and runs locally without credentials through an **explicitly labeled demo**. Real accounts require the Supabase/Google setup below. Current signed-in MyU extraction and full-semester extension import remain unverified; the extension's synthetic-fixture handoff works end to end.

## What is implemented

- Google OAuth through Supabase with PKCE, session restoration/refresh, protected routes, sign-out, automatic profiles, editable names/usernames, and discovery opt-out.
- PostgreSQL schema, RLS, constrained grants, and recipient-only friendship acceptance. A friend's schedule is readable only while friendship **and** owner-enabled sharing are both present; courses/meetings inherit that boundary.
- FullCalendar React 7 weekly calendar, semester/week navigation, weekends toggle, course details, different user colors, and account-scoped persisted schedule selection. Toggles issue no requests; authorized data is cached in memory.
- Sweep-line overlap counts for distinct people, aggregate busy shading, and shared free windows. Recurrence expands only the visible week, respecting timezones, DST, semester bounds, and exception dates.
- CSV, a documented ICS subset, and normalized JSON import; validation, preview, explicit replacement, atomic saves, repeat-import idempotency, and semester deletion/sharing controls.
- Responsive landing, calendar, friends, import, and settings pages; error/loading states, keyboard navigation, dialogs, and an error boundary.
- Manifest V3 extension with user-initiated extraction architecture, independent observed-week parser, synthetic fixtures, preview approval, and a five-minute single-use website handoff. No credentials or auth tokens cross the handoff.
- Unit/component/database/browser tests, GitHub Actions CI, Vercel SPA routing, and setup/security/import/extension documentation.

## Start locally

Install **Node.js 24.15.0 or newer in the 24.x LTS line** (the version in `.nvmrc`), open the repository in VS Code, then:

```sh
npm ci
npm run dev
```

Open **http://localhost:5173** and choose **Explore the local demo**. Demo people and schedules are synthetic; changes stay in this browser and never reach Supabase. Clear this site's browser storage to reset it.

PowerShell on Windows works. For WSL, install Node inside WSL instead of mixing Windows npm with Linux dependencies. If you use nvm, run `nvm install` and `nvm use` from the repository root before `npm ci`. Check `command -v node` and `command -v npm`: both should point inside WSL, rather than under `/mnt/c/`. An npm error log under `C:\Users\...` indicates Windows npm is running.

If `npm ci` reports missing or invalid `@gophersync/*` workspace entries, first check that Node and npm belong to the same environment. After switching from Windows npm to WSL Node (or the reverse), run `npm ci` again to recreate dependencies for that environment.

For real accounts, copy `.env.example` to `apps/web/.env.local`, replace the placeholders, and restart Vite:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Only a public publishable/anon key belongs in the frontend. **Never use a service-role key, Google client secret, or MyU credentials.** A configured backend disables demo entry.

## Repository

```text
GopherSync/
├── apps/
│   ├── web/
│   │   ├── src/{components,contexts,lib,pages,services,styles}/
│   │   ├── public/                 # Sample imports, favicon
│   │   ├── vite.config.ts
│   │   └── vercel.json
│   └── extension/
│       ├── src/{background,content,lib,popup}/
│       ├── fixtures/               # Explicitly synthetic MyU schedule fixture
│       ├── public/
│       ├── manifest.json
│       └── build.mjs
├── packages/shared/src/
│   ├── schemas/                    # Zod contracts
│   └── utils/                      # Imports, recurrence, overlap algorithms/tests
├── supabase/
│   ├── migrations/                 # Tables, triggers, grants, policies, RPCs
│   ├── tests/security.sql
│   ├── functions/README.md          # No Edge Function is necessary in this release
│   ├── config.toml
│   └── seed.sql
├── tests/e2e/                      # Web and real Chromium extension workflows
├── scripts/                        # Embedded PostgreSQL verification
├── docs/
├── .github/workflows/ci.yml
├── .vscode/
├── .env.example
└── package.json
```

## Commands

| Command                                   | Purpose                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`                             | Web development at localhost:5173                                              |
| `npm run dev:extension`                   | Watch/rebuild extension TypeScript                                             |
| `npm run typecheck`                       | Strict checking of all workspaces and test/tool configs                        |
| `npm run lint`                            | ESLint                                                                         |
| `npm test`                                | Shared/parser/component tests                                                  |
| `npm run test:db`                         | Migration and RLS tests in real embedded PostgreSQL (PGlite)                   |
| `npm run build`                           | Production web **and** unpacked extension builds                               |
| `npm run test:e2e`                        | Chromium web/extension workflows; build extension and install Playwright first |
| `npm run format` / `npm run format:check` | Prettier                                                                       |
| `npm run db:start`                        | Local Supabase; Docker required                                                |
| `npm run db:reset`                        | Destroy/recreate local database and apply migrations                           |

First browser test run:

```sh
npm run build
npx playwright install chromium
npm run test:e2e
```

On Linux with missing browser libraries: `npx playwright install --with-deps chromium`.

## External setup

Follow **[docs/setup.md](docs/setup.md)** for complete Windows/local/cloud instructions.

1. Create a Supabase project. Run `npx supabase login`, `npx supabase link --project-ref YOUR_REF`, then `npx supabase db push --remote`. The `--remote` flag selects the linked hosted project; omitting it targets the local Docker stack. The migration also creates the first-login profile trigger and all authorization RPCs.
2. Create a Google OAuth **web** client. Set its redirect URI to the callback shown by Supabase (normally `https://YOUR_REF.supabase.co/auth/v1/callback`). Put the Google client ID/secret in Supabase's Google provider configuration only.
3. In Supabase, allow `http://localhost:5173/auth/callback` and your production web `/auth/callback`. Request sign-in scopes only; Google Calendar access is unnecessary.
4. Set the two `VITE_SUPABASE_*` variables locally and in Vercel. Import this GitHub repo into Vercel with root `apps/web`, access to shared files outside that root, web build `npm run build`, and output `dist`. Vercel's GitHub integration handles deployments; no custom deployment pipeline is needed.
5. Verify real Google sign-in and two-account sharing/revocation after applying the migration. Hosted Supabase, OAuth, and Vercel have not been configured or deployed by this session.

## Test the extension

Run `npm run build -w @gophersync/extension`. At `chrome://extensions`, enable Developer mode → **Load unpacked** → `apps/extension/dist`. Start the web app and choose **Try synthetic fixture** in the popup, then approve the preview. The website asks you to sign in, review, and save. The extension itself never authenticates as you.

For production, set **`GOPHERSYNC_WEB_URL` in the build process environment** to your stable HTTPS origin and rebuild. It defaults to `http://localhost:5173`; the extension builder does not read web `.env.local` files.

The real MyU adapter reads observed single-date meetings only on a historically documented endpoint. A current authorized schedule-only HTML fixture and frame/URL verification are still needed before claiming compatibility or full-semester extraction. No GopherGrades source was copied: no applicable project-level license was found in the inspected tree. See [research and precise remaining work](docs/myu-research.md).

## Verification and limits

See **[docs/verification.md](docs/verification.md)** for commands actually executed, results, and what was not tested. The automated browser workflows use the local demo; they do not substitute for a real Google/Supabase integration test. Database tests execute actual grants/RLS/triggers/RPCs with Supabase-compatible auth stubs in PGlite; the hosted Auth/PostgREST service still needs verification.

Known intentional limits: ICS accepts a bounded weekly/timed-event subset and reports unsupported patterns; no account-deletion UI or advanced abuse controls yet; cached data already viewed by a friend cannot be retracted (database revocation applies to subsequent reads; visible caches refresh on focus/every 60 seconds).

## Guides and next work

- [Setup, Google OAuth, Supabase, and Vercel](docs/setup.md)
- [Import formats and recurrence limits](docs/import-format.md)
- [Authorization and extension security](docs/security.md)
- [Extension loading, testing, and later Web Store publication](docs/extension.md)
- [GopherGrades/MyU research](docs/myu-research.md)

Next priorities: **(1)** configure real Supabase/Google and verify the two-account flow, **(2)** capture a redacted current MyU schedule fixture and complete semester extraction, **(3)** connect Vercel production hosting and test production redirects/security before inviting students.

GopherSync is an independent project, not affiliated with or endorsed by the University of Minnesota.
