import { logger } from "@/lib/logger";
import { fieldErrorsFrom422 } from "@/lib/tasks/model";
import type { CreateResult, ListResult, Task } from "@/lib/tasks/model";

export const TASK_API_TIMEOUT_MS = 5000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function asTask(value: unknown): Task | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, title, due_date } = value as Record<string, unknown>;
  if (typeof id !== "string" || typeof title !== "string") return null;
  if (due_date === null) return { id, title, due_date: null };
  if (typeof due_date === "string" && DATE_RE.test(due_date)) {
    return { id, title, due_date };
  }
  return null;
}

export function interpretListResponse(status: number, body: unknown): ListResult {
  if (status !== 200 || !Array.isArray(body)) return { ok: false };
  const tasks: Task[] = [];
  for (const item of body as unknown[]) {
    const task = asTask(item);
    if (!task) return { ok: false };
    tasks.push(task);
  }
  return { ok: true, tasks };
}

export function interpretCreateResponse(status: number, body: unknown): CreateResult {
  if (status === 201) {
    const task = asTask(body);
    return task ? { kind: "created", task } : { kind: "unavailable" };
  }
  if (status === 422) {
    const fields = fieldErrorsFrom422(body);
    if (fields) return { kind: "invalid", fields };
  }
  return { kind: "unavailable" };
}

function tasksUrl(): string | null {
  const base = process.env.TASK_API_URL;
  if (!base) {
    logger.error("TASK_API_URL is not set");
    return null;
  }
  return `${base.endsWith("/") ? base.slice(0, -1) : base}/tasks`;
}

async function call(
  op: "list" | "create",
  init: RequestInit,
): Promise<{ status: number; body: unknown } | null> {
  const url = tasksUrl();
  if (!url) return null;
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS),
    });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
      logger.warn("task api unavailable", { op, status: res.status });
    }
    return { status: res.status, body };
  } catch (err) {
    logger.warn("task api unavailable", {
      op,
      error: err instanceof Error ? err.name : "unknown",
    });
    return null;
  }
}

export async function listTasks(): Promise<ListResult> {
  const res = await call("list", { method: "GET" });
  if (!res) return { ok: false };
  const result = interpretListResponse(res.status, res.body);
  if (!result.ok) logger.warn("task api unavailable", { op: "list", status: res.status });
  return result;
}

export async function createTask(input: {
  title: string;
  due_date: string | null;
}): Promise<CreateResult> {
  const res = await call("create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: input.title, due_date: input.due_date }),
  });
  if (!res) return { kind: "unavailable" };
  const result = interpretCreateResponse(res.status, res.body);
  if (result.kind === "unavailable") {
    logger.warn("task api unavailable", { op: "create", status: res.status });
  }
  return result;
}
