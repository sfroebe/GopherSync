No Edge Function is required for this release. Authenticated imports call the
transactional `import_schedule` PostgreSQL RPC using the user's Supabase session.
The extension hands validated schedule data to the website and never receives a session.
