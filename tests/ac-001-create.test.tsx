import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import HomePage from "@/app/page";
import { CreateTaskForm } from "@/app/_components/create-task-form";
import {
  MSG_DUE_DATE,
  MSG_TITLE,
  MSG_UNAVAILABLE,
  type CreateTaskAction,
  type FormState,
} from "@/lib/tasks/model";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const CREATED = { id: "44444444-4444-4444-8444-444444444444", title: "Buy milk", due_date: "2027-01-15" };

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  fetchMock = vi.fn(async () => json(201, CREATED));
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(revalidatePath).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.TASK_API_URL;
});

function formData(title: string, dueDate = "") {
  const fd = new FormData();
  fd.set("title", title);
  fd.set("due_date", dueDate);
  return fd;
}

const IDLE: FormState = { status: "idle" };

function renderForm(state: FormState | (() => FormState) = IDLE) {
  const action = vi.fn<CreateTaskAction>(async () => (typeof state === "function" ? state() : state));
  render(<CreateTaskForm action={action} />);
  return action;
}

function fill(title: string, dueDate = "") {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: dueDate } });
}

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add task" }));

describe("AC-001.2 creating a task through the form", () => {
  it("AC-001.2 the server action sends POST {TASK_API_URL}/tasks with the title and due date", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [unknown, RequestInit];
    expect(String(url)).toBe("http://task-api.test/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    expect(state).toEqual({ status: "created", task: CREATED });
  });

  it("AC-001.2 an empty date field sends due_date null; the title is sent trimmed", async () => {
    fetchMock.mockResolvedValue(json(201, { ...CREATED, due_date: null }));
    const state = await createTaskAction(IDLE, formData("  Buy milk  ", ""));
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
    expect(state.status).toBe("created");
  });

  it("AC-001.2 revalidates the start page after a 201, so the task appears without a reload", async () => {
    await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  it("AC-001.2 the form hands the entered values to the action and empties itself on created", async () => {
    const action = renderForm({ status: "created", task: CREATED });
    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const fd = action.mock.calls[0][1];
    expect(fd.get("title")).toBe("Buy milk");
    expect(fd.get("due_date")).toBe("2027-01-15");

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue(""));
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
    expect(await screen.findByRole("status")).toHaveTextContent("Task added.");
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveFocus());
  });

  it("AC-001.2 a submit with an empty date field hands an empty date to the action", async () => {
    const action = renderForm({ status: "created", task: { ...CREATED, due_date: null } });
    fill("Buy milk", "");
    submit();
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0][1].get("due_date") ?? "").toBe("");
  });
});

