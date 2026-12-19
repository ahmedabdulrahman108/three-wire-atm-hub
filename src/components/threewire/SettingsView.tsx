import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { listClients, listLocations, listUsers, listUserBankLocations, setUserRole, updateUserProfile, type UserRow } from "@/lib/db";
import { ACTION_LABELS, can, ROLE_LABELS, ROLE_ORDER, type Action, type Role } from "@/lib/permissions";
import { createUserAccount, setUserPassword } from "@/lib/users.functions";
import { BankScopeEditor } from "./BankScopeEditor";
import { EmptyRow, errorText, LoadingRow, Modal, statusBadge, useAccount, useToast } from "./ui";

export type SettingsMode = "setup-users" | "users-permissions" | "inspectors-locations" | "users-mails";

const SUBTITLE: Record<SettingsMode, string> = {
  "setup-users": "Create portal accounts and switch them on or off. Then assign Admin and Team Leader banks/governorates from Users Permissions.",
  "users-permissions": "Choose what each account is allowed to do",
  "inspectors-locations": "Limit Team Leaders and Admins to specific locations",
  "users-mails": "Choose which accounts are marked to receive email alerts",
};

const emptyForm = { username: "", fullName: "", email: "", password: "", role: "admin" as Role, clientId: "", emailNotify: true };

