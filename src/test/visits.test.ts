import { describe, expect, it } from "vitest";
import { allowedLocations, matchPastedSerials, newVisitRows } from "@/lib/visits";

const base = { category: "cleaning" as const, visitType: "Cleaning", date: "2026-12-10", inspector: "Omar", userId: "u1", userName: "admin1" };

describe("creating visits", () => {
  it("creates one visit for every machine picked", () => {
    const rows = newVisitRows({ ...base, machines: [{ id: 1, clientId: 10, locationId: 4 }, { id: 2, clientId: 11, locationId: 4 }, { id: 3, clientId: 10, locationId: 4 }] });
    expect(rows.map((r) => r.machine_id)).toEqual([1, 2, 3]);
    expect(rows[1]).toMatchObject({ client_id: 11, location_id: 4, inspector: "Omar", visit_date: "2026-12-10", category: "cleaning" });
  });

  it("never creates two visits for the same machine in one go", () => {
    const m = { id: 7, clientId: 1, locationId: 2 };
    expect(newVisitRows({ ...base, machines: [m, m] })).toHaveLength(1);
  });
});

describe("governorates on Create Visit", () => {
  const all = [{ id: 1, name: "Cairo" }, { id: 2, name: "Giza" }, { id: 4, name: "Aswan" }];

  it("an admin assigned to one or two governorates only gets those", () => {
    expect(allowedLocations(all, [4], false).map((l) => l.name)).toEqual(["Aswan"]);
    expect(allowedLocations(all, [1, 2], false).map((l) => l.name)).toEqual(["Cairo", "Giza"]);
  });

  it("the Operations Manager and accounts with no assignment get every governorate", () => {
    expect(allowedLocations(all, [4], true)).toHaveLength(3);
    expect(allowedLocations(all, [], false)).toHaveLength(3);
  });
});

describe("pasting machine numbers on Create Visit", () => {
  const machines = [{ id: 1, serial: "ATM1001" }, { id: 2, serial: "ATM1002" }, { id: 3, serial: "ATM1003" }];

  it("selects only the machines whose numbers were pasted, one per line", () => {
    expect(matchPastedSerials("ATM1001\r\nATM1003\n", machines)).toEqual({ ids: [1, 3], missing: [] });
  });

  it("accepts commas, spaces, repeats and different letter case", () => {
    expect(matchPastedSerials("atm1002, ATM1001  atm1002", machines).ids).toEqual([2, 1]);
  });

  it("reports numbers that are not in the chosen governorate", () => {
    expect(matchPastedSerials("ATM1001\nXYZ9", machines)).toEqual({ ids: [1], missing: ["XYZ9"] });
  });
});
