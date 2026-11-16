import { test, expect } from "@playwright/test";
async function demo(page: import("@playwright/test").Page) {
  await page.clock.setFixedTime(new Date("2026-11-16T18:00:00Z"));
  await page.goto("/");
  await page.getByRole("button", { name: "Explore the local demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Your week, in sync." }),
  ).toBeVisible();
}
test("protected route requires sign-in and restores demo navigation", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await demo(page);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your week, in sync." }),
  ).toBeVisible();
});
test("calendar renders, toggles instantly without requests, and persists selection", async ({
  page,
}) => {
  await demo(page);
  await expect(
    page.getByRole("region", { name: "Weekly calendar" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Weekly calendar" })
      .getByText("ECON 1101")
      .first(),
  ).toBeVisible();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page
    .getByRole("checkbox", { name: "Show Nick Chen schedule" })
    .uncheck();
  await expect(
    page
      .getByRole("region", { name: "Weekly calendar" })
      .getByText("ECON 1101"),
  ).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Show Nick Chen schedule" }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Weekly calendar" })
      .getByText("Everyone’s free")
      .first(),
  ).toBeVisible();
});
test("CSV preview, explicit replacement, and saved calendar classes", async ({
  page,
}) => {
  await demo(page);
  await page
    .getByRole("link", { name: "Import schedule", exact: true })
    .first()
    .click();
  await page.getByLabel("Schedule file").setInputFiles({
    name: "classes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "code,title,weekdays,start_time,end_time,start_date,end_date\nTEST 1001,Test Class,MO WE,11:00,12:00,2026-09-08,2026-12-20",
    ),
  });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByRole("table")).toContainText("TEST 1001");
  await expect(
    page.getByRole("button", { name: "Confirm replacement" }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Replace my existing Fall 2026 schedule." })
    .check();
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Saved to your local demo",
  );
  await page.getByRole("link", { name: "Open your calendar" }).click();
  await expect(
    page
      .getByRole("region", { name: "Weekly calendar" })
      .getByText("TEST 1001")
      .first(),
  ).toBeVisible();
});
test("bad import shows an accessible validation error", async ({ page }) => {
  await demo(page);
  await page
    .getByRole("link", { name: "Import schedule", exact: true })
    .first()
    .click();
  await page.getByLabel("Schedule file").setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("oops,nope\nx,y"),
  });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByRole("alert")).toContainText("CSV requires columns");
});
test("recipient can accept, change privacy, and remove a friend", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("link", { name: /^Friends/ }).click();
  await page.getByRole("button", { name: "Accept Maya Patel" }).click();
  await expect(page.getByRole("status")).toContainText("now in your circle");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByLabel("Fall 2026 visibility").selectOption("friends");
  await expect(page.getByRole("status")).toContainText(
    "Sharing preference updated",
  );
  await page.getByRole("link", { name: /^Friends/ }).click();
  await page.getByRole("button", { name: "Remove Maya Patel" }).click();
  await page
    .getByRole("button", { name: "Remove friend", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Friend removed");
});
test("mobile navigation and calendar stay usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await demo(page);
  await expect(
    page.getByRole("region", { name: "Weekly calendar" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: /^Friends/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your people." }),
  ).toBeVisible();
});
