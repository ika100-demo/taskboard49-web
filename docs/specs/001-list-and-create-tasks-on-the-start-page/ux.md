---
spec_id: 001-list-and-create-tasks-on-the-start-page
spec_hash: 273e934f574a
---

# UX — 001 List and create tasks on the start page

The spec has no stories, so the flows below follow what a person does on the start page: see the tasks, add a task, fix an invalid entry, meet an unavailable API. Every screen element traces to an active criterion. The starter content of `app/page.tsx` (hero, "What's included" cards, "Get started" steps) is replaced, as AC-001.1 says ("instead of the starter page").

## Flows

### F1 — See the tasks

1. The person opens `/` (or reloads it). The server reads `GET {TASK_API_URL}/tasks` on every load, with nothing cached. The browser never sees the API address. (AC-001.1, AC-001.7)
2. The page shows the heading "Tasks", the "New task" form, then the "All tasks" list in the API's order, oldest first. Each row shows the task's title and its due date as `YYYY-MM-DD`, or "No due date". (AC-001.1)
3. If the API returns `[]`, the list area shows "No tasks yet". (AC-001.1)
4. A task that was added outside the web UI appears on the next load. (AC-001.7)

### F2 — Add a task

1. On `/`, the person types a title, for example "Buy milk", in "Title". (AC-001.2)
2. The person can pick a date in "Due date (optional)", for example 2027-01-15, or leave it empty. (AC-001.2)
3. The person presses "Add task" (Enter in a field does the same). The button shows "Adding…" and is disabled until the answer arrives. (AC-001.2)
4. The server sends `POST {TASK_API_URL}/tasks` with the trimmed title and the date, or `null` when the date is empty. (AC-001.2)
5. On `201`, the new task appears at the end of the list without a page reload. An empty date shows "No due date". Both fields are emptied and focus returns to "Title" so the person can add the next task. A status line reads "Task added." (AC-001.2)
6. If the list showed "No tasks yet" or the unavailable message before the submit, the list area now shows the list read after the create. (AC-001.2, AC-001.7)
7. When the page is reloaded, the task is still listed. The smoke test follows this path with a `smoke-<uuid>` title. (AC-001.8)

### F3 — Fix an invalid entry

1. The person presses "Add task" with an empty title, a title of only spaces, or a title longer than 200 characters after trimming. (AC-001.3)
2. The browser checks the trimmed title before anything is sent. No request reaches the Task API. "Enter a title of 1 to 200 characters." appears under "Title", both fields keep what was typed, and focus moves to "Title". (AC-001.3)
3. If the title passes but the Task API answers `422`, the message goes to the field named by the last part of `loc`:
   - `title`: "Enter a title of 1 to 200 characters."
   - `due_date`: "Enter a valid date."

   The values stay, no task is added to the list, and focus moves to the first field that has an error. (AC-001.4)
4. The person corrects the entry and presses "Add task" again. The old field messages are cleared at the start of each submit. (AC-001.3, AC-001.4)

### F4 — Task API unavailable

1. On load: the API is unreachable, takes longer than 5 seconds, answers `5xx`, or sends any response the contract does not list. The page still loads, with the header, the heading and the form. In place of the list it shows "Tasks are unavailable right now. Please try again." Nothing retries on its own, and reloading is how the person tries again. (AC-001.5)
2. On submit: the same conditions apply, and also a `422` that names neither field. "Tasks are unavailable right now. Please try again." appears above the form, both fields keep their values, the list is unchanged, and focus moves to the message. (AC-001.6)

## Screens

### S1 — Start page (`/`)

Purpose: list every task and add a task. One screen. There are no dialogs and no other routes. (AC-001.1 to AC-001.8)

Layout. The header, footer, skip link and hydration marker come from `app/layout.tsx` and stay unchanged.

```
+--------------------------------------------------------------+
| [T] taskboard49-web                  Health  Ready  Metrics  |  SiteHeader (reused)
+--------------------------------------------------------------+
| Tasks                                                    (h1)|
|                                                              |
| New task                                                 (h2)|
| [ Tasks are unavailable right now. Please try again. ]       |  submit-level alert, only when set
| Title                                                        |
| [______________________________________________]             |
| Enter a title of 1 to 200 characters.     <- field error      |
| Due date (optional)                                          |
| [ yyyy-mm-dd  ]                                              |
| Enter a valid date.                       <- field error     |
| [ Add task ]                       Task added.  <- status    |
|                                                              |
| All tasks                                                (h2)|
| +----------------------------------------------------------+ |
| | Buy milk                                      2027-01-15 | |
| | Call Anna                                    No due date | |
| +----------------------------------------------------------+ |
|   or: No tasks yet                                           |
|   or: Tasks are unavailable right now. Please try again.     |
+--------------------------------------------------------------+
| footer (reused)                                              |
+--------------------------------------------------------------+
```

The elements, in order:

1. `<main id="main-content">` with the `h1` "Tasks", using the `section-title` class. Its size can stay at the section scale because the hero is removed. (AC-001.1)
2. Section "New task", with `h2` `section-title` inside `section-head`. It holds the create form (AC-001.2 to AC-001.4, AC-001.6):
   - **Submit-level message**: shown only after an unavailable submit, above the fields. The text is "Tasks are unavailable right now. Please try again." (AC-001.6)
   - **Title**: a visible label "Title" and a text input with `name="title"`. It has no native `required` and no `maxLength`, so the app's own message is shown and not the browser's. The form uses `noValidate`. Its field error sits directly below it. (AC-001.2, AC-001.3, AC-001.4)
   - **Due date (optional)**: a visible label and an `<input type="date" name="due_date">`. Its field error sits directly below it. (AC-001.2, AC-001.4)
   - **"Add task"**: a `<button type="submit" class="btn btn-primary">`. While a submit runs it reads "Adding…" and is disabled. (AC-001.2)
   - **Status line**: next to the button, it reads "Task added." after a `201`. It clears on the next submit. (AC-001.2)
