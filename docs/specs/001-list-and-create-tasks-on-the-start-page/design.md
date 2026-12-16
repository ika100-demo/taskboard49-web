# Design — 001 List and create tasks on the start page

## Decisions

- The Task API is called only on the server. The list is read in the async Server Component `app/page.tsx`. Create goes through one Server Action, `createTaskAction` in `app/actions.ts`. The browser never learns `TASK_API_URL`, and no CORS setup is needed (AC-001.7, spec "Notes for this repo").
- After a `201` the action calls `revalidatePath("/")`. Next.js then returns the freshly rendered page, with a new `GET /tasks`, in the same round trip as the action result. The new task appears without a page reload. A list that showed "No tasks yet" or the unavailable message before is replaced by the list read after the create (AC-001.2, UX F2.6). No client-side copy of the list is kept, so it cannot drift from the API.
- `app/page.tsx` sets `export const dynamic = "force-dynamic"`, and every Task API `fetch` uses `cache: "no-store"`. Each page load reads `GET /tasks` again (AC-001.7).
- `TASK_API_URL` is read from `process.env` when each call is made, not when a module loads and not at build time. One trailing `/` is stripped. If it is unset or empty, the call counts as unavailable and logs an error. It does not throw, so the page still loads (AC-001.5, AC-001.7).
- Every call has a timeout of `AbortSignal.timeout(5000)` and is never retried (AC-001.5, AC-001.6).
- The response is checked before it is used. `GET /tasks` must return `200` with an array of tasks: `id` a string, `title` a string, `due_date` either `YYYY-MM-DD` or `null`. Anything else is treated as unavailable, and no partial list is shown. `POST /tasks` with `201` must return one valid task, or it is treated as unavailable (AC-001.5, AC-001.6).
- The form is a client component with controlled inputs. It does not use React 19's automatic form reset, which would clear the entered values after an error. Its `onSubmit` handler calls `preventDefault()` and runs `validateTask` from `lib/tasks/model.ts`. Only a valid form dispatches the action, inside `startTransition` and through `useActionState` (AC-001.3). The action runs `validateTask` again before it sends anything. That keeps the "no request on an invalid title" guarantee on the server too.
- The form gets its action as a prop (`action: CreateTaskAction`), and the page passes `createTaskAction`. Tests and `tests/contract/adapter.ts` render the form with a fake action, so they need no Next.js runtime.
- Error messages are fixed, per the contract's `shown: fixed`. The API's `msg` is never shown.
- The starter content goes away: the hero, "What's included", "Get started", `app/_components/feature-card.tsx` and `app/_components/icons.tsx`. Its now-unused CSS rules stay in `app/globals.css`. Removing them is cosmetic, and that file belongs to the style task.
- No new dependency and no ADR. Everything here is local to this feature.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/model.ts` | types, fixed messages, `trimTitle`, `validateTask`, `fieldErrorsFrom422`, `toFormState`. Pure code with no `process.env`, safe to import on the client | new |
| `lib/tasks/api.ts` | server-only Task API client: `listTasks`, `createTask`, plus the pure interpreters `interpretListResponse` and `interpretCreateResponse`. Client components never import it | new |
| `app/actions.ts` | `"use server"`: `createTaskAction` | new |
| `app/_components/task-list.tsx` | Server Component that renders a `ListResult` | new |
| `app/_components/create-task-form.tsx` | `"use client"` form: pending state, field errors, focus | new |
| `app/page.tsx` | start page: heading, form section, list section | changed (starter content replaced) |
| `app/globals.css` | form-field, error, alert, visually-hidden and task-row styles | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `CreateTaskForm` | changed |
| `docs/env-vars.md` | documents `TASK_API_URL` | changed |
| `app/_components/feature-card.tsx`, `app/_components/icons.tsx` | starter-only | deleted |

## Contract

### Upstream (binding, from the system plan)

`GET {TASK_API_URL}/tasks` and `POST {TASK_API_URL}/tasks`, as the spec's "System context" describes them. The request body the web UI sends is always exactly `{"title": <trimmed title>, "due_date": <date field value> | null}`, with `Content-Type: application/json` (AC-001.2).

### Module interfaces (what acceptance tests import)

```ts
// lib/tasks/model.ts
export type Task = { id: string; title: string; due_date: string | null };
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }   // non-empty
  | { kind: "unavailable" };
export type FormState =
  | { status: "idle" }
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: FieldErrors }
  | { status: "unavailable" };
export type CreateTaskAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export const TITLE_MAX = 200;
export const MSG_TITLE = "Enter a title of 1 to 200 characters.";
export const MSG_DUE_DATE = "Enter a valid date.";
export const MSG_UNAVAILABLE = "Tasks are unavailable right now. Please try again.";
export const MSG_NO_TASKS = "No tasks yet";
export const MSG_NO_DUE_DATE = "No due date";
export const MSG_ADDED = "Task added.";

