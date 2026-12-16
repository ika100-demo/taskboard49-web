export type Task = { id: string; title: string; due_date: string | null };
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }
  | { kind: "unavailable" };
export type FormState =
  | { status: "idle" }
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: FieldErrors }
  | { status: "unavailable" };
export type CreateTaskAction = (
  prev: FormState,
  formData: FormData,
) => Promise<FormState>;

export const TITLE_MAX = 200;
export const MSG_TITLE = "Enter a title of 1 to 200 characters.";
export const MSG_DUE_DATE = "Enter a valid date.";
export const MSG_UNAVAILABLE = "Tasks are unavailable right now. Please try again.";
export const MSG_NO_TASKS = "No tasks yet";
export const MSG_NO_DUE_DATE = "No due date";
export const MSG_ADDED = "Task added.";

export function trimTitle(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

export function validateTask(body: Record<string, unknown>): FieldErrors {
  const title = trimTitle(body.title);
  if (title.length < 1 || title.length > TITLE_MAX) {
    return { title: MSG_TITLE };
  }
  return {};
}

function lastPart(loc: unknown): string | null {
  if (Array.isArray(loc)) {
    const last: unknown = loc[loc.length - 1];
    return typeof last === "string" ? last : null;
  }
  if (typeof loc === "string") {
    const parts = loc.split(".");
    return parts[parts.length - 1];
  }
  return null;
}

export function fieldErrorsFrom422(body: unknown): FieldErrors | null {
  if (typeof body !== "object" || body === null) return null;
  const detail: unknown = (body as { detail?: unknown }).detail;
  if (!Array.isArray(detail)) return null;
  const fields: FieldErrors = {};
  for (const entry of detail as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const name = lastPart((entry as { loc?: unknown }).loc);
    if (name === "title") fields.title = MSG_TITLE;
    else if (name === "due_date") fields.due_date = MSG_DUE_DATE;
  }
  return Object.keys(fields).length > 0 ? fields : null;
}

export function toFormState(result: CreateResult): FormState {
  switch (result.kind) {
    case "created":
      return { status: "created", task: result.task };
    case "invalid":
      return { status: "invalid", fields: result.fields };
    case "unavailable":
      return { status: "unavailable" };
  }
}
