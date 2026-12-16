---
spec_id: 001-list-and-create-tasks-on-the-start-page
title: List and create tasks on the start page
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard49-gitops:001-persist-tasks-in-postgres
---

# 001 — List and create tasks on the start page

## Problem

The Task API of taskboard49 keeps its tasks in memory (taskboard49-api spec 001), so every restart, redeploy or crash empties the task list, and the API can run as one instance only, since each instance would hold its own tasks. A client therefore cannot rely on a task it created still being there, and the service cannot be scaled or rolled out without losing data. This spec moves the tasks into a Postgres database owned by the system, so that tasks survive restarts and every instance of the API sees the same tasks.

People also have no way to use tasks without calling the API by hand: the taskboard49 website shows only its starter page. This spec therefore also lets people see the list of tasks and create tasks in the web UI, backed by the Task API and its Postgres storage.

## System context

Slice of the system plan `001-persist-tasks-in-postgres` in `ika100-demo/taskboard49-gitops` for `taskboard49-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.7** Given tasks exist in the Task API, when a person opens the web UI's start page `/`, then instead of the starter page it shows a list of every task that `GET /tasks` returns, oldest first, each with its title and its due date as `YYYY-MM-DD` or the text "No due date"; with no tasks it shows the text "No tasks yet".
- **AC-001.8** Given the start page, when a person enters the title "Buy milk" and the due date 2027-01-15 in the create form and submits it, then the task appears in the list with that title and due date, the form is emptied, and the task is still listed after the page is reloaded and is returned by `GET /tasks`; a task submitted without a due date is listed with "No due date".
- **AC-001.9** Given the start page, when a person submits the create form with a title that is empty, only whitespace or longer than 200 characters, then the page shows an error message at the title field, keeps the entered values, and no task is created (the list and `GET /tasks` are unchanged); a due date the Task API rejects with `422` likewise shows an error message at the due date field.
- **AC-001.10** Given the Task API or its database is unavailable, when a person opens the start page, then the page still loads and shows the text "Tasks are unavailable right now. Please try again." instead of the list; and when a person submits the create form while they are unavailable, then the page shows the same text, keeps the entered values and lists no task that was not created.
- **AC-001.11** Given the web UI runs in an environment together with the Task API, when a person creates a task in the web UI, then a client of the Task API in the same environment sees it in `GET /tasks`, and a task created through `POST /tasks` appears in the web UI's list on the next page load, without any setting entered by the person.

### Contract

The Task API (`taskboard49-api`) serves JSON without authentication and without a path prefix. Inside the cluster the web UI reaches it at `http://taskboard49-api`, read from `TASK_API_URL`. A `task` is `{"id": string, "title": string, "due_date": "YYYY-MM-DD" | null}`. `id` is an opaque UUID string the server generates.

### `POST /tasks`

Request body: `{"title": string, "due_date"?: "YYYY-MM-DD" | null}`. Unknown fields are ignored.

| Status | Body | When |
|---|---|---|
| `201` | the created `task` | stored and committed; the stored `title` is the trimmed one |
| `422` | FastAPI validation error: `{"detail": [{"type", "loc", "msg", "input", ...}]}` | invalid `title` (`loc` `["body","title"]`) or `due_date` (`loc` `["body","due_date"]`), or a body that is not a JSON object (`loc` starting `["body"]`); nothing is stored |
| `503` | `{"detail": "database unavailable"}` | the database is unreachable; nothing is stored, nothing is queued |

### `GET /tasks`

| Status | Body | When |
|---|---|---|
| `200` | JSON array of every stored `task`, oldest first (server creation time, then `id`); `[]` when none | database reachable |
| `503` | `{"detail": "database unavailable"}` | the database is unreachable |

### Probes

