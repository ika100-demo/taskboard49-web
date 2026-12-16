import { describe, expect, it } from "vitest";
import {
  MSG_DUE_DATE,
  MSG_TITLE,
  fieldErrorsFrom422,
  toFormState,
  trimTitle,
  validateTask,
} from "@/lib/tasks/model";

describe("validateTask", () => {
  it.each([
    [0, true],
    [1, false],
    [200, false],
    [201, true],
  ])("title of %i chars: error=%s", (n, err) => {
    expect(validateTask({ title: "a".repeat(n) })).toEqual(
      err ? { title: MSG_TITLE } : {},
    );
  });

  it("trims before measuring", () => {
    expect(validateTask({ title: `  ${"a".repeat(200)}  ` })).toEqual({});
    expect(validateTask({ title: ` ${"a".repeat(201)} ` })).toEqual({
      title: MSG_TITLE,
    });
  });

  it("rejects whitespace-only, missing and non-string titles", () => {
    expect(validateTask({ title: " \t\n " })).toEqual({ title: MSG_TITLE });
    expect(validateTask({})).toEqual({ title: MSG_TITLE });
    expect(validateTask({ title: 5 })).toEqual({ title: MSG_TITLE });
    expect(validateTask({ title: null })).toEqual({ title: MSG_TITLE });
  });

  it("never checks due_date", () => {
    expect(validateTask({ title: "x", due_date: "garbage" })).toEqual({});
  });
});

describe("trimTitle", () => {
  it("trims strings and maps non-strings to empty", () => {
    expect(trimTitle("  a ")).toBe("a");
    expect(trimTitle(undefined)).toBe("");
    expect(trimTitle(3)).toBe("");
  });
});

describe("fieldErrorsFrom422", () => {
  it("reads array loc by last element", () => {
    expect(
      fieldErrorsFrom422({
        detail: [{ loc: ["body", "title"] }, { loc: ["body", "due_date"] }],
      }),
    ).toEqual({ title: MSG_TITLE, due_date: MSG_DUE_DATE });
  });

  it("reads string loc by last dotted part", () => {
    expect(fieldErrorsFrom422({ detail: [{ loc: "body.due_date" }] })).toEqual({
      due_date: MSG_DUE_DATE,
    });
    expect(fieldErrorsFrom422({ detail: [{ loc: "title" }] })).toEqual({
      title: MSG_TITLE,
    });
  });

  it("returns null for other fields or shapes", () => {
    expect(fieldErrorsFrom422({ detail: [{ loc: ["body", "other"] }] })).toBeNull();
    expect(fieldErrorsFrom422({ detail: [{ loc: 7 }, null, "x"] })).toBeNull();
    expect(fieldErrorsFrom422({ detail: "nope" })).toBeNull();
    expect(fieldErrorsFrom422({})).toBeNull();
    expect(fieldErrorsFrom422(null)).toBeNull();
    expect(fieldErrorsFrom422("x")).toBeNull();
  });
});

describe("toFormState", () => {
  it("maps results one to one", () => {
    const task = { id: "1", title: "t", due_date: null };
    expect(toFormState({ kind: "created", task })).toEqual({
      status: "created",
      task,
    });
    expect(toFormState({ kind: "invalid", fields: { title: "x" } })).toEqual({
      status: "invalid",
      fields: { title: "x" },
    });
    expect(toFormState({ kind: "unavailable" })).toEqual({
      status: "unavailable",
    });
  });
});
