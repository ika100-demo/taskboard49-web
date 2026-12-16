"use server";

import { revalidatePath } from "next/cache";
import { createTask } from "@/lib/tasks/api";
import { toFormState, trimTitle, validateTask } from "@/lib/tasks/model";
import type { FormState } from "@/lib/tasks/model";

export async function createTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const rawTitle = formData.get("title");
  const rawDate = formData.get("due_date");
  const title = typeof rawTitle === "string" ? rawTitle : "";
  const due_date = typeof rawDate === "string" && rawDate !== "" ? rawDate : null;

  const fields = validateTask({ title });
  if (Object.keys(fields).length > 0) {
    return { status: "invalid", fields };
  }

  const result = await createTask({ title: trimTitle(title), due_date });
  if (result.kind === "created") {
    revalidatePath("/");
  }
  return toFormState(result);
}
