import { useState } from "react";
import { saveUserBankLocations, type ClientRow, type LocationRow, type UserRow } from "@/lib/db";
import { assignmentError, type BankLocation } from "@/lib/bank-scope";
import { errorText, Modal, useToast } from "./ui";

export function BankScopeEditor({ user, initial, clients, locations, onClose, onSaved }: {
  user: UserRow; initial: BankLocation[]; clients: ClientRow[]; locations: LocationRow[]; onClose: () => void; onSaved: () => Promise<unknown>;
}) {
  const [assignments, setAssignments] = useState(initial);
  const [clientId, setClientId] = useState(clients[0]?.id ?? 0);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const toggle = (locationId: number, checked: boolean) => {
    const next = checked ? [...assignments, { clientId, locationId }] : assignments.filter((a) => a.clientId !== clientId || a.locationId !== locationId);
    const error = assignmentError(user.role, next);
    if (error) return toast(error);
    setAssignments(next);
  };
  const save = async () => {
    const error = assignmentError(user.role, assignments);
    if (error) return toast(error);
    setSaving(true);
    try {
      await saveUserBankLocations(user.id, assignments);
      await onSaved();
      toast(`Updated banks and governorates for ${user.username}`);
      onClose();
    } catch (e) { toast(errorText(e)); } finally { setSaving(false); }
  };
  return <Modal title={`Banks and governorates for ${user.username}`} subtitle="Access is granted only to each selected bank/governorate pair. No assignments means no bank data access." onClose={() => { if (!saving) onClose(); }}>
    <div className="field">
      <label className="field-label" htmlFor="scopeBank">Bank</label>
      <select id="scopeBank" className="control" value={clientId} disabled={saving} onChange={(e) => setClientId(Number(e.target.value))}>
        {clients.length === 0 ? <option value={0}>No banks available</option> : clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>
    <p className="table-meta">Choose the governorates for this bank. Admins: maximum two banks and two governorates.</p>
    <div>{locations.map((l) => <label key={l.id} className="check-chip">
      <input type="checkbox" aria-label={`${l.name} for selected bank`} disabled={saving || !clientId} checked={assignments.some((a) => a.clientId === clientId && a.locationId === l.id)} onChange={(e) => toggle(l.id, e.target.checked)} />{l.name}
    </label>)}</div>
    <p className="field-label">Selected access</p>
    {assignments.length === 0 ? <p className="table-meta">No bank data access</p> : <ul>{assignments.map((a) => <li key={`${a.clientId}-${a.locationId}`}>{clients.find((c) => c.id === a.clientId)?.name ?? "Bank"} — {locations.find((l) => l.id === a.locationId)?.name ?? "Governorate"}</li>)}</ul>}
    <div className="tw-modal-actions">
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
      <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save bank access"}</button>
    </div>
  </Modal>;
}
