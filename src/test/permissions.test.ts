import { describe, expect, it } from "vitest";
import { can, canOpenRoute, homeRoute, primaryRole } from "@/lib/permissions";

describe("account roles", () => {
  it("Operations Manager has every permission, including accounts", () => {
    expect(can("operations_manager", "manage_users")).toBe(true);
    expect(can("operations_manager", "manage_setup")).toBe(true);
    expect(can("operations_manager", "delete_records")).toBe(true);
    expect(canOpenRoute("operations_manager", "setup-users")).toBe(true);
  });

  it("Team Leader does everything except accounts and permissions", () => {
    expect(can("team_leader", "manage_setup")).toBe(true);
    expect(can("team_leader", "delete_records")).toBe(true);
    expect(can("team_leader", "view_reports")).toBe(true);
    expect(can("team_leader", "manage_users")).toBe(false);
    expect(canOpenRoute("team_leader", "users-permissions")).toBe(false);
  });

  it("Admin creates and confirms visits, uploads photos, sees reports, but cannot delete or edit setup", () => {
    expect(can("admin", "create_visits")).toBe(true);
    expect(can("admin", "update_visits")).toBe(true);
    expect(can("admin", "upload_photos")).toBe(true);
    expect(can("admin", "view_reports")).toBe(true);
    expect(can("admin", "delete_records")).toBe(false);
    expect(can("admin", "manage_setup")).toBe(false);
    expect(can("admin", "manage_users")).toBe(false);
  });

  it("Bank only reviews photos", () => {
    expect(can("bank", "view_photos")).toBe(true);
    expect(can("bank", "upload_photos")).toBe(false);
    expect(can("bank", "view_reports")).toBe(false);
    expect(canOpenRoute("bank", "photos-review")).toBe(true);
    expect(canOpenRoute("bank", "dashboard")).toBe(false);
    expect(canOpenRoute("bank", "report-cleaning")).toBe(false);
    expect(homeRoute("bank")).toBe("photos-review");
  });

  it("an account without a role opens nothing", () => {
    expect(primaryRole([])).toBeNull();
    expect(canOpenRoute(null, "dashboard")).toBe(false);
    expect(can(null, "view_photos")).toBe(false);
  });
});
