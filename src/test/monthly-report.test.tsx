import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Account, MachineRow, VisitRow } from "@/lib/db";

const machine = (id: number, client: string, location: string): MachineRow => ({
  id, serial: `S${id}`, name: `ATM ${id}`, type: "NCR", category: "cleaning", comments: "", sendMail: false,
  clientId: 1, locationId: 1, client, location, mainArea: "Upper Egypt",
});
const machines = [machine(1, "Bank Misr", "Aswan"), machine(2, "Bank Misr", "Aswan"), machine(3, "NBE", "Aswan")];
const visit = (id: number, machineId: number, status: string): VisitRow => ({
  id, category: "cleaning", visitType: "Cleaning", date: "2026-12-05", inspector: "I", status, confirmedAt: null, verifiedAt: null,
  comment: "", notes: "", user: "", machineId, serial: `S${machineId}`, machine: `ATM ${machineId}`, client: "", location: "Aswan",
  mainArea: "Upper Egypt", photos: 0,
});

vi.mock("@/lib/db", async (original) => ({
  ...(await original<typeof import("@/lib/db")>()),
  machineAbsenceReasons: async () => [{ machineId: 2, reason: "permanent_removal", note: "Removed", effectiveDate: "2026-11-01", clearedOn: null, updatedByName: "Leader", updatedAt: "2026-11-01T00:00:00Z" }],
  allMachines: async () => machines,
  listClients: async () => [
    { id: 1, name: "Bank Misr", code: "BM", contactEmail: "", status: "Active", machines: 2 },
    { id: 2, name: "NBE", code: "NBE", contactEmail: "", status: "Active", machines: 1 },
  ],
  listLocations: async () => [{ id: 1, name: "Aswan", mainArea: "Upper Egypt", inspectors: 0, status: "Active", machines: 3 }],
  // Machine 1: six completed and one pending visit. Machine 2: none. Machine 3 (another bank): one completed.
  visitsInRange: async () => [...Array.from({ length: 6 }, (_, i) => visit(i + 1, 1, "Completed")), visit(7, 1, "Pending"), visit(8, 3, "Completed")],
}));

import { ReportView } from "@/components/threewire/ReportView";
import { AccountProvider } from "@/components/threewire/ui";

const admin: Account = { userId: "u", username: "admin", fullName: "Admin", email: "a@example.test", status: "Active", role: "admin", clientId: null };

describe("Monthly Visits Report", () => {
  it("shows one bank's machines against 12 visits each, with the governorate achievement", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AccountProvider value={admin}>
          <ReportView title="Monthly Visits Report - Cleaning" kind="monthly" category="cleaning" />
        </AccountProvider>
      </QueryClientProvider>,
    );
    await screen.findByRole("option", { name: "Bank Misr" });
    fireEvent.change(screen.getByLabelText("Client"), { target: { value: "Bank Misr" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect((await screen.findByTestId("progress-machines")).textContent).toBe("2");
    expect(screen.getByTestId("progress-visits").textContent).toBe("7 / 24");
    expect(screen.getByTestId("progress-percent").textContent).toBe("29.2%");
    expect(screen.getByTestId("progress-zero").textContent).toBe("1");

    const aswan = within(screen.getByRole("table", { name: "Achievement by area" })).getByText("Aswan").closest("tr");
    expect(aswan?.textContent).toContain("29.2%");
    const first = screen.getByText("S1").closest("tr");
    expect(first?.textContent).toContain("58.3%");
    expect(screen.queryByText("S3")).toBeNull();

    fireEvent.click(screen.getByLabelText("Show Only Zero Visits"));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(screen.queryByText("S1")).toBeNull());
    expect(screen.getByText("S2")).toBeInTheDocument();
    expect(screen.getByText("رفع نهائي للآلة")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit reason" })).toBeNull();
    expect(screen.getByTestId("progress-visits").textContent).toBe("7 / 24");
  });
});
