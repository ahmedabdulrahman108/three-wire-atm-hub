import { describe, expect, it } from "vitest";
import { navTree, routeMeta } from "@/lib/nav";

describe("portal menu", () => {
  const routes = Object.keys(routeMeta);
  const labels = navTree.flatMap((item) => [item.label, ...(item.children ?? []).map((c) => c.label)]);

  it("has no Maintenance pages", () => {
    expect(routes.filter((r) => r.includes("maintenance"))).toEqual([]);
    expect(labels).not.toContain("Maintenance");
  });

  it("has no Follow Up section", () => {
    expect(labels).not.toContain("Follow Up");
    expect(routes).not.toContain("followup-comments");
    expect(routes).not.toContain("followup-visits");
    expect(routes).not.toContain("pending-visits");
  });

  it("has no Photos Review page", () => {
    expect(labels).not.toContain("Photos Review");
    expect(routes).not.toContain("photos-review");
  });

  it("keeps Cleaning and Rooms under Create Visit", () => {
    expect(routes).toContain("create-cleaning");
    expect(routes).toContain("create-rooms");
  });
});