describe("AC-001.3 an invalid title is refused without a request", () => {
  const LONG = "x".repeat(201);

  it.each([
    ["empty", ""],
    ["only whitespace", "   \t "],
    ["longer than 200 characters", LONG],
    ["longer than 200 characters after trimming", ` ${LONG} `],
  ])("AC-001.3 the form shows an error at the title for a title that is %s", async (_n, title) => {
    const action = renderForm();
    fill(title, "2027-01-15");
    submit();

    const input = screen.getByLabelText("Title");
    await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"));
    expect(input).toHaveAccessibleDescription(expect.stringContaining(MSG_TITLE));
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue(title);
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-01-15");
    expect(action).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.3 a title of exactly 200 characters after trimming is accepted", async () => {
    const action = renderForm({ status: "created", task: CREATED });
    fill(` ${"x".repeat(200)} `);
    submit();
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["empty", ""],
    ["only whitespace", "  "],
    ["too long", "y".repeat(201)],
  ])("AC-001.3 the server action sends no request for a title that is %s", async (_n, title) => {
    const state = await createTaskAction(IDLE, formData(title, "2027-01-15"));
    expect(state).toEqual({ status: "invalid", fields: { title: MSG_TITLE } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("AC-001.4 a 422 of the Task API shows an error at the named field", () => {
  const detail = (field: string) => ({
    detail: [{ type: "value_error", loc: ["body", field], msg: "API wording", input: "x" }],
  });

  it("AC-001.4 the server action maps a due_date 422 to the fixed message at the due date", async () => {
    fetchMock.mockResolvedValue(json(422, detail("due_date")));
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-02-30"));
    expect(state).toEqual({ status: "invalid", fields: { due_date: MSG_DUE_DATE } });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["due_date", "due_date", MSG_DUE_DATE],
    ["title", "title", MSG_TITLE],
  ])("AC-001.4 the server action maps a dotted-string loc '%s' to the field", async (_n, loc, message) => {
    fetchMock.mockResolvedValue(
      json(422, { detail: [{ type: "value_error", loc, msg: "API wording" }] }),
    );
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(state).toEqual({ status: "invalid", fields: { [loc]: message } });
  });

  it.each([
    ["due_date", MSG_DUE_DATE],
    ["title", MSG_TITLE],
  ])("AC-001.4 the server action maps a loc ending in %s under another prefix", async (field, message) => {
    fetchMock.mockResolvedValue(
      json(422, { detail: [{ type: "value_error", loc: ["query", "x", field], msg: "m" }] }),
    );
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(state).toEqual({ status: "invalid", fields: { [field]: message } });
  });

  it("AC-001.4 the server action maps a title 422 to the fixed message at the title", async () => {
    fetchMock.mockResolvedValue(json(422, detail("title")));
    const state = await createTaskAction(IDLE, formData("Buy milk"));
    expect(state).toEqual({ status: "invalid", fields: { title: MSG_TITLE } });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("AC-001.4 the form shows the message at the due date, keeps the values and adds no status", async () => {
    renderForm({ status: "invalid", fields: { due_date: MSG_DUE_DATE } });
    fill("Buy milk", "2027-02-28");
    submit();

    const date = screen.getByLabelText("Due date (optional)");
    await waitFor(() => expect(date).toHaveAttribute("aria-invalid", "true"));
    expect(date).toHaveAccessibleDescription(expect.stringContaining(MSG_DUE_DATE));
    await waitFor(() => expect(date).toHaveFocus());
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Title")).not.toHaveAttribute("aria-invalid", "true");
    expect(date).toHaveValue("2027-02-28");
    expect(screen.getByRole("status")).not.toHaveTextContent("Task added.");
  });

  it("AC-001.4 the form shows the message at the title for a title 422", async () => {
    renderForm({ status: "invalid", fields: { title: MSG_TITLE } });
    fill("Buy milk", "2027-01-15");
    submit();
    const input = screen.getByLabelText("Title");
    await waitFor(() => expect(input).toHaveAccessibleDescription(expect.stringContaining(MSG_TITLE)));
    expect(input).toHaveValue("Buy milk");
  });
});

describe("AC-001.6 an unavailable Task API on submit", () => {
  it.each([
    ["503", () => json(503, { detail: "database unavailable" })],
    ["500", () => json(500, { detail: "boom" })],
    ["502", () => json(502, "bad gateway")],
    ["404", () => json(404, { detail: "nope" })],
    ["200 instead of 201", () => json(200, CREATED)],
    ["201 with an invalid task", () => json(201, { id: 1 })],
    ["201 with a body that is not JSON", () => new Response("<html>", { status: 201 })],
    ["422 naming neither field", () => json(422, { detail: [{ type: "x", loc: ["body"], msg: "m" }] })],
    ["422 with another body", () => json(422, { error: "?" })],
  ])("AC-001.6 the server action answers unavailable and revalidates nothing on %s", async (_n, make) => {
    fetchMock.mockImplementation(async () => make());
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(state).toEqual({ status: "unavailable" });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a refused connection", new TypeError("fetch failed")],
    ["a timeout", new DOMException("The operation timed out.", "TimeoutError")],
  ])("AC-001.6 the server action answers unavailable on %s, without retry", async (_n, error) => {
    fetchMock.mockRejectedValue(error);
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(state).toEqual({ status: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("AC-001.6 the server action answers unavailable when TASK_API_URL is unset", async () => {
    delete process.env.TASK_API_URL;
    const state = await createTaskAction(IDLE, formData("Buy milk"));
    expect(state).toEqual({ status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.6 the form shows the unavailable text above the form, keeps the values and lists no task", async () => {
    renderForm({ status: "unavailable" });
    fill("Buy milk", "2027-01-15");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(MSG_UNAVAILABLE);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-01-15");
    expect(screen.getByRole("status")).not.toHaveTextContent("Task added.");
  });

  it("AC-001.6 after an unavailable submit the start page lists no new task", async () => {
    fetchMock.mockImplementation(async (_url: unknown, init?: RequestInit) =>
      init?.method === "POST" ? json(503, { detail: "database unavailable" }) : json(200, []),
    );
    const state = await createTaskAction(IDLE, formData("Buy milk", "2027-01-15"));
    expect(state).toEqual({ status: "unavailable" });

    render(await HomePage());
    expect(screen.queryByText("Buy milk")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});
