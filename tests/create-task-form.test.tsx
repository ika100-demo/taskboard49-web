import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CreateTaskForm } from "@/app/_components/create-task-form";
import {
  MSG_DUE_DATE,
  MSG_TITLE,
  MSG_UNAVAILABLE,
  type CreateTaskAction,
  type FormState,
} from "@/lib/tasks/model";

const TASK = { id: "1", title: "Buy milk", due_date: null };

function setup(result: FormState | Promise<FormState>) {
  const action = vi.fn<CreateTaskAction>(async () => result);
  render(<CreateTaskForm action={action} />);
  return action;
}

const title = () => screen.getByLabelText("Title");
const due = () => screen.getByLabelText("Due date (optional)");
const fill = (t: string, d = "") => {
  fireEvent.change(title(), { target: { value: t } });
  fireEvent.change(due(), { target: { value: d } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add task" }));

describe("CreateTaskForm", () => {
  it.each([["empty", ""], ["whitespace", "   "], ["201 chars", "x".repeat(201)]])(
    "client error for %s title sends nothing and focuses the title",
    async (_n, value) => {
      const action = setup({ status: "idle" });
      fill(value, "2027-01-15");
      submit();
      await waitFor(() => expect(title()).toHaveAttribute("aria-invalid", "true"));
      expect(title()).toHaveAccessibleDescription(expect.stringContaining(MSG_TITLE));
      expect(document.getElementById("task-title-error")).toHaveTextContent(`Error: ${MSG_TITLE}`);
      await waitFor(() => expect(title()).toHaveFocus());
      expect(title()).toHaveValue(value);
      expect(due()).toHaveValue("2027-01-15");
      expect(action).not.toHaveBeenCalled();
    },
  );

  it("invalid at the due date focuses it and keeps values", async () => {
    setup({ status: "invalid", fields: { due_date: MSG_DUE_DATE } });
    fill("Buy milk", "2027-02-30");
    submit();
    await waitFor(() => expect(due()).toHaveAttribute("aria-invalid", "true"));
    await waitFor(() => expect(due()).toHaveFocus());
    expect(title()).toHaveValue("Buy milk");
    expect(title()).not.toHaveAttribute("aria-invalid");
  });

  it("invalid at both fields focuses the title first", async () => {
    setup({ status: "invalid", fields: { title: MSG_TITLE, due_date: MSG_DUE_DATE } });
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(title()).toHaveFocus());
    expect(due()).toHaveAttribute("aria-invalid", "true");
  });

  it("unavailable shows and focuses the alert and keeps values", async () => {
    setup({ status: "unavailable" });
    fill("Buy milk", "2027-01-15");
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(MSG_UNAVAILABLE);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(title()).toHaveValue("Buy milk");
    expect(due()).toHaveValue("2027-01-15");
  });

  it("created empties the fields, announces and focuses the title", async () => {
    const action = setup({ status: "created", task: TASK });
    fill("Buy milk", "2027-01-15");
    submit();
    expect(await screen.findByText("Task added.")).toBeInTheDocument();
    expect(action.mock.calls[0][1].get("due_date")).toBe("2027-01-15");
    expect(title()).toHaveValue("");
    expect(due()).toHaveValue("");
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it("a client error after an unavailable submit hides the alert", async () => {
    setup({ status: "unavailable" });
    fill("Buy milk");
    submit();
    await screen.findByRole("alert");
    fill("");
    submit();
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(title()).toHaveAttribute("aria-invalid", "true");
  });

  it("is disabled and reads Adding… while pending", async () => {
    let release: (s: FormState) => void = () => {};
    setup(new Promise<FormState>((r) => (release = r)));
    fill("Buy milk");
    submit();
    const button = await screen.findByRole("button", { name: "Add task" });
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveTextContent("Adding…");
    release({ status: "idle" });
    await waitFor(() => expect(button).toBeEnabled());
  });
});
