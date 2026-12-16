# Verification — 001 List and create tasks on the start page

**Commit:** fb79119 · **Base:** 69811db · **Trace:** 8/8 criteria named by tests (missing: none)

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/ac-001-list.test.tsx` ("AC-001.1 shows every task in the API order…", "…reads GET {TASK_API_URL}/tasks", "…shows 'No tasks yet' when the API answers []"); `e2e/ac-001-1-smoke.spec.ts` | `app/page.tsx:10`, `app/page.tsx:31`, `app/_components/task-list.tsx:10-21`, `lib/tasks/api.ts:20-29` | Three rows asserted by index (order, title, `YYYY-MM-DD`, "No due date"); starter heading and "Get started" link asserted absent; `[]` gives "No tasks yet" with no rows. The smoke test cannot know the live order, which the unit test covers. |
| AC-001.2 | met | `tests/ac-001-create.test.tsx` ("AC-001.2 the server action sends POST…", "…empty date field sends due_date null…", "…revalidates the start page after a 201…", "…form hands the entered values… empties itself on created", "…empty date field hands an empty date…") | `app/actions.ts:15`, `app/actions.ts:22-25`, `lib/tasks/api.ts:93-97`, `app/_components/create-task-form.tsx:38-44`, `app/_components/create-task-form.tsx:74-77` | Exact URL, method, JSON content type and body `{"title":"Buy milk","due_date":"2027-01-15"}` and `due_date: null` asserted. "Appears without a reload" is shown in Vitest as `revalidatePath("/")` after `201` only, the seam `design.md` "Testing seams" defines, and end to end by `e2e/ac-001-8-smoke.spec.ts` (task visible before the reload). "No due date" for a `null` date uses the same `TaskList` path asserted in AC-001.1. |
| AC-001.3 | met | `tests/ac-001-create.test.tsx` ("AC-001.3 the form shows an error at the title for a title that is %s" x4, "…exactly 200 characters after trimming is accepted", "…server action sends no request for a title that is %s" x3) | `lib/tasks/model.ts:30-36`, `app/_components/create-task-form.tsx:69-73`, `app/actions.ts:17-20` | Empty, whitespace, 201 and padded 201 chars: `aria-invalid`, accessible description contains the message, values kept, action and `fetch` never called; 200 after trimming passes (boundary). Server action guards too. |
| AC-001.4 | met | `tests/ac-001-create.test.tsx` ("AC-001.4 the server action maps a due_date 422…", "…dotted-string loc…" x2, "…loc ending in %s under another prefix" x2, "…maps a title 422…", "…form shows the message at the due date…", "…form shows the message at the title…") | `lib/tasks/model.ts:38-62`, `lib/tasks/api.ts:36-39`, `app/_components/create-task-form.tsx:46-48`, `app/_components/create-task-form.tsx:98-118` | Fixed messages at the named field, focus on the field, values kept, no revalidation (no task added), no "Task added." status. |
| AC-001.5 | met | `tests/ac-001-list.test.tsx` ("AC-001.5 shows the unavailable text on %s" x8, "…refused connection and does not retry", "…timeout and limits the call to 5 seconds", "…TASK_API_URL is unset") | `lib/tasks/api.ts:20-29`, `lib/tasks/api.ts:43-79`, `lib/tasks/api.ts:81-87`, `app/_components/task-list.tsx:7-9` | 503, 500, 404, 201, non-array, invalid task, bad date, non-JSON, refused, timeout: exact text in the list region, no rows, heading still rendered; `AbortSignal.timeout(5000)` and one call (no retry) asserted. |
| AC-001.6 | met | `tests/ac-001-create.test.tsx` ("AC-001.6 the server action answers unavailable… on %s" x9, "…on %s, without retry" x2, "…TASK_API_URL is unset", "…form shows the unavailable text above the form…", "…start page lists no new task") | `lib/tasks/api.ts:31-41`, `lib/tasks/api.ts:98`, `app/actions.ts:23-26`, `app/_components/create-task-form.tsx:82-86` | Unavailable for 5xx, 404, 200, invalid 201, non-JSON, 422 naming neither field or another body, refused, timeout; one call, no revalidation; alert with exact text, focus, values kept; page after a failed POST lists nothing. |
| AC-001.7 | met | `tests/ac-001-list.test.tsx` ("AC-001.7 is rendered dynamically and fetches with cache no-store", "…lists a task added outside the web UI on the next load", "…reads TASK_API_URL when the call is made, strips one trailing slash", "…never sends the API address to the browser") | `app/page.tsx:7`, `lib/tasks/api.ts:43-50`, `lib/tasks/api.ts:59-63`, `docs/env-vars.md` (Task API section) | `force-dynamic`, `cache: "no-store"`, second load shows the new task with two fetches, URL read per call, address absent from the rendered HTML and no address input. `lib/tasks/api.ts` is imported only by server files (`app/page.tsx`, `app/actions.ts`). |
| AC-001.8 | met | `e2e/ac-001-8-smoke.spec.ts` ("AC-001.8 a task created through the form is listed after a reload @smoke @writes") | `app/_components/create-task-form.tsx`, `app/actions.ts:22-25`, `app/page.tsx:10` | `smoke-<uuid>` title, tagged `@smoke @writes`, skips without `SMOKE_BASE_URL`; asserts the row in "All tasks" after `gotoHydrated` reload, with its date. Runs after the dev deploy. |

## Non-goals

The spec lists no non-goals. No template-owned layout changed: `app/layout.tsx`, the header, footer, skip link and hydration marker are untouched; `app/globals.css` only adds a `--danger` token and new form and list rules. `/api/ready` and `/api/health` are unchanged and do not call the Task API. ✔

## Deviations from the plan

- `contract/001-persist-tasks-in-postgres.json` is in no task's `files`: written by `/component:spec --from-plan`, not by hand; acceptable.
- `docs/backlog.md` and `docs/specs/001-*/{spec,plan,design,ux}.md` are in no task's `files`: generated spec index and spec documents; acceptable.
- `e2e/ac-001-1-smoke.spec.ts`, `e2e/ac-001-8-smoke.spec.ts`, `tests/ac-001-list.test.tsx`, `tests/ac-001-create.test.tsx`: acceptance tests written before the tasks, named as `design.md` "Testing seams" asks; acceptable.
- All tasks t1 to t8 are `done: true`. ux.md S1 screens and states are present (list: empty, success, error; form: initial, submitting, success, client error, 422 at each field, unavailable). The optional "Loading tasks…" state does not apply, since the list is not streamed.

## Contract

Module interfaces, DOM contract (ids, labels, `noValidate`, `aria-label="Add task"`, `role="alert"` with `tabIndex={-1}`, `role="status"`) and the response table match `design.md`. The contract check adapter (`tests/contract/adapter.ts`) is wired to `validateTask` and `CreateTaskForm`. ✔

**Result:** pass

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