3. Section "All tasks", with `h2` `section-title`. It holds one of the following (AC-001.1, AC-001.5, AC-001.7):
   - a `<ul>` with one `<li>` per task in API order. The title is the main text and the due date is right-aligned in muted text: `<time dateTime="2027-01-15">2027-01-15</time>`, or the plain text "No due date". Long titles wrap (`overflow-wrap: anywhere`). Rows use the card look (surface, border, radius) without the hover lift.
   - the text "No tasks yet"
   - the unavailable message

Reused:

- `RootLayout`, `SiteHeader`, `SiteFooter` and `HydrationMarker`, unchanged.
- The CSS tokens and the `.section`, `.section-head`, `.section-title`, `.btn`, `.btn-primary` and `.card` surface styles in `app/globals.css`.

New:

- A task list component (server-rendered).
- A create form component (client, for the pending state, field errors and focus).
- Form-field styles: label, input, error text, an alert box, and a visually-hidden helper if needed.

`FeatureCard`, `icons.tsx` and the hero styles become unused. Removing them is the architect's call.

## States

### S1 — Start page: list area ("All tasks")

| State | What the person sees |
|---|---|
| Loading | The server renders the list before the page is sent, so no separate loading screen is required. If the architect streams the list (Suspense), the placeholder text in the list area reads "Loading tasks…". (AC-001.1, AC-001.5) |
| Empty | "No tasks yet" (AC-001.1) |
| Success | One row per task: the title, then `YYYY-MM-DD` or "No due date". The order is the API's, oldest first. (AC-001.1, AC-001.7) |
| Error | "Tasks are unavailable right now. Please try again." It replaces the list, shows no partial list and has no retry button. The form above stays usable. (AC-001.5) |

### S1 — Start page: create form ("New task")

| State | What the person sees |
|---|---|
| Empty (initial) | An empty "Title", an empty "Due date (optional)", the "Add task" button and no messages. (AC-001.2) |
| Loading (submitting) | The button reads "Adding…" and is disabled. The fields keep their values. Earlier messages are cleared. (AC-001.2) |
| Success | Both fields are emptied, the new task is at the end of the list, the status reads "Task added." and focus is on "Title". (AC-001.2) |
| Error: invalid title (client) | "Enter a title of 1 to 200 characters." under "Title". The values are kept and no request is sent. (AC-001.3) |
| Error: `422` at `title` | "Enter a title of 1 to 200 characters." under "Title". The values are kept and the list is unchanged. (AC-001.4) |
| Error: `422` at `due_date` | "Enter a valid date." under "Due date (optional)". The values are kept and the list is unchanged. (AC-001.4) |
| Error: unavailable | "Tasks are unavailable right now. Please try again." above the fields. The values are kept, no task is added and there is no automatic retry. (AC-001.6) |

## Accessibility

- **Headings**: one `h1` "Tasks", then the `h2`s "New task" and "All tasks", with no skipped levels. Each section has `aria-labelledby` pointing to its `h2`. (AC-001.1, AC-001.2)
- **Keyboard order**:
  1. "Skip to content"
  2. The brand link
  3. Health, Ready and Metrics
  4. "Title"
  5. "Due date (optional)"
  6. "Add task"

  The list rows hold no controls, so they are not tab stops. Enter in either field submits the form. (AC-001.2)
- **Labels**: each input has a visible `<label for>`, "Title" and "Due date (optional)". The button's accessible name is "Add task", and it stays "Add task" while it shows "Adding…" (use `aria-busy` or keep the name in `aria-label`). (AC-001.2)
- **Field errors**:
  - The error text has an id and is tied to its input with `aria-describedby`. The input gets `aria-invalid="true"` while its error shows.
  - Each message starts with an "Error:" prefix that screen readers hear but is not shown on screen (visually hidden), so the message does not rely on colour.
  - Error colour must reach a 4.5:1 contrast ratio in both light and dark themes. The input border also turns thicker, not only red.

  (AC-001.3, AC-001.4)
- **Unavailable messages**:
  - On submit, the message is a `role="alert"` box with `tabindex="-1"`.
  - On load, the message is a plain paragraph in the list area. It is read in page order, and no live announcement is made on load.
  - Both forms of the message carry the full text, not only an icon or colour.

  (AC-001.5, AC-001.6)
- **Focus after each action**:
  - After a client-side title error: focus goes to "Title". (AC-001.3)
  - After a `422`: focus goes to the first field with an error, Title before Due date. (AC-001.4)
  - After an unavailable submit: focus goes to the submit-level alert. (AC-001.6)
  - After a `201`: focus goes to "Title", the form is empty, and the `role="status"` (polite) line announces "Task added.". The new row needs no focus. (AC-001.2)
  - After a page load: no focus is moved. (AC-001.1, AC-001.5)

  Focus moves happen in an effect after render. Tests must await them, as CLAUDE.md "Timing" says.
- **Pending submit**: the disabled button prevents a double submit, and focus stays on it until the answer arrives. (AC-001.2)
- **Dates**: due dates use `<time dateTime="YYYY-MM-DD">` with the visible text `YYYY-MM-DD`. "No due date" is plain text. (AC-001.1)
- **Motion**: no new animation. The existing `prefers-reduced-motion` rules keep applying.
