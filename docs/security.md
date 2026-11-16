# Security and authorization

The SQL migration is the authority. The browser's selected users are a display preference, never an access-control rule.

## Access matrix

| Resource                             | Signed out | Owner/participant                                | Accepted friend     | Unrelated signed-in user   |
| ------------------------------------ | ---------- | ------------------------------------------------ | ------------------- | -------------------------- |
| Private schedule and children        | No         | Read; owner imports/updates/deletes              | No                  | No                         |
| Friends-shared schedule and children | No         | Read; owner imports/updates/deletes              | Read                | No                         |
| Friend request                       | No         | Read/delete; recipient-only RPC accepts/declines | No implicit access  | No                         |
| Friendship                           | No         | Read/delete; creation through acceptance only    | Only own friendship | No                         |
| Profile                              | No         | Own read/update; connected basic profiles read   | Basic profile read  | Bounded discovery RPC only |

Profiles contain intentionally public identity fields and discovery preference, no email/provider tokens. Direct profile reads are limited to self, friends, or pending-request participants. Username prefix discovery returns exactly id/name/username/avatar, up to 20 results, and respects discovery opt-out. Disabling discovery does not hide your existing relationships.

## Database boundaries

- RLS is enabled on all six tables. Anonymous grants are revoked.
- Even authenticated users have no direct INSERT/UPDATE grant on friendship/request states. Recipient checks occur inside `respond_friend_request`, with row locking. Canonical pair uniqueness prevents duplicate or reverse requests.
- Direct course/meeting writes are unavailable. Owners replace the schedule through `import_schedule`. Child reads reference their RLS-protected parents.
- Import is a single transaction with an owner derived exclusively from `auth.uid()`, a profile lock, limits, typed casts, constraints, date bounds, timezone validation, and explicit replacement. Failure restores the previous schedule. The owner/semester constraint keeps repeated imports from accumulating duplicate courses.
- Security-definer RPCs use an empty search path and fully qualified application tables. Their PUBLIC/anon execute grants are revoked. The friendship helper avoids recursive RLS and takes no caller-selected actor ID.
- Profile ID and ownership fields are not client-updatable. Google identity metadata is used only for display fields, never authorization.
- No service-role key is needed by the application or extension.

`npm run test:db` applies the migration to PGlite (actual embedded PostgreSQL), sets distinct `authenticated`/`anon` roles and Supabase-compatible `auth.uid()` claims, then executes `supabase/tests/security.sql`. This verifies policies, grants, triggers, RPC state transitions, and rollback/idempotency. It does not test the hosted Supabase Auth service or PostgREST wiring. Run the same SQL against a disposable migrated Supabase database before release; it rolls back its fixtures.

## Browser and authentication

Supabase JS handles PKCE OAuth, persistence, refresh, and callback detection. The redirect target is the current origin's fixed `/auth/callback`; post-sign-in navigation uses a small internal path allowlist. Only `openid email profile` scopes are requested. A configured backend disables demo entry. Demo data is browser-local and never sent to Supabase.

The authenticated data provider is keyed by user identity and unmounted on sign-out. Selections are account-scoped localStorage values. Authorized schedule data is cached in memory, refreshed on focus and every 60 seconds while visible, and cleared on fetch failure. User toggles never fetch data. Revocation prevents subsequent database reads; it cannot retract information a friend has already seen or copied. An open calendar may show previously delivered data until the next refresh.

Imports are untrusted. Zod validates the normalized contract before save; SQL independently validates storage invariants. File sizes and row counts are bounded. ICS rejects unsupported recurrence rather than silently omitting classes. React escapes file/course text. No imported HTML is rendered.

## Extension handoff

The extension requires `activeTab`, `scripting`, and `storage`. It injects into MyU only after the popup action, and only on the known historical schedule URL; it does not request persistent MyU host access. The website bridge matches only the configured application host/import path, with exact scheme/host/port enforcement in bridge and worker. Chrome match patterns themselves cannot restrict ports.

After explicit preview approval, the worker validates the payload, stores it in extension-only `storage.session` under a cryptographically random token, and opens the configured website with that token. Only the extension popup can create a handoff. Only an isolated script on the exact application `/import` URL can redeem it. Redemption is serialized, consumes the token once, and expires after five minutes. Creating a new handoff replaces an older pending one. Browser restart clears pending extension storage.

The website receives only schedule data, validates it again, removes the token from its URL, and keeps a pending import in sessionStorage through OAuth. The user must confirm saving. The website then calls the protected PostgreSQL RPC using its own authenticated session. No auth/session tokens cross the handoff in either direction. A malicious same-origin script already has the privileges of the website; prevent XSS through escaped rendering and careful dependency review.

## Release follow-up

Verify real Google redirects and a two-account hosted RLS workflow. Add abuse controls as usage grows (request/search rate limiting, reporting, account deletion/retention). Keep dependencies current and review Supabase advisor results. Provider configuration and deployment domains are explicit setup steps, not security bypasses.
