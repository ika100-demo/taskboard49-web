import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// AC-001.1 (smoke), read-only: runs in every environment.
test("AC-001.1 the start page lists the tasks instead of the starter page @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "taskboard49-web" })).toHaveCount(0);

  const region = page.getByRole("region", { name: "All tasks" });
  await expect(region).toBeVisible();
  await expect(region.getByText("Tasks are unavailable right now. Please try again.")).toHaveCount(0);
  // Either the list rows or the empty text, each row with a title and a date or "No due date".
  const rows = region.getByRole("listitem");
  if ((await rows.count()) === 0) {
    await expect(region.getByText("No tasks yet")).toBeVisible();
  } else {
    await expect(rows.first()).toHaveText(/\d{4}-\d{2}-\d{2}|No due date/);
  }
});
