import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Account, MachineRow, VisitRow } from "@/lib/db";

const machine: MachineRow = {
  id: 7, serial: "03190497", name: "Aswan Main Branch ATM", type: "NCR", category: "cleaning", comments: "", sendMail: false,
  clientId: 1, locationId: 2, client: "Bank Misr", location: "Aswan", mainArea: "Upper Egypt",
};
const visit = (id: number, date: string): VisitRow => ({
  id, category: "cleaning", visitType: "Cleaning", date, inspector: `Inspector ${id}`, status: "Completed", confirmedAt: null, verifiedAt: null,
  comment: "", notes: "", user: "", machineId: 7, serial: machine.serial, machine: machine.name, client: machine.client, location: machine.location,
  mainArea: machine.mainArea, photos: 0,
});
const asked: unknown[][] = [];

vi.mock("@/lib/db", async (original) => ({
  ...(await original<typeof import("@/lib/db")>()),
  searchMachines: async () => [machine],
  machineVisits: async (...args: unknown[]) => {
    asked.push(args);
    return [visit(1, "2026-11-03"), visit(2, "2026-11-10"), visit(3, "2026-11-29")];
  },
  visitPhotos: async () => [],
}));

import { ReportView } from "@/components/threewire/ReportView";
import { AccountProvider } from "@/components/threewire/ui";

const bank: Account = { userId: "u", username: "bank", fullName: "Bank", email: "b@example.test", status: "Active", role: "bank", clientId: 1 };

describe("Visits Report for the bank", () => {
  it("starts empty, then shows the chosen machine with its visits to step through", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AccountProvider value={bank}>
          <ReportView title="Visits Report - Cleaning" kind="visits" category="cleaning" />
        </AccountProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText("Choose a machine to start")).toBeInTheDocument();
    expect(screen.queryByText("Bank Misr")).toBeNull();

    const input = screen.getByLabelText("Machine");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Aswan" } });
    fireEvent.click(await screen.findByRole("button", { name: /Aswan Main Branch ATM/ }));

    expect(await screen.findByRole("heading", { name: "Aswan Main Branch ATM" })).toBeInTheDocument();
    expect(screen.getByText("Bank Misr")).toBeInTheDocument();
    expect(screen.getByText("Upper Egypt")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Visit 1 of 3 • 3 Nov 2026" })).toBeInTheDocument();
    expect(screen.getByText("completed visits").previousElementSibling?.textContent).toBe("3");
    expect(asked[0]?.slice(0, 2)).toEqual([7, "cleaning"]);

    fireEvent.click(screen.getByRole("button", { name: "Next visit ›" }));
    expect(screen.getByRole("heading", { name: "Visit 2 of 3 • 10 Nov 2026" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Visit 3, 29 Nov 2026" }));
    expect(screen.getByRole("heading", { name: "Visit 3 of 3 • 29 Nov 2026" })).toBeInTheDocument();
    expect(screen.getByText(/Inspector 3/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next visit ›" })).toBeDisabled();
    expect(screen.queryByText(/Visit ID|Verification Code/)).toBeNull();
  });
});
