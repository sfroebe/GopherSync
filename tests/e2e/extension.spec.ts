import { test, expect, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
test("extension fixture handoff is single-use and saves only after website approval", async () => {
  const profile = await mkdtemp(path.join(tmpdir(), "gophersync-extension-"));
  const extension = path.resolve("apps/extension/dist");
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const id = new URL(worker.url()).host;
    await context.addInitScript(() => {
      if (new URL(window.location.href).searchParams.has("handoff"))
        sessionStorage.setItem(
          "gs-test-original-handoff",
          window.location.href,
        );
    });
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await popup.getByRole("button", { name: "Try synthetic fixture" }).click();
    await expect(popup.getByRole("status")).toContainText("Synthetic fixture");
    const tab = context.waitForEvent("page");
    await popup
      .getByRole("button", { name: "Approve preview & open GopherSync" })
      .click();
    const web = await tab;
    await web.waitForURL(/localhost:5173\/import/);
    await expect
      .poll(() =>
        web.evaluate(() => sessionStorage.getItem("gs-pending-import")),
      )
      .not.toBeNull();
    expect(
      await web.evaluate(() => localStorage.getItem("gs-demo-data-v1")),
    ).toBeNull();
    await web.getByRole("button", { name: "Explore the local demo" }).click();
    await expect(
      web.getByRole("region", { name: "Import preview" }),
    ).toContainText("CSCI 2021");
    await web
      .getByRole("button", { name: "Save schedule", exact: true })
      .click();
    await expect(web.getByRole("status")).toContainText(
      "Saved to your local demo",
    );
    expect(
      await web.evaluate(() => sessionStorage.getItem("gs-pending-import")),
    ).toBeNull();
    await web.getByRole("link", { name: "Open your calendar" }).click();
    await expect(
      web
        .getByRole("region", { name: "Weekly calendar" })
        .getByText("CSCI 2021")
        .first(),
    ).toBeVisible();
    const remaining = await worker.evaluate(async () =>
      Object.keys(await chrome.storage.session.get(null)),
    );
    expect(remaining).toEqual([]);
    const handoffUrl = await web.evaluate(() =>
      sessionStorage.getItem("gs-test-original-handoff"),
    );
    expect(handoffUrl).toContain("handoff=");
    const replay = await context.newPage();
    await replay.goto(handoffUrl!);
    await expect(replay.getByRole("alert")).toContainText(
      "expired or was already opened",
    );
    expect(
      await replay.evaluate(() => sessionStorage.getItem("gs-pending-import")),
    ).toBeNull();
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
