import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// AC-001.8 (smoke, writes): creates its own smoke-<uuid> task, never touches other data. Runs only in dev.
test("AC-001.8 a task created through the form is listed after a reload @smoke @writes", async ({ page }) => {
  const title = `smoke-${randomUUID()}`;

  await gotoHydrated(page, "/");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Due date (optional)").fill("2027-01-15");
  await page.getByRole("button", { name: "Add task" }).click();

  const region = page.getByRole("region", { name: "All tasks" });
  await expect(region.getByText(title)).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("");

  await gotoHydrated(page, "/");
  const row = page.getByRole("region", { name: "All tasks" }).getByRole("listitem").filter({ hasText: title });
  await expect(row).toBeVisible();
  await expect(row).toContainText("2027-01-15");
});
