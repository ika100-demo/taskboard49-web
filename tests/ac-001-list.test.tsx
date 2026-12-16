import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, * as pageModule from "@/app/page";
import { MSG_NO_DUE_DATE, MSG_NO_TASKS, MSG_UNAVAILABLE } from "@/lib/tasks/model";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const TASKS = [
  { id: "11111111-1111-4111-8111-111111111111", title: "First task", due_date: "2027-01-15" },
  { id: "22222222-2222-4222-8222-222222222222", title: "Second task", due_date: null },
  { id: "33333333-3333-4333-8333-333333333333", title: "Third task", due_date: "2026-12-31" },
];

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  fetchMock = vi.fn(async () => json(200, TASKS));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.TASK_API_URL;
});

async function renderPage() {
  return render(await HomePage());
}

describe("AC-001.1 the start page lists the tasks of the Task API", () => {
  it("AC-001.1 shows every task in the API order with title and due date instead of the starter page", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "taskboard49-web" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Get started" })).not.toBeInTheDocument();

    const region = screen.getByRole("region", { name: "All tasks" });
    const rows = within(region).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("First task");
    expect(rows[0]).toHaveTextContent("2027-01-15");
    expect(rows[1]).toHaveTextContent("Second task");
    expect(rows[1]).toHaveTextContent(MSG_NO_DUE_DATE);
    expect(rows[2]).toHaveTextContent("Third task");
    expect(rows[2]).toHaveTextContent("2026-12-31");
    expect(within(region).queryByText(MSG_NO_TASKS)).not.toBeInTheDocument();
  });

  it("AC-001.1 reads GET {TASK_API_URL}/tasks", async () => {
    await renderPage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://task-api.test/tasks");
  });

  it("AC-001.1 shows 'No tasks yet' when the API answers []", async () => {
    fetchMock.mockResolvedValue(json(200, []));
    await renderPage();
    const region = screen.getByRole("region", { name: "All tasks" });
    expect(within(region).getByText("No tasks yet")).toBeInTheDocument();
    expect(within(region).queryAllByRole("listitem")).toHaveLength(0);
  });
});

describe("AC-001.5 the page loads when the Task API is unavailable", () => {
  const unavailable = async () => {
    const region = screen.getByRole("region", { name: "All tasks" });
    expect(within(region).getByText(MSG_UNAVAILABLE)).toBeInTheDocument();
    expect(within(region).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(region).queryByText(MSG_NO_TASKS)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
  };

  it.each([
    ["503", () => json(503, { detail: "database unavailable" })],
    ["500", () => json(500, { detail: "boom" })],
    ["404", () => json(404, { detail: "nope" })],
    ["201 on a GET", () => json(201, TASKS)],
    ["200 with a non-array body", () => json(200, { tasks: TASKS })],
    ["200 with an invalid task in the array", () => json(200, [...TASKS, { id: 5, title: null }])],
    ["200 with a bad due date", () => json(200, [{ id: "a", title: "x", due_date: "15.01.2027" }])],
    ["200 with a body that is not JSON", () => new Response("<html>", { status: 200 })],
  ])("AC-001.5 shows the unavailable text on %s", async (_name, make) => {
    fetchMock.mockImplementation(async () => make());
    await renderPage();
    await unavailable();
  });

  it("AC-001.5 shows the unavailable text on a refused connection and does not retry", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await renderPage();
    await unavailable();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("AC-001.5 shows the unavailable text on a timeout and limits the call to 5 seconds", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
    await renderPage();
    await unavailable();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
  });

  it("AC-001.5 shows the unavailable text, and does not throw, when TASK_API_URL is unset", async () => {
    delete process.env.TASK_API_URL;
    await renderPage();
    await unavailable();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("AC-001.7 every page load reads the Task API anew, from TASK_API_URL at runtime", () => {
  it("AC-001.7 is rendered dynamically and fetches with cache no-store", async () => {
    expect(pageModule.dynamic).toBe("force-dynamic");
    await renderPage();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.cache).toBe("no-store");
  });

  it("AC-001.7 lists a task added outside the web UI on the next load", async () => {
    fetchMock.mockResolvedValueOnce(json(200, TASKS.slice(0, 1)));
    const first = await renderPage();
    expect(screen.queryByText("Third task")).not.toBeInTheDocument();
    first.unmount();

    fetchMock.mockResolvedValueOnce(json(200, TASKS));
    await renderPage();
    expect(screen.getByText("Third task")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("AC-001.7 reads TASK_API_URL when the call is made, strips one trailing slash", async () => {
    process.env.TASK_API_URL = "http://other-api.test/";
    await renderPage();
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://other-api.test/tasks");
  });

  it("AC-001.7 never sends the API address to the browser", async () => {
    const { container } = await renderPage();
    expect(container.innerHTML).not.toContain("task-api.test");
    expect(container.querySelector("input[name='api_url'], input[name='task_api_url']")).toBeNull();
  });
});