export function trimTitle(raw: unknown): string;   // non-string -> ""
/** {} when valid. A missing or non-string title, or a trimmed length outside 1..200, gives { title: MSG_TITLE }. due_date is never checked here (the API alone checks it). */
export function validateTask(body: Record<string, unknown>): FieldErrors;
/** Maps a 422 body {detail: [{loc, ...}]} to fixed messages by the last part of loc
 *  (loc may be an array like ["body","title"] or a dotted string like "title").
 *  Returns null when no entry names title or due_date, or when the body has another shape. */
export function fieldErrorsFrom422(body: unknown): FieldErrors | null;
export function toFormState(result: CreateResult): FormState;

// lib/tasks/api.ts  (server only)
export const TASK_API_TIMEOUT_MS = 5000;
export function interpretListResponse(status: number, body: unknown): ListResult;
export function interpretCreateResponse(status: number, body: unknown): CreateResult;
export async function listTasks(): Promise<ListResult>;   // never throws
export async function createTask(input: { title: string; due_date: string | null }): Promise<CreateResult>; // never throws

// app/actions.ts
"use server";
export async function createTaskAction(prev: FormState, formData: FormData): Promise<FormState>;

// app/_components/task-list.tsx
export function TaskList({ result }: { result: ListResult }): JSX.Element;

// app/_components/create-task-form.tsx
"use client";
export function CreateTaskForm({ action }: { action: CreateTaskAction }): JSX.Element;

// app/page.tsx
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>;
```

How each response is read (`interpretCreateResponse`). The list (`interpretListResponse`) follows the same rules: only `200` with a valid array gives `ok: true`, everything else gives `ok: false`.

| Upstream answer | `CreateResult` | Shown |
|---|---|---|
| `201` with a valid task | `created` | task in list (after revalidation), form emptied, "Task added." |
| `422` and `fieldErrorsFrom422` not null | `invalid` | fixed message at `title` and/or `due_date` |
| `422` naming neither field, any other status, invalid body, refused connection, timeout, `TASK_API_URL` unset | `unavailable` | `MSG_UNAVAILABLE` above the form |

`createTaskAction` reads `formData.get("title")` and `formData.get("due_date")`. An empty or missing date becomes `null`. It runs `validateTask` first, and an invalid title returns `{status: "invalid", fields}` with no fetch. Otherwise it calls `createTask` with the trimmed title. On `created` it calls `revalidatePath("/")`. It returns `toFormState(result)`.

### DOM contract (what tests query)

| Element | Selector |
|---|---|
| main landmark | `<main id="main-content">`, one `h1` "Tasks" |
| sections | `region` named "New task" and `region` named "All tasks" (`aria-labelledby` pointing to their `h2`) |
| title input | `<input id="task-title" name="title">`, label "Title", no `required`/`maxLength`; form has `noValidate` |
| due date input | `<input id="task-due-date" name="due_date" type="date">`, label "Due date (optional)" |
| field errors | `<p id="task-title-error">` / `<p id="task-due-date-error">`, rendered only while set. Text is the visually hidden "Error: " followed by the message. Linked through `aria-describedby`, with `aria-invalid="true"` on the input |
| submit | `<button type="submit">`, accessible name "Add task" in every state. Visible text "Adding…" and `disabled` while pending |
| submit-level alert | `<div id="task-form-alert" role="alert" tabIndex={-1}>` with `MSG_UNAVAILABLE`, rendered only after an unavailable submit |
| status | `<p id="task-form-status" role="status">` always present. Text "Task added." after `created`, empty otherwise |
| list | inside "All tasks": a `<ul>` of `<li>` in API order. Each row has the title and `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>`, or the plain text "No due date". If the API returns `[]`: `<p>` "No tasks yet". If unavailable: `<p>` `MSG_UNAVAILABLE` (no `role="alert"`) |

Form behaviour. Each submit clears all messages first. Only the result of the latest submit is shown. A client-side title error focuses `#task-title`. `invalid` focuses the first field with an error (title before due date). `unavailable` focuses `#task-form-alert`. `created` empties both fields and focuses `#task-title`. Focus moves in an effect, so tests must await them.

### Testing seams

- Unit and acceptance tests set `process.env.TASK_API_URL` and stub `globalThis.fetch` (`vi.stubGlobal`). Tests that import `app/actions.ts` or `app/page.tsx` mock `next/cache` (`vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))`).
- The page is rendered with `render(await HomePage())`.
- With a real Task API, "appears without a page reload" can only be shown end to end: the dev smoke test (AC-001.8) and an e2e run with `TASK_API_URL` set. In Vitest it is shown by `revalidatePath("/")` being called after a `201`, and never after any other result.
- Name acceptance test files `tests/ac-001-*.test.ts[x]`, so they do not collide with the unit test files the plan assigns to coders (`tests/page.test.tsx` and others).

## Data

None in this repo. Tasks live in the Task API.

## Configuration

`TASK_API_URL` (required at runtime, no default, server only, never `NEXT_PUBLIC_`). In the cluster the gitops part of the system plan sets it to `http://taskboard49-api`. It is documented in `docs/env-vars.md`. `/api/ready` and `/api/health` stay unchanged and never call the Task API.
