import { describe, expect, it } from "vitest";
import { achievement, areaProgress, compliance, filterMachines, machineProgress, monthsCovered, summarizeByDay, summarizeByMachine, totalProgress, type ReportMachine, type ReportVisit } from "@/lib/reports";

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

  it("filters machines by client (the bank)", () => {
    expect(filterMachines(machines, { client: "NBE" }).map((m) => m.id)).toEqual([2]);
  });

  it("machine achievement is uploaded visits out of 12 a month", () => {
    expect(achievement(3, 12)).toBe(25);
    expect(achievement(6, 12)).toBe(50);
    expect(achievement(12, 12)).toBe(100);
    expect(achievement(5, 12)).toBe(41.7);
    expect(achievement(13, 12)).toBe(100);
  });

  it("uploaded visits count toward the 12 regardless of status", () => {
    const [edfu, ramses] = machineProgress(machines, visits, 12);
    expect(edfu).toMatchObject({ done: 3, target: 12, remaining: 9, percent: 25, lastVisit: "2026-12-07" });
    expect(ramses).toMatchObject({ done: 0, remaining: 12, percent: 0 });
  });

  it("governorate achievement is done visits out of machines x 12", () => {
    const ten: ReportMachine[] = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, serial: `S${i}`, name: `M${i}`, client: "NBE", location: "Cairo", mainArea: "Greater Cairo" }));
    // 5 machines fully visited (60 visits), 5 untouched.
    const sixty: ReportVisit[] = Array.from({ length: 60 }, (_, i) => ({ id: i, visitDate: "2026-12-01", status: "Completed", machineId: (i % 5) + 1 }));
    const [cairo] = areaProgress(machineProgress(ten, sixty, 12));
    expect(cairo).toMatchObject({ location: "Cairo", machines: 10, done: 60, target: 120, zero: 5, percent: 50 });
  });

  it("a machine leaves the zero count immediately after a pending visit is uploaded", () => {
    expect(totalProgress(machineProgress(machines, [], 12)).zero).toBe(2);
    const pending = visits.filter((v) => v.status === "Pending");
    expect(totalProgress(machineProgress(machines, pending, 12))).toMatchObject({ zero: 1, done: 1, target: 24, percent: 4.2 });
  });

  it("a range over several months multiplies the target", () => {
    expect(monthsCovered("2026-12-01", "2026-12-31")).toBe(1);
    expect(monthsCovered("2026-11-15", "2027-01-02")).toBe(3);
  });
});
