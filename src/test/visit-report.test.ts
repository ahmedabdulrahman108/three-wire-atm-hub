import { describe, expect, it } from "vitest";
import { fitInside, notedPhotos, reportFileName } from "@/lib/visit-report";

describe("visit report", () => {
  it("fits a photo inside its box without stretching it", () => {
    const wide = fitInside(4000, 3000, 90, 58);
    expect(wide.w).toBeCloseTo(77.33, 2);
    expect(wide.h).toBeCloseTo(58, 5);
    const tall = fitInside(3000, 4000, 90, 58);
    expect(tall.w).toBeCloseTo(43.5, 5);
    expect(tall.h).toBeCloseTo(58, 5);
    expect(fitInside(0, 0, 90, 58)).toEqual({ w: 0, h: 0 });
  });

  it("prints one photo per report note and leaves out the 8 review photos and photos without a note", () => {
    const photos = [
      { kind: "report" as const, slot: null, note: "Keypad replaced", id: "r1" },
      { kind: "before" as const, slot: 1, note: "", id: "b1" },
      { kind: "after" as const, slot: 1, note: "", id: "a1" },
      { kind: "report" as const, slot: null, note: "   ", id: "r2" },
      { kind: "report" as const, slot: null, note: "Screen cracked", id: "r3" },
    ];
    expect(notedPhotos(photos).map((p) => p.id)).toEqual(["r1", "r3"]);
    expect(notedPhotos(photos.filter((p) => p.kind !== "report"))).toEqual([]);
  });

  it("names the file after the machine and the visit date", () => {
    expect(reportFileName({ serial: "ATM 00/12", date: "2026-12-15" })).toBe("visit-report-atm-00-12-2026-12-15.pdf");
  });
});
