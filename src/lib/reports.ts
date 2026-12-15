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

export type MachineFilter = { mainArea?: string; area?: string; title?: string; serial?: string };

export function filterMachines(machines: readonly ReportMachine[], f: MachineFilter): ReportMachine[] {
  const title = f.title?.trim().toLowerCase() ?? "";
  const serial = f.serial?.trim().toLowerCase() ?? "";
  return machines.filter(
    (m) =>
      (!f.mainArea || m.mainArea === f.mainArea) &&
      (!f.area || m.location === f.area) &&
      (!title || m.name.toLowerCase().includes(title)) &&
      (!serial || m.serial.toLowerCase().includes(serial)),
  );
}

/** One row per machine with its visit counts; zeroOnly keeps machines that had no visit at all. */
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
  return zeroOnly ? rows.filter((r) => r.total === 0) : rows;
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
