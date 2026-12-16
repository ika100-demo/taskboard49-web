import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { createTaskAction } from "@/app/actions";

const idle = { status: "idle" } as const;

function form(title: string, due: string): FormData {
  const fd = new FormData();
  fd.set("title", title);
  fd.set("due_date", due);
  return fd;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("createTaskAction", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    process.env.TASK_API_URL = "http://api.test";
    fetchMock.mockReset();
    vi.mocked(revalidatePath).mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts title and date and revalidates after created", async () => {
    const task = { id: "1", title: "Buy milk", due_date: "2027-01-15" };
    fetchMock.mockResolvedValue(json(201, task));
    const state = await createTaskAction(idle, form("  Buy milk ", "2027-01-15"));
    expect(state).toEqual({ status: "created", task });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      title: "Buy milk",
      due_date: "2027-01-15",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  it("sends null for an empty date", async () => {
    fetchMock.mockResolvedValue(
      json(201, { id: "2", title: "Buy milk", due_date: null }),
    );
    await createTaskAction(idle, form("Buy milk", ""));
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe('{"title":"Buy milk","due_date":null}');
  });

  it("does not call the API for an invalid title", async () => {
    for (const t of ["", "   ", "x".repeat(201)]) {
      const state = await createTaskAction(idle, form(t, ""));
      expect(state.status).toBe("invalid");
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("maps a 422 on due_date to a field error without revalidating", async () => {
    fetchMock.mockResolvedValue(
      json(422, { detail: [{ loc: ["body", "due_date"], msg: "bad" }] }),
    );
    const state = await createTaskAction(idle, form("Buy milk", "2027-13-45"));
    expect(state.status).toBe("invalid");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns unavailable for a 503", async () => {
    fetchMock.mockResolvedValue(json(503, {}));
    const state = await createTaskAction(idle, form("Buy milk", ""));
    expect(state).toEqual({ status: "unavailable" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
