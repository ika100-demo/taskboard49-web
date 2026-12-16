import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TASK_API_TIMEOUT_MS,
  createTask,
  interpretCreateResponse,
  interpretListResponse,
  listTasks,
} from "@/lib/tasks/api";

const task = { id: "1", title: "Buy milk", due_date: "2027-01-15" };

function reply(status: number, body: unknown, raw = false): Response {
  return new Response(raw ? (body as string) : JSON.stringify(body), { status });
}

describe("tasks api", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    process.env.TASK_API_URL = "http://api.test/";
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.TASK_API_URL;
  });

  it("lists tasks and calls the exact URL without cache", async () => {
    fetchMock.mockResolvedValue(reply(200, [task, { id: "2", title: "x", due_date: null }]));
    const r = await listTasks();
    expect(r).toEqual({ ok: true, tasks: [task, { id: "2", title: "x", due_date: null }] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/tasks");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(TASK_API_TIMEOUT_MS).toBe(5000);
  });

  it("lists an empty array", async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it.each([503, 500, 404])("list status %i is unavailable", async (s) => {
    fetchMock.mockResolvedValue(reply(s, { detail: "x" }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("malformed task is unavailable", async () => {
    fetchMock.mockResolvedValue(reply(200, [{ id: 1, title: "x", due_date: null }]));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValue(reply(200, [{ id: "1", title: "x", due_date: "15.01.2027" }]));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("non-JSON body is unavailable", async () => {
    fetchMock.mockResolvedValue(reply(200, "<html>", true));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("rejected fetch and abort never throw", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await listTasks()).toEqual({ ok: false });
    expect(await createTask({ title: "a", due_date: null })).toEqual({ kind: "unavailable" });
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("unset or empty URL is unavailable without fetching", async () => {
    delete process.env.TASK_API_URL;
    expect(await listTasks()).toEqual({ ok: false });
    process.env.TASK_API_URL = "";
    expect(await createTask({ title: "a", due_date: null })).toEqual({ kind: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates with exact POST URL and body", async () => {
    fetchMock.mockResolvedValue(reply(201, task));
    const r = await createTask({ title: "Buy milk", due_date: "2027-01-15" });
    expect(r).toEqual({ kind: "created", task });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"title":"Buy milk","due_date":"2027-01-15"}');
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
  });

  it("sends null due_date", async () => {
    fetchMock.mockResolvedValue(reply(201, { ...task, due_date: null }));
    await createTask({ title: "Buy milk", due_date: null });
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].body).toBe(
      '{"title":"Buy milk","due_date":null}',
    );
  });

  it("maps 422 to field errors, or unavailable when neither field", async () => {
    const d = (field: string) => ({ detail: [{ type: "x", loc: ["body", field], msg: "bad" }] });
    fetchMock.mockResolvedValue(reply(422, d("title")));
    expect(await createTask({ title: "a", due_date: null })).toMatchObject({
      kind: "invalid",
      fields: { title: expect.any(String) },
    });
    fetchMock.mockResolvedValue(reply(422, d("due_date")));
    expect(await createTask({ title: "a", due_date: "x" })).toMatchObject({
      kind: "invalid",
      fields: { due_date: expect.any(String) },
    });
    fetchMock.mockResolvedValue(reply(422, d("other")));
    expect(await createTask({ title: "a", due_date: null })).toEqual({ kind: "unavailable" });
  });

  it("interpreters handle other statuses", () => {
    expect(interpretCreateResponse(503, { detail: "x" })).toEqual({ kind: "unavailable" });
    expect(interpretCreateResponse(201, { id: 1 })).toEqual({ kind: "unavailable" });
    expect(interpretListResponse(200, {})).toEqual({ ok: false });
  });
});
