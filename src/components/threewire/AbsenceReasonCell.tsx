import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ABSENCE_REASONS, type AbsenceReason, type MachineAbsenceReason } from "@/lib/absence-reasons";
import { removeMachineAbsenceReason, saveMachineAbsenceReason } from "@/lib/db";
import { can } from "@/lib/permissions";
import { errorText, Modal, useAccount, useToast } from "./ui";

export function AbsenceReasonCell({ machineId, serial, reason, defaultDate, onSaved }: {
  machineId: number; serial: string; reason: MachineAbsenceReason | null; defaultDate: string; onSaved: () => Promise<void>;
}) {
  const account = useAccount();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<AbsenceReason>(reason?.reason ?? "replacement");
  const [note, setNote] = useState(reason?.note ?? "");
  const [date, setDate] = useState(reason?.effectiveDate ?? defaultDate);
  const mutation = useMutation({
    mutationFn: async (remove: boolean) => {
      if (remove) await removeMachineAbsenceReason(machineId);
      else await saveMachineAbsenceReason({ machineId, reason: choice, note, effectiveDate: date });
    },
    onSuccess: async () => { await onSaved(); setOpen(false); toast("Reason saved"); },
    onError: (error) => toast(errorText(error)),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); mutation.mutate(false); };
  return <div className="absence-reason">
    {reason ? <>
      <span className={`badge ${reason.reason === "permanent_removal" ? "badge-danger" : "badge-warning"}`} dir="auto">{ABSENCE_REASONS[reason.reason]}</span>
      {reason.note ? <p dir="auto">{reason.note}</p> : null}
      <small dir="auto">{reason.updatedByName} • {reason.effectiveDate}</small>
    </> : <span className="table-meta">—</span>}
    {can(account.role, "manage_absence_reasons") ? <button type="button" className="btn btn-secondary no-print" onClick={() => { setChoice(reason?.reason ?? "replacement"); setNote(reason?.note ?? ""); setDate(reason?.effectiveDate ?? defaultDate); setOpen(true); }}>{reason ? "Edit reason" : "Add reason"}</button> : null}
    {open ? <Modal title={`Reason for ${serial}`} onClose={() => !mutation.isPending && setOpen(false)}>
      <form onSubmit={submit} className="stack-layout">
        <div className="field"><label className="field-label" htmlFor={`reason-${machineId}`}>Reason</label>
          <select id={`reason-${machineId}`} className="control" value={choice} onChange={(e) => setChoice(e.target.value as AbsenceReason)}>
            {Object.entries(ABSENCE_REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="field"><label className="field-label" htmlFor={`reason-date-${machineId}`}>Effective date</label><input id={`reason-date-${machineId}`} type="date" required className="control" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label className="field-label" htmlFor={`reason-note-${machineId}`}>Note (optional)</label><textarea id={`reason-note-${machineId}`} className="control tw-textarea" dir="auto" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <p className="card-subtitle">{choice === "permanent_removal" ? "Permanent: carries forward automatically to later months." : "Stays until a new visit on or after the effective date, or a manager changes it."}</p>
        {mutation.isError ? <div className="tw-notice" role="alert">{errorText(mutation.error)}</div> : null}
        <div className="btn-row">
          {reason ? <button type="button" className="btn btn-secondary" disabled={mutation.isPending} onClick={() => mutation.mutate(true)}>Remove reason</button> : null}
          <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save reason"}</button>
        </div>
      </form>
    </Modal> : null}
  </div>;
}
