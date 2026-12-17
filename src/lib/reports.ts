// Report calculations, kept free of database and screen code so they can be tested.
export type ReportVisit = {
  id: number;
  visitDate: string; // YYYY-MM-DD
  status: string;
  machineId: number;
};

export type ReportMachine = {
  id: number;
  serial: string;
  name: string;
  client: string;
  location: string;
  mainArea: string;
};

export type MachineSummary = ReportMachine & {
  total: number;
  completed: number;
  pending: number;
  lastVisit: string;
};

export type DaySummary = { date: string; total: number; completed: number; inProgress: number; scheduled: number; pending: number };

export type MachineFilter = { client?: string; mainArea?: string; area?: string; title?: string; serial?: string };

export function filterMachines(machines: readonly ReportMachine[], f: MachineFilter): ReportMachine[] {
  const title = f.title?.trim().toLowerCase() ?? "";
  const serial = f.serial?.trim().toLowerCase() ?? "";
  return machines.filter(
    (m) =>
      (!f.client || m.client === f.client) &&
      (!f.mainArea || m.mainArea === f.mainArea) &&
      (!f.area || m.location === f.area) &&
      (!title || m.name.toLowerCase().includes(title)) &&
      (!serial || m.serial.toLowerCase().includes(serial)),
  );
}

/** One row per machine with its visit counts; zeroOnly keeps machines with no completed visit. */
export function summarizeByMachine(
  machines: readonly ReportMachine[],
  visits: readonly ReportVisit[],
  zeroOnly = false,
): MachineSummary[] {
  const byMachine = new Map<number, ReportVisit[]>();
  for (const v of visits) {
    const list = byMachine.get(v.machineId);
    if (list) list.push(v);
    else byMachine.set(v.machineId, [v]);
  }
  const rows = machines.map((m) => {
    const list = byMachine.get(m.id) ?? [];
    return {
      ...m,
      total: list.length,
      completed: list.filter((v) => v.status === "Completed").length,
      pending: list.filter((v) => v.status === "Pending").length,
      lastVisit: list.reduce((max, v) => (v.visitDate > max ? v.visitDate : max), ""),
    };
  });
  return zeroOnly ? rows.filter((r) => r.completed === 0) : rows;
}

/** One row per calendar day that has visits, oldest first. */
export function summarizeByDay(visits: readonly ReportVisit[]): DaySummary[] {
  const days = new Map<string, DaySummary>();
  for (const v of visits) {
    let d = days.get(v.visitDate);
    if (!d) {
      d = { date: v.visitDate, total: 0, completed: 0, inProgress: 0, scheduled: 0, pending: 0 };
      days.set(v.visitDate, d);
    }
    d.total += 1;
    if (v.status === "Completed") d.completed += 1;
    else if (v.status === "In Progress") d.inProgress += 1;
    else if (v.status === "Pending") d.pending += 1;
    else d.scheduled += 1;
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Completed visits as a percentage of all visits, one decimal; "—" when there are none. */
export function compliance(completed: number, total: number): string {
  if (total === 0) return "—";
  return `${Math.round((completed / total) * 1000) / 10}%`;
}

// ---- Monthly target: the owner's rule is 12 completed visits per machine per month.
export const VISITS_PER_MONTH = 12;

/** Calendar months a date range touches (YYYY-MM-DD both ends), at least 1. */
export function monthsCovered(from: string, to: string): number {
  const index = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  return Math.max(1, index(to) - index(from) + 1);
}

/** Done visits as a percentage of the target, one decimal, never above 100. */
export function achievement(done: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((done / target) * 1000) / 10);
}

export type MachineProgress = ReportMachine & { done: number; target: number; remaining: number; percent: number; lastVisit: string };

/** One row per machine: completed visits against its target (12 per month covered). */
export function machineProgress(machines: readonly ReportMachine[], visits: readonly ReportVisit[], target: number): MachineProgress[] {
  const done = new Map<number, { count: number; last: string }>();
  for (const v of visits) {
    if (v.status !== "Completed") continue;
    const d = done.get(v.machineId) ?? { count: 0, last: "" };
    d.count += 1;
    if (v.visitDate > d.last) d.last = v.visitDate;
    done.set(v.machineId, d);
  }
  return machines.map((m) => {
    const d = done.get(m.id) ?? { count: 0, last: "" };
    return { ...m, done: d.count, target, remaining: Math.max(0, target - d.count), percent: achievement(d.count, target), lastVisit: d.last };
  });
}

export type ProgressTotal = { machines: number; done: number; target: number; zero: number; percent: number };
export type AreaProgress = ProgressTotal & { location: string; mainArea: string };

/** Totals for a group of machines. Visits beyond a machine's target do not make up for another machine. */
export function totalProgress(rows: readonly MachineProgress[]): ProgressTotal {
  const done = rows.reduce((a, r) => a + Math.min(r.done, r.target), 0);
  const target = rows.reduce((a, r) => a + r.target, 0);
  return { machines: rows.length, done, target, zero: rows.filter((r) => r.done === 0).length, percent: achievement(done, target) };
}

/** One row per governorate (location), in name order. */
export function areaProgress(rows: readonly MachineProgress[]): AreaProgress[] {
  const groups = new Map<string, MachineProgress[]>();
  for (const r of rows) {
    const list = groups.get(r.location);
    if (list) list.push(r);
    else groups.set(r.location, [r]);
  }
  return [...groups.entries()]
    .map(([location, list]) => ({ location, mainArea: list[0]?.mainArea ?? "", ...totalProgress(list) }))
    .sort((a, b) => a.location.localeCompare(b.location));
}
