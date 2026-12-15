import { describe, expect, it } from "vitest";
import { compliance, filterMachines, summarizeByDay, summarizeByMachine, type ReportMachine, type ReportVisit } from "@/lib/reports";

const machines: ReportMachine[] = [
  { id: 1, serial: "0319", name: "Edfu", client: "Bank Misr", location: "Aswan", mainArea: "Upper Egypt" },
  { id: 2, serial: "0421", name: "Ramses", client: "NBE", location: "Cairo", mainArea: "Greater Cairo" },
];
const visits: ReportVisit[] = [
  { id: 10, visitDate: "2026-12-06", status: "Completed", machineId: 1 },
  { id: 11, visitDate: "2026-12-07", status: "Pending", machineId: 1 },
  { id: 12, visitDate: "2026-12-07", status: "Scheduled", machineId: 1 },
];

describe("reports", () => {
  it("counts visits per machine and finds the last visit", () => {
    const [edfu, ramses] = summarizeByMachine(machines, visits);
    expect(edfu).toMatchObject({ total: 3, completed: 1, pending: 1, lastVisit: "2026-12-07" });
    expect(ramses).toMatchObject({ total: 0, completed: 0, lastVisit: "" });
  });

  it("Show Only Zero Visits keeps machines nobody visited", () => {
    expect(summarizeByMachine(machines, visits, true).map((m) => m.id)).toEqual([2]);
  });

  it("groups visits by day", () => {
    expect(summarizeByDay(visits)).toEqual([
      { date: "2026-12-06", total: 1, completed: 1, inProgress: 0, scheduled: 0, pending: 0 },
      { date: "2026-12-07", total: 2, completed: 0, inProgress: 0, scheduled: 1, pending: 1 },
    ]);
  });

  it("filters machines by area and title", () => {
    expect(filterMachines(machines, { mainArea: "Greater Cairo" }).map((m) => m.id)).toEqual([2]);
    expect(filterMachines(machines, { title: "edf" }).map((m) => m.id)).toEqual([1]);
  });

  it("compliance is completed over total", () => {
    expect(compliance(1, 3)).toBe("33.3%");
    expect(compliance(0, 0)).toBe("—");
  });
});