export function SettingsView({ mode, title }: { mode: SettingsMode; title: string }) {
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const createFn = useServerFn(createUserAccount);
  const passwordFn = useServerFn(setUserPassword);
  const users = useQuery({ queryKey: ["users"], queryFn: listUsers });
  const clients = useQuery({ queryKey: ["clients"], queryFn: listClients });
  const locations = useQuery({ queryKey: ["locations"], queryFn: listLocations, enabled: mode !== "users-mails" });
  const assignments = useQuery({ queryKey: ["user-bank-locations"], queryFn: listUserBankLocations });
  const [editingScope, setEditingScope] = useState<UserRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const rows = users.data ?? [];

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      toast(message);
      await qc.invalidateQueries();
    } catch (e) {
      toast(errorText(e));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) return toast("Password must be at least 8 characters");
    if (form.role === "bank" && !form.clientId) return toast("Choose the bank this account belongs to");
    setSaving(true);
    try {
      const res = await createFn({
        data: {
          username: form.username.trim(), fullName: form.fullName.trim(), email: form.email.trim(), password: form.password, role: form.role,
          clientId: form.role === "bank" ? Number(form.clientId) : null, emailNotify: form.emailNotify,
        },
      });
      if (!res.ok) return toast(res.error);
      toast(`Saved user ${form.username.trim()}`);
      setForm(emptyForm);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const clientName = (id: number | null) => clients.data?.find((c) => c.id === id)?.name ?? "—";
  const scope = (u: UserRow) => {
    if (u.role === "bank") return clientName(u.clientId);
    if (u.role === "operations_manager") return "All banks & governorates";
    if (u.role === "admin" || u.role === "team_leader") {
      const mine = (assignments.data ?? []).filter((a) => a.userId === u.id);
      return mine.length ? mine.map((a) => `${clientName(a.clientId)} — ${locations.data?.find((l) => l.id === a.locationId)?.name ?? "Governorate"}`).join(", ") : "No bank data access";
    }
    return u.locationIds.length === 0 ? "All Locations" : `${u.locationIds.length} location(s)`;
  };
  const scopeButton = (u: UserRow) => <button type="button" className="row-action-btn" disabled={assignments.isPending || assignments.isError || locations.isPending || locations.isError || clients.isPending || clients.isError} onClick={() => setEditingScope(u)}>Assign banks & governorates</button>;
  const isSelf = (u: UserRow) => u.id === account.userId;

  return (
    <div className="stack-layout">
      {mode === "setup-users" ? (
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">{title}</h2>
              <p className="card-subtitle">{SUBTITLE[mode]}</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="uUsername">Username</label>
                <input id="uUsername" className="control" type="text" placeholder="e.g. team_leader_cairo" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_.\-]+" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="uFullName">Full Name</label>
                <input id="uFullName" className="control" type="text" dir="auto" placeholder="Enter full name" required maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="uEmail">Email</label>
                <input id="uEmail" className="control" type="email" placeholder="name@company.com" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="uPassword">Password</label>
                <input id="uPassword" className="control" type="password" placeholder="At least 8 characters" required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="uRole">Role</label>
                <select id="uRole" className="control" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
              {form.role === "bank" ? (
                <div className="field">
                  <label className="field-label" htmlFor="uClient">Bank</label>
                  <select id="uClient" className="control" required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                    <option value="">Choose a bank…</option>
                    {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              ) : null}
            </div>
            <div className="form-footer">
              <label className="switch-wrap">
                <input className="switch-input" type="checkbox" checked={form.emailNotify} onChange={(e) => setForm({ ...form, emailNotify: e.target.checked })} />
                <span>Enable email notifications</span>
              </label>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save User"}</button>
            </div>
          </form>
        </section>
      ) : (
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">{title}</h2>
              <p className="card-subtitle">{SUBTITLE[mode]}</p>
            </div>
          </div>
          {mode === "users-permissions" ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Permission</th>{ROLE_ORDER.map((r) => <th key={r}>{ROLE_LABELS[r]}</th>)}</tr></thead>
                <tbody>
                  {(Object.keys(ACTION_LABELS) as Action[]).map((a) => (
                    <tr key={a}>
                      <td><strong>{ACTION_LABELS[a]}</strong></td>
                      {ROLE_ORDER.map((r) => <td key={r}><span className={`badge ${can(r, a) ? "badge-success" : "badge-neutral"}`}>{can(r, a) ? "Yes" : "No"}</span></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : mode === "inspectors-locations" ? (
            <p className="table-meta" style={{ margin: 0 }}>Admins and Team Leaders only see their assigned bank/governorate pairs. No assignment means no bank data access. The Operations Manager sees all banks; Bank accounts remain limited to their bank.</p>
          ) : (
            <p className="table-meta" style={{ margin: 0 }}>This switch records who should receive alerts. Sending the emails themselves is not set up yet.</p>
          )}
        </section>
      )}

      <section className="surface-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th><th>Full Name</th>
                {mode === "setup-users" ? <><th>Email</th><th>Role</th><th>Scope</th><th>Status</th><th>Actions</th></> : null}
                {mode === "users-permissions" ? <><th>Role</th><th>Bank / Governorate Access</th></> : null}
                {mode === "inspectors-locations" ? <><th>Role</th><th>Banks & Governorates</th></> : null}
                {mode === "users-mails" ? <><th>Email</th><th>Email Alerts</th><th>Action</th></> : null}
              </tr>
            </thead>
            <tbody>
              {users.isPending ? <LoadingRow colSpan={7} /> : rows.length === 0 ? <EmptyRow colSpan={7} title="No accounts" text="Create the first account above." /> : rows.map((u) => (
                <tr key={u.id}>
                  <td><span className="mono-code">{u.username}</span></td>
                  <td dir="auto"><strong>{u.fullName}</strong></td>

                  {mode === "setup-users" ? (
                    <>
                      <td>{u.email}</td>
                      <td><span className="badge badge-info">{u.role ? ROLE_LABELS[u.role] : "No role"}</span></td>
                      <td>{scope(u)}</td>
                      <td><span className={`badge ${statusBadge(u.status)}`}>{u.status}</span></td>
                      <td>
                        <div className="row-actions">
                          {isSelf(u) ? <span className="table-meta">You</span> : (
                            <button type="button" className="row-action-btn" onClick={() => void act(() => updateUserProfile(u.id, { status: u.status === "Active" ? "Inactive" : "Active" }), `${u.status === "Active" ? "Deactivated" : "Activated"} ${u.username}`)}>
                              {u.status === "Active" ? "Deactivate" : "Activate"}
                            </button>
                          )}
                          <button type="button" className="row-action-btn" onClick={() => { setNewPassword(""); setResetting(u); }}>Set Password</button>
                        </div>
                      </td>
                    </>
                  ) : null}

                  {mode === "users-permissions" ? (
                    <>
                      <td>
                        <select className="control inline-select" aria-label={`Role for ${u.username}`} disabled={isSelf(u)} value={u.role ?? ""} onChange={(e) => void act(() => setUserRole(u.id, e.target.value as Role), `${u.username} is now ${ROLE_LABELS[e.target.value as Role]}`)}>
                          {u.role ? null : <option value="">No role</option>}
                          {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                      </td>
                      <td>
                        {u.role === "bank" ? (
                          <select className="control inline-select" aria-label={`Bank for ${u.username}`} value={u.clientId ?? ""} onChange={(e) => void act(() => updateUserProfile(u.id, { clientId: e.target.value ? Number(e.target.value) : null }), `Updated bank for ${u.username}`)}>
                            <option value="">Choose a bank…</option>
                            {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        ) : u.role === "admin" || u.role === "team_leader" ? <><p className="table-meta">{scope(u)}</p>{scopeButton(u)}</> : <span className="table-meta">{scope(u)}</span>}
                      </td>
                    </>
                  ) : null}

                  {mode === "inspectors-locations" ? (
                    <>
                      <td><span className="badge badge-info">{u.role ? ROLE_LABELS[u.role] : "No role"}</span></td>
                      <td>
                        {u.role === "team_leader" || u.role === "admin" ? <><p className="table-meta">{scope(u)}</p>{scopeButton(u)}</> : <span className="table-meta">{scope(u)}</span>}
                      </td>
                    </>
                  ) : null}

                  {mode === "users-mails" ? (
                    <>
                      <td>{u.email}</td>
                      <td><span className={`badge ${u.emailNotify ? "badge-success" : "badge-neutral"}`}>{u.emailNotify ? "Enabled" : "Disabled"}</span></td>
                      <td>
                        <button type="button" className="row-action-btn" onClick={() => void act(() => updateUserProfile(u.id, { emailNotify: !u.emailNotify }), `Email alerts ${u.emailNotify ? "disabled" : "enabled"} for ${u.username}`)}>
                          {u.emailNotify ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editingScope ? <BankScopeEditor user={editingScope} initial={(assignments.data ?? []).filter((a) => a.userId === editingScope.id)} clients={clients.data ?? []} locations={locations.data ?? []} onClose={() => setEditingScope(null)} onSaved={() => qc.invalidateQueries()} /> : null}
      {resetting ? (
        <Modal title={`Set password for ${resetting.username}`} subtitle="The account signs in with this new password from now on." onClose={() => setResetting(null)}>
          <label className="field-label" htmlFor="newPassword">New password</label>
          <input id="newPassword" className="control" type="password" minLength={8} autoComplete="new-password" placeholder="At least 8 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <div className="tw-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setResetting(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              if (newPassword.length < 8) return toast("Password must be at least 8 characters");
              const u = resetting;
              setResetting(null);
              void (async () => {
                try {
                  const res = await passwordFn({ data: { userId: u.id, password: newPassword } });
                  toast(res.ok ? `Password updated for ${u.username}` : res.error);
                } catch (e) {
                  toast(errorText(e));
                }
              })();
            }}>Save Password</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
