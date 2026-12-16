import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TaskList } from "@/app/_components/task-list";
import { MSG_NO_DUE_DATE, MSG_NO_TASKS, MSG_UNAVAILABLE } from "@/lib/tasks/model";

describe("TaskList", () => {
  it("renders rows in input order with time element or no-due-date text", () => {
    const { container } = render(
      <TaskList
        result={{
          ok: true,
          tasks: [
            { id: "1", title: "B first", due_date: "2027-01-15" },
            { id: "2", title: "A second", due_date: null },
          ],
        }}
      />,
    );
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("B first");
    expect(rows[1]).toHaveTextContent("A second");
    const time = container.querySelector("time");
    expect(time).toHaveAttribute("datetime", "2027-01-15");
    expect(time).toHaveTextContent("2027-01-15");
    expect(rows[1]).toHaveTextContent(MSG_NO_DUE_DATE);
    expect(rows[1].querySelector("time")).toBeNull();
  });

  it("renders the empty text for no tasks", () => {
    render(<TaskList result={{ ok: true, tasks: [] }} />);
    expect(screen.getByText(MSG_NO_TASKS)).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("renders the unavailable text without an alert role", () => {
    render(<TaskList result={{ ok: false }} />);
    expect(screen.getByText(MSG_UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
