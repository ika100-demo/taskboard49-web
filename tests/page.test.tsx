import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const TASKS = [
  { id: "11111111-1111-4111-8111-111111111111", title: "Write docs", due_date: "2027-01-15" },
  { id: "22222222-2222-4222-8222-222222222222", title: "Ship it", due_date: null },
];

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(TASKS), { status: 200, headers: { "content-type": "application/json" } })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("HomePage", () => {
  it("owns the main landmark the skip link targets", async () => {
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("keeps a single level-1 heading and ordered sections", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["New task", "All tasks"]);
  });

  it("shows the tasks returned by the API in the All tasks region", async () => {
    render(await HomePage());
    const rows = within(screen.getByRole("region", { name: "All tasks" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Write docs");
    expect(rows[1]).toHaveTextContent("Ship it");
  });
});
