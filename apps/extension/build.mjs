import { fileURLToPath } from "node:url";
import { build, context } from "esbuild";
import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
const root = new URL(".", import.meta.url),
  dist = new URL("dist/", root);
const appUrl = new URL(
  process.env.GOPHERSYNC_WEB_URL ?? "http://localhost:5173",
);
if (
  appUrl.pathname !== "/" ||
  appUrl.search ||
  appUrl.hash ||
  appUrl.username ||
  appUrl.password ||
  !(
    appUrl.protocol === "https:" ||
    (appUrl.protocol === "http:" && appUrl.hostname === "localhost")
  )
)
  throw new Error(
    "GOPHERSYNC_WEB_URL must be an HTTPS origin (or http://localhost for local development).",
  );
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(new URL("public/", root), dist, { recursive: true });
await cp(
  new URL("fixtures/observed-week.html", root),
  new URL("observed-week.html", dist),
);
const manifest = JSON.parse(
  await readFile(new URL("manifest.json", root), "utf8"),
);
// Chrome match patterns do not restrict ports. Both bridge and worker enforce the exact origin at runtime.
manifest.content_scripts = [
  {
    matches: [`${appUrl.protocol}//${appUrl.hostname}/import*`],
    js: ["bridge.js"],
    run_at: "document_idle",
  },
];
await writeFile(
  new URL("manifest.json", dist),
  JSON.stringify(manifest, null, 2),
);
const options = {
  entryPoints: {
    background: fileURLToPath(new URL("src/background/index.ts", root)),
    popup: fileURLToPath(new URL("src/popup/index.ts", root)),
    myu: fileURLToPath(new URL("src/content/myu.ts", root)),
    bridge: fileURLToPath(new URL("src/content/bridge.ts", root)),
  },
  outdir: fileURLToPath(dist),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  minify: true,
  logLevel: "info",
  define: { __GOPHERSYNC_WEB_URL__: JSON.stringify(appUrl.origin) },
};
if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
  console.log(
    "Watching extension TypeScript. Reload it in chrome://extensions after changes.",
  );
} else await build(options);