- `GET /health` → `200 {"status": "ok"}` always (liveness; it does not check the database).
- `GET /ready` → `200 {"status": "ready"}` when the database answers, else `503`. It recovers within 30 seconds of the database coming back, without a restart.
- Web UI: `/api/ready` does not call the Task API, so the start page keeps loading while the API is down.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard49-api
    consumers: [taskboard49-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard49-api
    consumers: [taskboard49-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard49-api
    consumers: [taskboard49-web]
```

Lengths count after trimming the surrounding whitespace, so a title of only whitespace breaks `title-min`. The web UI trims the title before it checks and before it sends. `title` must be a JSON string (`string_type` otherwise). `due_date` is optional, `null` or a real calendar date in `YYYY-MM-DD` form. Past dates are allowed, and the API alone checks the date (`422` at `due_date`). The web UI sends the value of its date field, or `null` when the field is empty.

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "Tasks are unavailable right now. Please try again."}
  shown: {taskboard49-web: fixed}
```

taskboard49-web writes its own message for each field and puts it at the field the `422` entry names (the last part of `loc`: `title` or `due_date`), for example "Enter a title of 1 to 200 characters." and "Enter a valid date.". This is a fixed-message choice (`shown: fixed`). It handles every other response the same way: a `503`, any other `5xx`, a `422` that names neither field, any other status, a body that is not the listed JSON, a refused connection or a timeout. In each case it shows "Tasks are unavailable right now. Please try again." instead of the list (on load) or above the form (on submit). It keeps the entered values, adds no task, and does not retry.

### Timeouts

- taskboard49-web → `GET /tasks` and `POST /tasks`: 5 seconds per call, with no retry. When the limit passes or the connection is refused, the web UI shows the unavailable message.
- taskboard49-api → Postgres: connect timeout 2 seconds and statement timeout 3 seconds, so a task request answers `503` within 3 seconds while the database is down or slow. That is below the web UI's 5 seconds, so the person sees the unavailable message without waiting for the web timeout. A request whose commit fails answers `503` and leaves no task behind.
- `GET /ready`: checks the database with a limit of under 1 second and answers `503` when that check fails. It never caches a failure for more than 5 seconds, so it recovers within 30 seconds of the database's return.

### Contract rules

Copy: `contract/001-persist-tasks-in-postgres.json`, from plan `001-persist-tasks-in-postgres` at `ika100-demo/taskboard49-gitops@deb6827`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "Tasks are unavailable right now. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `TASK_API_URL=http://taskboard49-api`

### Notes for this repo

The page calls the Task API on the server side only (Server Component for the list, a Server Action or route
handler for create), so the browser needs no API address and no cross-origin settings. /api/ready does not
follow the Task API: the page must load while the API is down. Document TASK_API_URL in docs/env-vars.md.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API at `TASK_API_URL` answers `GET /tasks` with tasks, when a person opens `/`, then instead of the starter page it shows every returned task in the API's order (oldest first), each with its title and its due date as `YYYY-MM-DD` or the text "No due date"; when the API answers `[]` it shows the text "No tasks yet" (smoke) (system AC-001.7)
- **AC-001.2** Given the start page, when a person enters the title "Buy milk" and the due date 2027-01-15 in the create form and submits it, then the server side sends `POST {TASK_API_URL}/tasks` with `{"title": "Buy milk", "due_date": "2027-01-15"}`, and on `201` the task appears in the list without a page reload and the form is emptied; a submit with an empty date field sends `"due_date": null` and lists the task with "No due date" (system AC-001.8)
- **AC-001.3** Given the start page, when a person submits the form with a title that is empty, only whitespace or longer than 200 characters after trimming, then an error message is shown at the title field, the entered values are kept and no request is sent to the Task API (system AC-001.9)
- **AC-001.4** Given the start page, when the Task API answers a submit with `422` whose `detail` has an entry with `loc` ending in `due_date` (or `title`), then the page shows an error message at that field, keeps the entered values and adds no task to the list (system AC-001.9)
- **AC-001.5** Given the Task API is unreachable, does not answer within 5 seconds, or answers `GET /tasks` with `503`, another `5xx` or any response the contract does not list, when a person opens `/`, then the page still loads and shows the text "Tasks are unavailable right now. Please try again." instead of the list, without retrying by itself (system AC-001.10)
- **AC-001.6** Given the Task API is unreachable, does not answer within 5 seconds, or answers a submit with `503`, another `5xx` or any response the contract does not list, when a person submits the create form, then the page shows the text "Tasks are unavailable right now. Please try again.", keeps the entered values and lists no task that was not created (system AC-001.10)
- **AC-001.7** Given the web UI runs with `TASK_API_URL` set by its environment, when a task is added to the Task API outside the web UI and the page is loaded again, then the new task is listed (every page load reads `GET /tasks` anew, nothing is cached), and the API address is read only on the server from `TASK_API_URL` at runtime, never entered by the person nor sent to the browser (system AC-001.11)
- **AC-001.8** Given the deployed web UI in dev, when a smoke test creates a task titled `smoke-<uuid>` through the form and reloads the page, then that task is listed (smoke, writes) (system AC-001.8, AC-001.11)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-16 created from the system plan, with its criteria (spec 147)
- 2026-12-16 approved
- 2026-12-16 building
- 2026-12-16 done
