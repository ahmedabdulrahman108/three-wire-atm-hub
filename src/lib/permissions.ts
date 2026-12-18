// The five account types and what each may do. The database enforces the same rules;
// this file only decides what the screens show.
export type Role = "operations_manager" | "team_leader" | "admin" | "reviewer" | "bank";

export type Action =
  | "manage_absence_reasons"
  | "manage_users"     // add accounts, change roles and permissions
  | "manage_setup"     // add/edit clients, locations, machines
  | "delete_records"   // delete clients, locations, machines
  | "delete_visits"    // delete visits and their photos
  | "verify_visits"    // review a completed visit in Control Visits and mark it verified
  | "create_visits"
  | "update_visits"    // start, confirm, edit
  | "upload_photos"
  | "view_reports"
  | "view_photos";

const RULES: Record<Role, readonly Action[]> = {
  operations_manager: [
    "manage_absence_reasons", "manage_users", "manage_setup", "delete_records", "delete_visits", "verify_visits", "create_visits", "update_visits", "upload_photos", "view_reports", "view_photos",
  ],
  team_leader: ["manage_absence_reasons", "manage_setup", "delete_records", "delete_visits", "verify_visits", "create_visits", "update_visits", "upload_photos", "view_reports", "view_photos"],
  admin: ["delete_visits", "verify_visits", "create_visits", "update_visits", "upload_photos", "view_reports", "view_photos"],
  reviewer: ["verify_visits", "view_photos"],
  bank: ["view_photos"],
};

export const ROLE_ORDER: readonly Role[] = ["operations_manager", "team_leader", "admin", "reviewer", "bank"];

export const ROLE_LABELS: Record<Role, string> = {
  operations_manager: "Operations Manager",
  team_leader: "Team Leader",
  admin: "Admin",
  reviewer: "Reviewer",
  bank: "Bank",
};

export const ACTION_LABELS: Record<Action, string> = {
  manage_absence_reasons: "Manage zero-visit reasons",
  manage_users: "Manage accounts & permissions",
  manage_setup: "Edit clients, locations, machines",
  delete_records: "Delete clients, locations, machines",
  delete_visits: "Delete visits & photos",
  verify_visits: "Review & verify visits in Control",
  create_visits: "Create visits",
  update_visits: "Confirm & edit visits",
  upload_photos: "Upload visit photos",
  view_reports: "View reports",
  view_photos: "Review visit photos",
};

export function can(role: Role | null, action: Action): boolean {
  return role !== null && RULES[role].includes(action);
}

const SETTINGS_ROUTES = new Set(["setup-users", "users-permissions", "inspectors-locations", "users-mails"]);

/** Which pages an account may open. */
export function canOpenRoute(role: Role | null, route: string): boolean {
  if (role === null) return false;
  // The bank reviews visits and reads monthly cleaning achievement/reasons.
  if (role === "bank") return route.startsWith("report-") || route === "monthly-cleaning";
  if (role === "reviewer") return route.startsWith("control-");
  if (SETTINGS_ROUTES.has(route)) return can(role, "manage_users");
  return true;
}

export function homeRoute(role: Role | null): string {
  return role === "bank" ? "report-cleaning" : role === "reviewer" ? "control-cleaning" : "dashboard";
}

/** The strongest role wins when an account somehow holds several. */
export function primaryRole(roles: readonly string[]): Role | null {
  return ROLE_ORDER.find((r) => roles.includes(r)) ?? null;
}
