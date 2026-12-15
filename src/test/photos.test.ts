import { describe, expect, it } from "vitest";
import { photosComplete, reportReady } from "@/lib/photos";

const slots = (kind: "before" | "after", list: number[]) => list.map((slot) => ({ kind, slot, note: "" }));
const notes = (list: string[]) => list.map((note) => ({ kind: "report" as const, slot: null, note }));
const all8 = [...slots("before", [1, 2, 3, 4]), ...slots("after", [1, 2, 3, 4])];

describe("visit photos", () => {
  it("is complete with 4 before and 4 after photos, without any report note", () => {
    expect(photosComplete(all8)).toBe(true);
  });

  it("is not complete while a before or an after photo is missing", () => {
    expect(photosComplete([...slots("before", [1, 2, 3]), ...slots("after", [1, 2, 3, 4])])).toBe(false);
    expect(photosComplete([...slots("before", [1, 2, 3, 4]), ...slots("after", [1, 2])])).toBe(false);
    expect(photosComplete([...slots("before", [1, 2, 3, 4]), ...notes(["a", "b", "c", "d"])])).toBe(false);
  });

  it("takes a report of 3 to 6 notes", () => {
    expect(reportReady([...all8, ...notes(["a", "b"])])).toBe(false);
    expect(reportReady([...all8, ...notes(["a", "b", "c"])])).toBe(true);
    expect(reportReady([...all8, ...notes(["a", "b", "c", "d", "e", "f"])])).toBe(true);
    expect(reportReady([...all8, ...notes(["a", "b", "c", "d", "e", "f", "g"])])).toBe(false);
  });

  it("does not count a report photo that has no note", () => {
    expect(reportReady([...all8, ...notes(["a", "b", "  ", ""])])).toBe(false);
  });
});
