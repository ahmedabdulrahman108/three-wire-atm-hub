import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { assignmentError } from "@/lib/bank-scope";
const save = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/db", () => ({ saveUserBankLocations: save }));
import { BankScopeEditor } from "@/components/threewire/BankScopeEditor";
const clients = [1, 2, 3].map((id) => ({ id, name: `Bank ${id}`, code: "", contactEmail: "", status: "Active", machines: 0 }));
const locations = [1, 2, 3].map((id) => ({ id, name: `Area ${id}`, mainArea: "", inspectors: 0, status: "Active", machines: 0 }));
const user = { id: "u", username: "admin1", fullName: "Admin", email: "", status: "Active", emailNotify: true, clientId: null, role: "admin" as const, locationIds: [] };
describe("bank/governorate assignments", () => {
  it("Admin can hold one bank or two after promotion, never three", () => {
    expect(assignmentError("admin", [{ clientId: 1, locationId: 1 }])).toBeNull();
    expect(assignmentError("admin", [{ clientId: 1, locationId: 1 }, { clientId: 2, locationId: 1 }])).toBeNull();
    expect(assignmentError("admin", [1,2,3].map((clientId) => ({ clientId, locationId: 1 })))).not.toBeNull();
  });
  it("Admin can have up to two governorates; leader has no Admin cap", () => {
    const three = [1,2,3].map((locationId) => ({ clientId: 1, locationId }));
    expect(assignmentError("admin", three)).not.toBeNull();
    expect(assignmentError("team_leader", three)).toBeNull();
  });
  it("empty assignments revoke access and invalid pairs cannot be saved", () => {
    expect(assignmentError("admin", [])).toBeNull();
    expect(assignmentError("admin", [{ clientId: 0, locationId: 1 }])).not.toBeNull();
    expect(assignmentError("bank", [])).not.toBeNull();
  });
  it("saves only the exact bank/governorate pairs, not their cross product", async () => {
    const refreshed = vi.fn(async () => {});
    const closed = vi.fn();
    render(<BankScopeEditor user={user} initial={[]} clients={clients} locations={locations} onClose={closed} onSaved={refreshed} />);
    fireEvent.click(screen.getByLabelText("Area 1 for selected bank"));
    fireEvent.change(screen.getByLabelText("Bank"), { target: { value: "2" } });
    expect(screen.getByLabelText("Area 1 for selected bank")).not.toBeChecked();
    fireEvent.click(screen.getByLabelText("Area 2 for selected bank"));
    fireEvent.click(screen.getByRole("button", { name: "Save bank access" }));
    await waitFor(() => expect(closed).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith("u", [{ clientId: 1, locationId: 1 }, { clientId: 2, locationId: 2 }]);
    expect(refreshed).toHaveBeenCalled();
  });
  it("failed saves keep the editor open", async () => {
    save.mockRejectedValueOnce(new Error("Denied"));
    const closed = vi.fn();
    render(<BankScopeEditor user={user} initial={[]} clients={clients} locations={locations} onClose={closed} onSaved={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Save bank access" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save bank access" })).not.toBeDisabled());
    expect(closed).not.toHaveBeenCalled();
  });
});
