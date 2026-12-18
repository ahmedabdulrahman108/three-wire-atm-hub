import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { visibleAbsenceReason, type MachineAbsenceReason } from "@/lib/absence-reasons";
import type { Account } from "@/lib/db";
const save = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("@/lib/db", () => ({ saveMachineAbsenceReason: save, removeMachineAbsenceReason: vi.fn(async () => ({})) }));
import { AbsenceReasonCell } from "@/components/threewire/AbsenceReasonCell";
import { AccountProvider } from "@/components/threewire/ui";
const reason: MachineAbsenceReason = { machineId: 1, reason: "permanent_removal", note: "Removed", effectiveDate: "2026-11-01", clearedOn: null, updatedByName: "Leader", updatedAt: "2026-11-01T00:00:00Z" };
const account = (role: Account["role"]): Account => ({ role, userId: "u", username: "tester", fullName: "Tester", email: "test@example.test", status: "Active", clientId: null });
describe("zero visit reasons", () => {
  it("permanent removal carries forward without monthly re-entry even after a visit", () => {
    expect(visibleAbsenceReason({ ...reason, clearedOn: "2026-12-01" }, "2027-01-31")).toEqual({ ...reason, clearedOn: "2026-12-01" });
  });
  it("does not show a reason before its effective date", () => {
    expect(visibleAbsenceReason(reason, "2026-10-31")).toBeNull();
  });
  it.each(["replacement", "out_of_scope"] as const)("%s stops after a new visit, but remains in earlier reports", (kind) => {
    const temporary = { ...reason, reason: kind, clearedOn: "2026-12-05" };
    expect(visibleAbsenceReason(temporary, "2026-11-30")).toEqual(temporary);
    expect(visibleAbsenceReason(temporary, "2026-12-31")).toBeNull();
    expect(visibleAbsenceReason({ ...temporary, clearedOn: null }, "2027-01-31")).not.toBeNull();
  });
  it.each(["admin", "bank", "reviewer"] as const)("%s can read but never edit reasons", (role) => {
    render(<QueryClientProvider client={new QueryClient()}><AccountProvider value={account(role)}><AbsenceReasonCell machineId={1} serial="S1" reason={reason} defaultDate="2026-12-01" onSaved={async () => {}} /></AccountProvider></QueryClientProvider>);
    expect(screen.getByText("رفع نهائي للآلة")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit reason" })).toBeNull();
  });
  it.each(["team_leader", "operations_manager"] as const)("%s records reason and optional note, then refreshes", async (role) => {
    const refreshed = vi.fn(async () => {});
    render(<QueryClientProvider client={new QueryClient()}><AccountProvider value={account(role)}><AbsenceReasonCell machineId={1} serial="S1" reason={null} defaultDate="2026-12-01" onSaved={refreshed} /></AccountProvider></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Add reason" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "permanent_removal" } });
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "رفع نهائي" } });
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({ machineId: 1, reason: "permanent_removal", note: "رفع نهائي", effectiveDate: "2026-12-01" });
  });
});
