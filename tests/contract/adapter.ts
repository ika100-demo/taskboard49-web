// Project-owned: wire this to your form so the contract check (tests/contract.test.ts) can drive it (spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { expect } from "vitest";

import { CreateTaskForm } from "@/app/_components/create-task-form";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { interpretCreateResponse } from "@/lib/tasks/api";
import { toFormState, validateTask } from "@/lib/tasks/model";

const ERROR_PREFIX = "Error: ";

function textOf(selector: string): string | undefined {
  const el = document.querySelector(selector);
  if (!el) return undefined;
  const text = (el.textContent ?? "").trim();
  return text.startsWith(ERROR_PREFIX) ? text.slice(ERROR_PREFIX.length) : text;
}

export const adapter: ContractAdapter = {
  // A valid request body per endpoint; add the fields your form always sends.
  base: () => ({ title: "Buy milk", due_date: null }),
  // Call your front end's own validation and return its messages by field.
  validate: (_endpoint, body) => validateTask(body) as FieldErrors,
  // Render the form (Testing Library), answer its submit with `response`, return what is shown.
  showResponse: async (_endpoint, response) => {
    let settled = false;
    const action = async () => {
      const state = toFormState(interpretCreateResponse(response.status, response.body));
      settled = true;
      return state;
    };
    render(createElement(CreateTaskForm, { action }));
    try {
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => expect(settled).toBe(true));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Add task" })).not.toBeDisabled(),
      );
      const fields: FieldErrors = {};
      const title = textOf("#task-title-error");
      if (title !== undefined) fields.title = title;
      const due = textOf("#task-due-date-error");
      if (due !== undefined) fields.due_date = due;
      return { fields, form: textOf("#task-form-alert") };
    } finally {
      cleanup();
    }
  },
};
