---
spec_id: 001-list-and-create-tasks-on-the-start-page
shape: web-nextjs
spec_hash: 273e934f574a
summary: Start page lists tasks from the Task API (server-side) and creates them through a Server Action with fixed field and unavailable messages
tasks:
  - id: t1
    title: Add the task model, validation and 422 mapping
    files: [lib/tasks/model.ts, tests/tasks-model.test.ts]
    covers: [AC-001.3, AC-001.4]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Document TASK_API_URL
    files: [docs/env-vars.md]
    covers: [AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t3
    title: Add the server-side Task API client
    files: [lib/tasks/api.ts, tests/tasks-api.test.ts]
    covers: [AC-001.1, AC-001.2, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t4
    title: Add the TaskList component and the form and list styles
    files: [app/_components/task-list.tsx, app/globals.css, tests/task-list.test.tsx]
    covers: [AC-001.1, AC-001.5]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t5
    title: Add the CreateTaskForm client component
    files: [app/_components/create-task-form.tsx, tests/create-task-form.test.tsx]
    covers: [AC-001.2, AC-001.3, AC-001.4, AC-001.6]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t6
    title: Add the createTaskAction Server Action
    files: [app/actions.ts, tests/actions.test.ts]
    covers: [AC-001.2, AC-001.3, AC-001.4, AC-001.6, AC-001.8]
    parallel_safe: true
    depends_on: [t3]
    done: true
  - id: t7
    title: Wire the contract check adapter to the form
    files: [tests/contract/adapter.ts]
    covers: [AC-001.3, AC-001.4, AC-001.6]
    parallel_safe: true
    depends_on: [t3, t5]
    done: true
  - id: t8
    title: Replace the starter page with the task page
    files: [app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.5, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: [t3, t4, t5, t6]
    done: true
---

# Plan — 001 List and create tasks on the start page

The binding interfaces, the DOM contract and the response mapping are in [design.md](design.md). The layout and the states follow [ux.md](ux.md).

Levels: t1, t2, then t3, t4, t5, then t6, t7, then t8.

## t1 — Add the task model, validation and 422 mapping

**Files:** lib/tasks/model.ts, tests/tasks-model.test.ts
**Covers:** AC-001.3, AC-001.4
**Goal:** create one pure module that the client and the server both import. It holds the types, the fixed messages, title validation, the 422-to-field mapping and the mapping from a result to the form state.

**Implementation notes:**
- Export exactly what design.md "Module interfaces" lists for `lib/tasks/model.ts`.
- Do not reference `process.env`, `fetch` or Next.js here, because client code imports this module.
- `validateTask` passes when the title is a string whose trimmed length is between 1 and 200. A missing title, a non-string title, an empty or whitespace-only title, and a trimmed length over 200 each give `{ title: MSG_TITLE }`. Never check `due_date`.
- `fieldErrorsFrom422` accepts `loc` as an array (it reads the last element) or as a string (it reads the last dotted part). It ignores entries for other fields and returns `null` when none match or when the body has another shape.
- `toFormState` maps `created`, `invalid` and `unavailable` one to one.

**Done when:** unit tests cover the boundary values (0, 1, 200 and 201 characters after trimming, whitespace-only, missing, a non-string title) and the `loc` forms (array, string, neither field, malformed body).

## t2 — Document TASK_API_URL

**Files:** docs/env-vars.md
**Covers:** AC-001.7
**Goal:** add a "Task API" section with `TASK_API_URL`: required, no default, server only and never `NEXT_PUBLIC_`, read when each request is made. The cluster value is `http://taskboard49-api`, set by the gitops repo. When it is unset, the page shows the unavailable message.

**Done when:** the table row exists and contains no credentials.

## t3 — Add the server-side Task API client

**Files:** lib/tasks/api.ts, tests/tasks-api.test.ts
**Covers:** AC-001.1, AC-001.2, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** `listTasks` and `createTask` call the Task API with a 5-second timeout, no retry and no cache, and they never throw. Each returns the result types from design.md.

**Implementation notes:**
- Read `process.env.TASK_API_URL` on every call and strip one trailing `/`. When it is unset or empty, return unavailable and log `logger.error("TASK_API_URL is not set")`.
- Call `fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS) })`. A POST sends `JSON.stringify({ title, due_date })` with `Content-Type: application/json`.
- `interpretListResponse` and `interpretCreateResponse` are pure and follow the table in design.md. A JSON parse failure counts as an invalid body, which means unavailable.
- Catch network, abort and parse errors, then log them with `logger.warn("task api unavailable", { op, status | error })`. Never log titles.
- Do not import this module from any `"use client"` file.

**Done when:** unit tests with a stubbed `fetch` cover these cases: `200` with a list, `[]`, `503`, `500`, `404`, a malformed task, a non-JSON body, a rejected fetch, an abort, an unset URL, `201` with a task, `422` at `title`, at `due_date` and at neither field, and the exact POST URL and body.

## t4 — Add the TaskList component and the form and list styles

**Files:** app/_components/task-list.tsx, app/globals.css, tests/task-list.test.tsx
**Covers:** AC-001.1, AC-001.5
**Goal:** a Server Component that renders a `ListResult` according to design.md "DOM contract". It also adds every new style the page needs.

**Implementation notes:**
- `ok: true` with tasks renders a `<ul>` of `<li>` in input order: the title, then `<time dateTime>` or "No due date". With no tasks it renders `<p>` "No tasks yet". `ok: false` renders `<p>` with `MSG_UNAVAILABLE` (no role).
- CSS for the classes the form and the list use: `.field`, `.field-label`, `.field-input` (with an `[aria-invalid="true"]` state that has a thicker border), `.field-error`, `.form-alert`, `.form-status`, `.visually-hidden`, `.task-list` and `.task-row` (card surface without the hover lift, `overflow-wrap: anywhere`, the date right-aligned in `--muted`).
- The error colour needs 4.5:1 contrast in the light and the dark theme. Add a `--danger` token to both `:root` blocks.
- Leave the old hero, grid and steps rules in place.

**Done when:** the unit tests for all three states pass.

## t5 — Add the CreateTaskForm client component

**Files:** app/_components/create-task-form.tsx, tests/create-task-form.test.tsx
**Covers:** AC-001.2, AC-001.3, AC-001.4, AC-001.6
**Goal:** a `"use client"` form that follows design.md "DOM contract" and "Form behaviour", plus ux.md S1. It takes its action as a prop.

**Implementation notes:**
- Use controlled `title` and `dueDate` state, and `useActionState(action, { status: "idle" })`. Set `noValidate` on the form.
- `onSubmit`: call `preventDefault()`, clear the messages, run `validateTask({ title, due_date })`. If it finds an error, show the client error and send nothing. Otherwise build the `FormData` and call `startTransition(() => formAction(fd))`.
- Show only the outcome of the latest submit. When a client error follows an earlier `invalid` or `unavailable` state, the old state is hidden.
- `created`: empty both fields, set the status to "Task added." and focus the title. `invalid`: focus the first field with an error. `unavailable`: show the alert and focus it. Move focus in effects keyed on the state object.
- While pending, the button is disabled, shows the visible text "Adding…" and keeps `aria-label="Add task"`.
- Field errors: start the text with `<span class="visually-hidden">Error: </span>`, and set `aria-describedby` and `aria-invalid` on the input.
- Import only from `lib/tasks/model.ts`, never from `lib/tasks/api.ts`.

**Done when:** unit tests with a fake action cover these cases: a client error sends no action, a whitespace title, a 201-character title, `invalid` at each field, `unavailable` keeps the values, `created` empties the fields, the pending state, and every focus target. Assertions use `findBy` or `waitFor`.

## t6 — Add the createTaskAction Server Action

**Files:** app/actions.ts, tests/actions.test.ts
**Covers:** AC-001.2, AC-001.3, AC-001.4, AC-001.6, AC-001.8
**Goal:** `"use server"` `createTaskAction(prev, formData)` as design.md "Contract" describes.

**Implementation notes:**
- Read `title` and `due_date` from the `FormData`. An empty or missing date becomes `null`.
- When `validateTask` fails, return `{ status: "invalid", fields }` and do not call `createTask`.
- Call `createTask({ title: trimTitle(title), due_date })`. On `created`, call `revalidatePath("/")`.
- Return `toFormState(result)`. Export only this async function, because a `"use server"` file allows nothing else.

**Done when:** unit tests (mocking `next/cache` and `fetch`) show these points: the exact POST body for "Buy milk" with 2027-01-15 and with an empty date, no fetch for an invalid title, `revalidatePath("/")` called only after `created`, and `unavailable` for a `503`.

## t7 — Wire the contract check adapter to the form

**Files:** tests/contract/adapter.ts
**Covers:** AC-001.3, AC-001.4, AC-001.6
**Goal:** `tests/contract.test.ts` passes against the copy in `contract/001-persist-tasks-in-postgres.json`.

**Implementation notes:**
- `base`: return `{ title: "Buy milk", due_date: null }`.
- `validate`: return `validateTask(body)`.
- `showResponse`: render `<CreateTaskForm action={async () => toFormState(interpretCreateResponse(status, body))} />`, type a valid title, submit and wait for the action to settle. Read the text of `#task-title-error` and `#task-due-date-error` into `fields`, leaving out the ones that are not rendered. Read the text of `#task-form-alert` into `form`. Unmount (`cleanup`) before you return.
- The engine sends `loc` as the plain field name (`"title"`). `fieldErrorsFrom422` from t1 already handles that.

**Done when:** every case in `tests/contract.test.ts` passes. Those cases are the title-required, title-min and title-max boundaries, the three response cases and the unlisted `POST /tasks` case.

## t8 — Replace the starter page with the task page

**Files:** app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.5, AC-001.7, AC-001.8
**Goal:** `/` is the task page from ux.md S1, rendered dynamically on every request.

**Implementation notes:**
- In `app/page.tsx`, set `export const dynamic = "force-dynamic"` and make it `async`. The page awaits `listTasks()` and renders `<main id="main-content">` containing: the `h1` "Tasks" (`section-title`), the section "New task" (`aria-labelledby`, an `h2` inside `section-head`) holding `<CreateTaskForm action={createTaskAction} />`, and then the section "All tasks" holding `<TaskList result={...} />`.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx`, which nothing else uses.
- Rewrite `tests/page.test.tsx` for the new page: the main landmark, one `h1`, the `h2` order ["New task", "All tasks"], and the list taken from a stubbed `fetch`. Mock `next/cache`.
- Update `e2e/home.spec.ts`: the `h1` is "Tasks", and the "Check health" link test becomes a direct `request.get("/api/health")` check. Keep the 404 test and the phone-width test.
- Leave `app/api/ready/route.ts` unchanged, because it must not call the Task API.

**Done when:** the acceptance tests for AC-001.1, AC-001.2, AC-001.5 and AC-001.7 pass, `devbox run ci` is green and the coverage thresholds hold. The smoke criteria AC-001.1 and AC-001.8 are checked by `devbox run smoke` after the dev deploy.
