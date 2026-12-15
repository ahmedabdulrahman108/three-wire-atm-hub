// The four account types and what each may do. The database enforces the same rules;
// this file only decides what the screens show.
export type Role = "operations_manager" | "team_leader" | "admin" | "bank";

export type Action =
  | "manage_users"     // add accounts, change roles and permissions
  | "manage_setup"     // add/edit clients, locations, machines
  | "delete_records"   // delete machines, visits, photos
  | "create_visits"
  | "update_visits"    // start, confirm, verify, follow up
  | "upload_photos"
  | "view_reports"
  | "view_photos";

const RULES: Record<Role, readonly Action[]> = {
  operations_manager: [
    "manage_users", "manage_setup", "delete_records", "create_visits", "update_visits", "upload_photos", "view_reports", "view_photos",
  ],
  team_leader: ["manage_setup", "delete_records", "create_visits", "update_visits", "upload_photos", "view_reports", "view_photos"],
  admin: ["create_visits", "update_visits", "upload_photos", "view_reports", "view_photos"],
  bank: ["view_photos"],
};

export const ROLE_ORDER: readonly Role[] = ["operations_manager", "team_leader", "admin", "bank"];

export const ROLE_LABELS: Record<Role, string> = {
  operations_manager: "Operations Manager",
  team_leader: "Team Leader",
  admin: "Admin",
  bank: "Bank",
};

export const ACTION_LABELS: Record<Action, string> = {
  manage_users: "Manage accounts & permissions",
  manage_setup: "Edit clients, locations, machines",
  delete_records: "Delete records",
  create_visits: "Create visits",
  update_visits: "Confirm & control visits",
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
  if (role === "bank") return route === "photos-review";
  if (SETTINGS_ROUTES.has(route)) return can(role, "manage_users");
  return true;
}

export function homeRoute(role: Role | null): string {
  return role === "bank" ? "photos-review" : "dashboard";
}

/** The strongest role wins when an account somehow holds several. */
export function primaryRole(roles: readonly string[]): Role | null {
  return ROLE_ORDER.find((r) => roles.includes(r)) ?? null;
}
