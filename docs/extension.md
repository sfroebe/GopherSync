# Chrome extension

## Build and load

From the repository root:

```sh
npm ci
npm run build -w @gophersync/extension
npm run dev
```

Open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose `apps/extension/dist`. Pin the extension. `npm run dev:extension` watches TypeScript changes; click Reload in Chrome after rebuilding. Re-run the build when changing the manifest, static files, fixtures, or target origin.

The default website origin is `http://localhost:5173`. A different target must be an HTTPS origin. Example production build:

```powershell
$env:GOPHERSYNC_WEB_URL = "https://your-app.vercel.app"
npm run build -w @gophersync/extension
```

```sh
GOPHERSYNC_WEB_URL=https://your-app.vercel.app npm run build -w @gophersync/extension
```

No Supabase credential, account token, Google OAuth configuration, or extension OAuth client is needed. The website handles authentication.

## Test without MyU access

1. Start the web app and load the unpacked extension.
2. Open the extension popup and choose **Try synthetic fixture**. It explicitly labels synthetic data and shows exact dates/times.
3. Choose **Approve preview & open GopherSync**. The worker creates a five-minute single-use handoff and opens `/import` on the configured website.
4. If signed out, sign in on the website (or choose the local demo when no backend is configured). The pending import survives the redirect. Review the preview, then **Save schedule**. A second import to the same semester requires explicit replacement.
5. Open the calendar and select the fixture semester. Only the observed fixture dates have meetings.
6. Reloading/reusing the original handoff URL must not yield a second import. Return to the popup to generate a fresh handoff after expiration or failure. A newly approved handoff supersedes the older pending one.

Parser fixtures are tested by `npm test`. `npm run test:e2e` includes the web workflows and a real Chromium extension workflow, including replay rejection. Build the extension first with `npm run build`.

## Real MyU status

**Not yet verified against current MyU HTML.** The popup's Read button accepts only the exact historical schedule endpoint shape described in `docs/myu-research.md`. It reads schedule class nodes in the active tab's top frame after an explicit user action. If MyU has changed, or embeds the schedule under a dashboard iframe, it fails with instructions to use manual CSV/ICS. It imports visible single-date meetings only, never a guessed full semester.

The next integration step is to obtain a redacted, schedule-only current fixture from an authorized signed-in account and update/test the adapter and frame targeting. Do not collect passwords, cookies, headers, or unrelated page data.

## Later Chrome Web Store publication

Choose a stable production website domain, rebuild for it, verify live MyU compatibility, supply store-quality icons/screenshots, document permission use and data handling, and publish a privacy policy. Review the [Chrome Web Store program policies](https://developer.chrome.com/docs/webstore/program-policies) and developer registration requirements before submission. Zip the contents of `apps/extension/dist` (manifest at archive root), upload through the developer dashboard, complete disclosures, and submit for review. The current adapter is a development preview and should not be advertised as complete semester import.
