# GopherSync

Find your time together. GopherSync is a private group class calendar for University of Minnesota students: import a semester, connect with friends, and find the gaps between everyone's classes.

**Implementation in progress.** This repository is being built in working milestones. The final setup guide and verification results will be added as the application is completed. No external services or credentials are configured automatically.

## Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS · FullCalendar React 7 · Supabase Auth / PostgreSQL / RLS · Chrome Manifest V3 · npm workspaces

## Repository

```text
apps/web/              React application; Vercel deployment target
apps/extension/        Chrome extension; isolated MyU extraction and website handoff
packages/shared/       Validated schedule contract, imports, recurrence, availability
supabase/migrations/   Schema, authorization policies, transactional RPCs
supabase/tests/        Database security and import verification
scripts/               Development and verification helpers
docs/                  Setup, import format, security, and MyU research
.github/workflows/     Continuous integration
```

## Local development

Install Node.js 24 LTS and use a terminal in this directory. On Windows, PowerShell works; for WSL, install Node inside WSL rather than using Windows npm.

```sh
npm ci
npm run dev
```

The web app uses `http://localhost:5173`. Without Supabase environment variables, it offers an explicitly labeled, browser-local demo. Demo identities are never used for real authentication or backend requests.

For real accounts, copy `.env.example` to `apps/web/.env.local` and configure:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Only the publishable (or legacy anon) key belongs in the web app. Never add a service-role key, Google client secret, or MyU credentials.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Web development server |
| `npm run dev:extension` | Rebuild unpacked extension on changes |
| `npm run typecheck` | Check all workspaces |
| `npm run lint` | ESLint |
| `npm test` | Shared and component tests |
| `npm run test:db` | Execute migration and security tests in embedded PostgreSQL |
| `npm run test:e2e` | Critical browser workflows (Playwright) |
| `npm run build` | Production web and extension builds |
| `npm run db:start` | Local Supabase (requires Docker) |
| `npm run db:reset` | Apply migrations to local Supabase; destroys local database data |

## Privacy model

Schedules start private. Another user can read a schedule only while both an accepted friendship and the owner's friends-sharing preference are present. PostgreSQL applies this rule to schedules, courses, and meetings. Removing a friendship revokes subsequent database access. Friendships cannot be inserted directly by a client; only the recipient can accept a request. Imports replace one owner/semester transactionally, after explicit confirmation.

Usernames, display names, and avatars are intentionally discoverable to signed-in users through a bounded username search, unless discovery is disabled. Email and provider credentials are never included in profiles or search results.

## External configuration

Create a Supabase project, apply the migration in `supabase/migrations`, and enable Google under Supabase Authentication → Providers. Create a Google OAuth web client with the Supabase callback URL as an authorized redirect. Allow `http://localhost:5173/auth/callback` and your eventual Vercel `/auth/callback` URL in Supabase's redirect allowlist. Google OAuth is used only for sign-in; Google Calendar permissions are unnecessary.

Vercel should use `apps/web` as its project root, install npm workspaces from the repository root, run the web build, and serve `dist`. SPA fallback and basic security headers are included in `apps/web/vercel.json`.

## MyU integration

GopherGrades has been inspected for historical page structures and exporter behavior. No project-level license was found in the inspected tree, so its implementation is not copied. The independent parser will be fixture-tested; it must be verified against a current, signed-in MyU schedule page before full-semester extraction can be claimed. The extension never collects passwords, cookies, or authentication headers. See the forthcoming `docs/myu-research.md` for exact findings and integration limits.

GopherSync is an independent project and is not affiliated with or endorsed by the University of Minnesota.
