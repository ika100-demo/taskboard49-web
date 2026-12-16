"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import type { FormEvent } from "react";

import {
  MSG_ADDED,
  MSG_UNAVAILABLE,
  validateTask,
  type CreateTaskAction,
  type FieldErrors,
  type FormState,
} from "@/lib/tasks/model";

export type CreateTaskFormProps = { action: CreateTaskAction };

const IDLE: FormState = { status: "idle" };

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="field-error">
      <span className="visually-hidden">Error: </span>
      {message}
    </p>
  );
}

export function CreateTaskForm({ action }: CreateTaskFormProps) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, IDLE);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null);
  // The server state object that an earlier submit already replaced on screen.
  const [hidden, setHidden] = useState<FormState | null>(null);
  const [seen, setSeen] = useState<FormState>(IDLE);

  // Adjust state while rendering: a new "created" result empties the fields.
  if (state !== seen) {
    setSeen(state);
    if (state.status === "created") {
      setTitle("");
      setDueDate("");
    }
  }

  const visible: FormState = clientErrors || state === hidden ? IDLE : state;
  const errors: FieldErrors =
    clientErrors ?? (visible.status === "invalid" ? visible.fields : {});

  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (visible.status === "created") titleRef.current?.focus();
    else if (visible.status === "invalid") {
      (visible.fields.title ? titleRef.current : dueRef.current)?.focus();
    } else if (visible.status === "unavailable") alertRef.current?.focus();
  }, [visible]);

  useEffect(() => {
    if (clientErrors?.title) titleRef.current?.focus();
  }, [clientErrors]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHidden(state);
    setClientErrors(null);
    const found = validateTask({ title, due_date: dueDate });
    if (Object.keys(found).length > 0) {
      setClientErrors(found);
      return;
    }
    const fd = new FormData();
    fd.set("title", title);
    fd.set("due_date", dueDate);
    startTransition(() => formAction(fd));
  }

  return (
    <form noValidate onSubmit={onSubmit}>
      {visible.status === "unavailable" ? (
        <div id="task-form-alert" role="alert" tabIndex={-1} ref={alertRef} className="form-alert">
          {MSG_UNAVAILABLE}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="task-title" className="field-label">
          Title
        </label>
        <input
          id="task-title"
          name="title"
          ref={titleRef}
          className="field-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={errors.title ? "true" : undefined}
          aria-describedby={errors.title ? "task-title-error" : undefined}
        />
        {errors.title ? <FieldError id="task-title-error" message={errors.title} /> : null}
      </div>
      <div className="field">
        <label htmlFor="task-due-date" className="field-label">
          Due date (optional)
        </label>
        <input
          id="task-due-date"
          name="due_date"
          type="date"
          ref={dueRef}
          className="field-input"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-invalid={errors.due_date ? "true" : undefined}
          aria-describedby={errors.due_date ? "task-due-date-error" : undefined}
        />
        {errors.due_date ? <FieldError id="task-due-date-error" message={errors.due_date} /> : null}
      </div>
      <button type="submit" className="btn btn-primary" aria-label="Add task" disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </button>
      <p id="task-form-status" role="status" className="form-status">
        {visible.status === "created" ? MSG_ADDED : ""}
      </p>
    </form>
  );
}
