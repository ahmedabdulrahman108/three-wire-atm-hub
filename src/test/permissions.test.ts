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

  it("Admin and Team Leader can edit and delete visits", () => {
    for (const role of ["admin", "team_leader", "operations_manager"] as const) {
      expect(can(role, "update_visits")).toBe(true);
      expect(can(role, "delete_visits")).toBe(true);
    }
  });

  it("Reviewer only opens Control Visits and verifies, without editing or deleting", () => {
    expect(canOpenRoute("reviewer", "control-cleaning")).toBe(true);
    expect(can("reviewer", "verify_visits")).toBe(true);
    expect(can("reviewer", "update_visits")).toBe(false);
    expect(can("reviewer", "delete_visits")).toBe(false);
    expect(can("reviewer", "upload_photos")).toBe(false);
    expect(canOpenRoute("reviewer", "dashboard")).toBe(false);
    expect(canOpenRoute("reviewer", "create-cleaning")).toBe(false);
    expect(canOpenRoute("reviewer", "report-cleaning")).toBe(false);
    expect(homeRoute("reviewer")).toBe("control-cleaning");
  });

  it("Bank cannot open Control Visits", () => {
    expect(canOpenRoute("bank", "control-cleaning")).toBe(false);
    expect(can("bank", "verify_visits")).toBe(false);
    expect(can("bank", "delete_visits")).toBe(false);
  });

  it("Bank reviews from Visits Report and opens nothing else", () => {
    expect(can("bank", "view_photos")).toBe(true);
    expect(can("bank", "upload_photos")).toBe(false);
    expect(can("bank", "view_reports")).toBe(false);
    expect(canOpenRoute("bank", "report-cleaning")).toBe(true);
    expect(canOpenRoute("bank", "report-rooms")).toBe(true);
    expect(canOpenRoute("bank", "monthly-cleaning")).toBe(true);
    expect(canOpenRoute("bank", "daily-cleaning")).toBe(false);
    expect(canOpenRoute("bank", "dashboard")).toBe(false);
    expect(homeRoute("bank")).toBe("report-cleaning");
  });

  it("only leaders and operations managers can record absence reasons", () => {
    for (const role of ["team_leader", "operations_manager"] as const) expect(can(role, "manage_absence_reasons")).toBe(true);
    for (const role of ["admin", "bank", "reviewer", null] as const) expect(can(role, "manage_absence_reasons")).toBe(false);
  });

  it("an account without a role opens nothing", () => {
    expect(primaryRole([])).toBeNull();
    expect(canOpenRoute(null, "dashboard")).toBe(false);
    expect(can(null, "view_photos")).toBe(false);
  });
});
