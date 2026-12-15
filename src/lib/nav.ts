// Navigation tree of the Three Wire ATM portal (same ten sections as the original site, plus Photos Review).
export type IconName =
  | "desktop" | "briefcase" | "mail" | "calendar" | "sliders" | "inbox" | "chart" | "list" | "map" | "settings" | "image";

export type NavChild = { id: string; label: string; route: string };
export type NavItem = { id: string; label: string; icon: IconName; route?: string; children?: NavChild[] };

const trio = (prefix: string): NavChild[] => [
  { id: `${prefix}-cleaning`, label: "Cleaning", route: `${prefix}-cleaning` },
  { id: `${prefix}-maintenance`, label: "Maintenance", route: `${prefix}-maintenance` },
  { id: `${prefix}-rooms`, label: "Rooms", route: `${prefix}-rooms` },
];

export const navTree: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: "desktop", route: "dashboard" },
  {
    id: "setup", label: "Setup", icon: "briefcase",
    children: [
      { id: "setup-clients", label: "Setup Clients", route: "setup-clients" },
      { id: "setup-location", label: "Setup Location", route: "setup-location" },
      { id: "setup-machines", label: "Setup Machines", route: "setup-machines" },
    ],
  },
  { id: "create-visit", label: "Create Visit", icon: "mail", children: trio("create") },
  { id: "confirm-visits", label: "Confirm Visits", icon: "calendar", children: trio("confirm") },
  { id: "control-visits", label: "Control Visits", icon: "sliders", children: trio("control") },
  {
    id: "follow-up", label: "Follow Up", icon: "inbox",
    children: [
      { id: "followup-comments", label: "Follow Up Comments", route: "followup-comments" },
      { id: "pending-visits", label: "Pending Visits", route: "pending-visits" },
      { id: "followup-visits", label: "Follow Up Visits", route: "followup-visits" },
    ],
  },
  { id: "photos-review", label: "Photos Review", icon: "image", route: "photos-review" },
  { id: "visits-report", label: "Visits Report", icon: "chart", children: trio("report") },
  { id: "monthly-report", label: "Monthly Visits Report", icon: "list", children: trio("monthly") },
  { id: "daily-report", label: "Daily Visits Report", icon: "map", children: trio("daily") },
  {
    id: "setting", label: "Setting", icon: "settings",
    children: [
      { id: "setup-users", label: "Setup Users", route: "setup-users" },
      { id: "users-permissions", label: "Users Permissions", route: "users-permissions" },
      { id: "inspectors-locations", label: "Users Locations Permissions", route: "inspectors-locations" },
      { id: "users-mails", label: "Users Email Permissions", route: "users-mails" },
    ],
  },
];

const PREFIXED = new Set(["create-visit", "confirm-visits", "control-visits", "visits-report", "monthly-report", "daily-report"]);

export type RouteMeta = { title: string; section: string };

export const routeMeta: Record<string, RouteMeta> = (() => {
  const out: Record<string, RouteMeta> = {};
  for (const item of navTree) {
    if (item.route) out[item.route] = { title: item.label, section: item.id === "dashboard" ? "Overview" : item.label };
    for (const child of item.children ?? []) {
      out[child.route] = {
        title: PREFIXED.has(item.id) ? `${item.label} - ${child.label}` : child.label,
        section: item.label,
      };
    }
  }
  return out;
})();

export function findGroupForRoute(route: string): string | null {
  for (const item of navTree) {
    if (item.children?.some((c) => c.route === route)) return item.id;
  }
  return null;
}

export type VisitCategory = "cleaning" | "maintenance" | "rooms";

export function categoryOf(route: string): VisitCategory | null {
  const tail = route.split("-").pop();
  return tail === "cleaning" || tail === "maintenance" || tail === "rooms" ? tail : null;
}

export const categoryLabel = (c: VisitCategory) => c.charAt(0).toUpperCase() + c.slice(1);
