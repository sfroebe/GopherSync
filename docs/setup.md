# Setup and deployment

## 1. Run locally in VS Code

Install [Node.js 24 LTS](https://nodejs.org/) **24.15.0 or newer** (see `.nvmrc`), Git, and VS Code. Open the repository folder and use its terminal. PowerShell on Windows is supported for a checkout stored on the Windows filesystem. For this checkout under `/home/...`, use a WSL terminal and Linux Node/npm.

```sh
npm ci
npm run dev
```

If using nvm inside WSL, run `nvm install` and `nvm use` before `npm ci`. Check `command -v node` and `command -v npm`: both must resolve to Linux paths, not `/mnt/c/...`.

`EBADENGINE` with Node 24.13.0 means Node needs upgrading; this dependency tree requires at least 24.15.0 in the 24.x line. `EISDIR`/`EPERM` involving `\\wsl.localhost\...`, or an npm log under `C:\Users\...`, indicates Windows npm is operating on the WSL checkout. Open the folder through VS Code's WSL connection, use a WSL terminal, select Linux Node, and rerun `npm ci` to recreate `node_modules` and workspace symlinks. Keep Windows and WSL dependency installs in separate checkouts.

Visit `http://localhost:5173`. With both Supabase variables absent, choose **Explore the local demo**. It is explicitly labeled. It uses localStorage for synthetic schedules/profile/friends and sessionStorage for demo entry. No backend is called. You can use imports, toggles, friend requests, sharing controls, and settings in the demo. Clear the browser's site storage to reset it. Sample semester dates are illustrative; confirm actual term dates before importing your own data.

The current app uses TypeScript 6 because the installed stable typescript-eslint supports versions below 6.1; TypeScript 7 is not yet compatible with that lint parser. The lockfile pins the tested dependency tree. FullCalendar uses its current v7 React/timegrid/theme APIs.

## 2. Create Supabase and apply the schema

Create a project at [Supabase](https://supabase.com/dashboard). Save the project URL and **publishable key** (or legacy anon key). The frontend does not use a service-role key.

Use either method below, once:

**CLI, recommended:**

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote
```

`--remote` targets the linked hosted project. Without it, the installed CLI defaults to the local stack at `127.0.0.1:54322`, even after linking a project. Hosted migrations do not require Docker.

**Dashboard:** paste `supabase/migrations/202611160001_initial.sql` into the project's SQL editor and run it. The migration creates tables, RLS, grants, profile trigger, and RPCs. If you apply SQL manually, record that migration in your project/CLI migration history before later using `db push`.

No real users are seeded. The profile trigger creates a profile when an Auth user is created; a backfill handles users that predate the migration. Generated usernames start with `g_`; users can customize them in Settings.

For local Supabase, install and start Docker Desktop (enable WSL2 integration when appropriate):

```sh
npm run db:start
npm run db:reset
```

If `docker info` reports that Docker is unavailable in your WSL distro, open Docker Desktop on Windows, enable **Settings → Resources → WSL Integration** for that distro, and apply the change. Once `docker info` succeeds, run `npm run db:start` before `npx supabase db push` to apply pending migrations locally. `ECONNREFUSED 127.0.0.1:54322` means the local database is not accepting connections; use `--remote` instead if you intended to update the hosted project.

`db:reset` destroys the local database and reapplies migrations. Studio is at `http://localhost:54323`; local API is `http://127.0.0.1:54321`. Use the local URL and publishable/anon key printed by the CLI in your web environment. `supabase/config.toml` defaults Google OAuth off. Enable it and supply `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` to the CLI environment if testing local Google OAuth. Those are CLI/server secrets, never VITE variables.

## 3. Configure Google OAuth

Follow [Supabase's official Google sign-in guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

1. Create a Google Cloud project and configure its OAuth consent/audience. Configure the app's branding and any test users required by Google's testing mode.
2. Create an **OAuth client ID → Web application**. Set authorized JavaScript origins to the actual web origins you will use (e.g. `http://localhost:5173` and `https://your-app.vercel.app`).
3. Set the Google **authorized redirect URI** to the exact callback shown by Supabase's Google provider settings, normally `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`. This is different from the web app callback. For local Supabase, use the callback displayed for that instance.
4. In Supabase Authentication → Sign In / Providers → Google, enable the provider and enter the Google client ID and secret. Keep the client secret in Supabase only.
5. In Supabase Authentication → URL Configuration, set the production Site URL and allow exact web callback URLs:
   - `http://localhost:5173/auth/callback`
   - `https://YOUR_APP.vercel.app/auth/callback`
   - Your custom domain's `/auth/callback`, if applicable.
6. Use only sign-in scopes (`openid email profile`). Do not enable Google Calendar access. PKCE redirects and session refresh are handled by Supabase JS.

If you use Vercel preview domains, explicitly decide which preview callbacks to allow. Avoid unrestricted redirect wildcards in production. Test sign-in and sign-out in a fresh browser before inviting other users.

## 4. Configure the frontend

Copy `.env.example` to `apps/web/.env.local`. In PowerShell:

```powershell
Copy-Item .env.example apps/web/.env.local
```

Set:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Restart Vite after changing environment variables. Both must be set for real sign-in; the demo is unavailable when a backend is configured. A partial configuration shows an explicit configuration error. Variables prefixed `VITE_` become public build-time values. Never put secrets there.

`GOPHERSYNC_WEB_URL` in the example is an **extension build environment variable**, not a Vite runtime setting. The extension builder reads process environment, not `.env.local` files. It defaults to `http://localhost:5173`. See `docs/extension.md` for production builds.

## 5. Verify

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build
npx playwright install chromium
npm run test:e2e
```

On a Linux machine missing browser libraries, use `npx playwright install --with-deps chromium`. Browser tests intentionally launch the local demo with backend environment variables blank. They do not pretend to verify Google OAuth.

`npm run test:db` uses actual PostgreSQL in PGlite, with minimal Supabase auth stubs. For hosted compatibility, run `supabase/tests/security.sql` against a disposable Supabase project with this migration. It uses a transaction and rolls back fixtures. Do not run arbitrary test scripts against valuable production data.

After configuring real accounts, use two different Google users: import privately, send a request, accept, verify private stays private, enable sharing, verify visibility, then remove friendship and verify the other account cannot query the schedule again. Test direct REST/RPC access with each user session, not only UI controls.

## 6. Deploy to Vercel

Use Vercel's GitHub integration; a custom deployment workflow is unnecessary.

1. Import `sfroebe/GopherSync` into Vercel.
2. Select **Vite**. Set Root Directory to `apps/web`, and allow source files outside that root so `packages/shared` is included.
3. Set Install Command to `cd ../.. && npm ci` if automatic monorepo detection does not install from the repository root. Set Build Command to `npm run build` (the `apps/web` workspace command) and Output Directory to `dist`.
4. Use Node 24. Set the two `VITE_SUPABASE_*` values for Production and any Preview environment you intend to enable. Rebuild after changing them.
5. Deploy, then add the exact resulting `/auth/callback` URL to Supabase's redirect allowlist and the origin to Google as described above. Choose a stable production domain for extension builds.
6. Test direct navigation to `/calendar`, `/friends`, `/import`, `/settings`, and `/auth/callback`. `apps/web/vercel.json` includes SPA rewrites and basic security headers.

[Official Vercel monorepo guidance](https://vercel.com/docs/monorepos) describes project roots and shared source. The free-tier fit depends on your account and current provider limits; no paid services are required by this architecture.

## 7. CI and Git

`.github/workflows/ci.yml` installs the lockfile, runs all type/lint/unit/database/browser checks, builds both workspaces, and uploads an unpacked extension artifact. GitHub Actions runs after commits are pushed; local results do not establish that remote CI has run.

Vercel deploys automatically from GitHub once connected. Hosted database migrations are applied explicitly with `supabase db push --remote` and are not silently run on every frontend deploy.

If Git in WSL cannot authenticate to the HTTPS remote, configure Git Credential Manager for WSL or use `gh auth login` followed by `gh auth setup-git`. Do not paste personal access tokens into chat or tracked project files.
