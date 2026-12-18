export const ABSENCE_REASONS = {
  permanent_removal: "رفع نهائي للآلة",
  replacement: "إحلال",
  out_of_scope: "خارج النطاق",
} as const;
export type AbsenceReason = keyof typeof ABSENCE_REASONS;
export type MachineAbsenceReason = {
  machineId: number; reason: AbsenceReason; note: string; effectiveDate: string;
  clearedOn: string | null; updatedByName: string; updatedAt: string;
};
export function visibleAbsenceReason(reason: MachineAbsenceReason | undefined, to: string): MachineAbsenceReason | null {
  if (!reason || reason.effectiveDate > to) return null;
  return reason.reason === "permanent_removal" || !reason.clearedOn || reason.clearedOn > to ? reason : null;
}
export function absenceReasonText(reason: MachineAbsenceReason | null): string {
  return reason ? [ABSENCE_REASONS[reason.reason], reason.note, reason.updatedByName, reason.effectiveDate].filter(Boolean).join(" • ") : "—";
}
