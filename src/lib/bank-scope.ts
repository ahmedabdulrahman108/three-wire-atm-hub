import type { Role } from "./permissions";

export type BankLocation = { clientId: number; locationId: number };
export type UserBankLocation = BankLocation & { userId: string };

export function assignmentError(role: Role | null, assignments: readonly BankLocation[]): string | null {
  if (role !== "admin" && role !== "team_leader") return "Only Admins and Team Leaders use bank assignments.";
  if (assignments.some((a) => !Number.isInteger(a.clientId) || a.clientId <= 0 || !Number.isInteger(a.locationId) || a.locationId <= 0)) return "Choose a bank and governorate for every assignment.";
  if (role === "admin" && (new Set(assignments.map((a) => a.clientId)).size > 2 || new Set(assignments.map((a) => a.locationId)).size > 2)) return "An Admin may have at most two banks and two governorates.";
  return null;
}
