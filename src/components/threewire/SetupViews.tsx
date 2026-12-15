import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import {
  allMachines, deleteClient, deleteLocation, deleteMachine, listClients, listLocations, listMachines, PAGE_SIZE, saveClient, saveLocation,
  saveMachine, type MachineFilters, type MachineRow,
} from "@/lib/db";
import { can } from "@/lib/permissions";
import { EmptyRow, errorText, ExportButtons, LoadingRow, Pagination, useAccount, useDebounced, useToast } from "./ui";

const TYPES = ["TTW", "Lobby", "Drive-Thru"];
const CATEGORIES = ["Out of Branches", "In Branch"];
const FILTER_COLS: { key: keyof MachineFilters; placeholder: string }[] = [
  { key: "id", placeholder: "ID..." }, { key: "name", placeholder: "Filter name..." }, { key: "client", placeholder: "Client..." },
  { key: "location", placeholder: "Location..." }, { key: "serial", placeholder: "Serial..." }, { key: "type", placeholder: "Type..." },
  { key: "category", placeholder: "Category..." },
];

type MachineForm = { id: number | null; serial: string; name: string; clientId: string; locationId: string; type: string; category: string; comments: string; sendMail: boolean };
const emptyMachine: MachineForm = { id: null, serial: "", name: "", clientId: "", locationId: "", type: "TTW", category: "Out of Branches", comments: "", sendMail: true };

export function SetupMachinesView({ initialSerial }: { initialSerial: string }) {
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const canEdit = can(account.role, "manage_setup");
  const canDelete = can(account.role, "delete_records");
  const [form, setForm] = useState<MachineForm>(emptyMachine);
  const [filters, setFilters] = useState<MachineFilters>(initialSerial ? { serial: initialSerial } : {});
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const debounced = useDebounced(filters);

  useEffect(() => {
    if (initialSerial) setFilters({ serial: initialSerial });
  }, [initialSerial]);
  useEffect(() => setPage(1), [debounced]);

  const clients = useQuery({ queryKey: ["clients"], queryFn: listClients });
  const locations = useQuery({ queryKey: ["locations"], queryFn: listLocations });
  const machines = useQuery({ queryKey: ["machines", page, debounced], queryFn: () => listMachines(page, debounced), placeholderData: keepPreviousData });
  const rows = machines.data?.rows ?? [];
  const total = machines.data?.total ?? 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clientId = Number(form.clientId || clients.data?.[0]?.id);
    const locationId = Number(form.locationId || locations.data?.[0]?.id);
    if (!form.serial.trim() || !form.name.trim() || !clientId || !locationId) return;
    setSaving(true);
    try {
      const id = await saveMachine({
        ...(form.id ? { id: form.id } : {}),
        serial: form.serial.trim(), name: form.name.trim(), clientId, locationId, type: form.type, category: form.category,
        comments: form.comments.trim(), sendMail: form.sendMail,
      });
      toast(`Saved machine #${id} (${form.serial.trim()})`);
      setForm(emptyMachine);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const edit = (m: MachineRow) => {
    setForm({ id: m.id, serial: m.serial, name: m.name, clientId: String(m.clientId), locationId: String(m.locationId), type: m.type, category: m.category, comments: m.comments, sendMail: m.sendMail });
    toast(`Loaded machine #${m.id} into editor`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (m: MachineRow) => {
    if (!window.confirm(`Delete machine #${m.id} (${m.serial})? Its visits will be deleted too.`)) return;
    try {
      await deleteMachine(m.id);
      toast(`Deleted machine #${m.id}`);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    }
  };

  return (
    <div className="stack-layout">
      {canEdit ? (
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">{form.id ? `Edit Machine #${form.id}` : "Setup Machine"}</h2>
              <p className="card-subtitle">Register or update ATM terminal metadata and notification routing</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="mSerial">Serial Number</label>
                <input id="mSerial" className="control" type="text" placeholder="e.g. 03190497" required value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mName">Machine Name</label>
                <input id="mName" className="control" dir="auto" type="text" placeholder="Enter ATM branch or site name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mClient">Client Name</label>
                <select id="mClient" className="control" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                  {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mLocation">Location</label>
                <select id="mLocation" className="control" value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
                  {(locations.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mType">Type</label>
                <select id="mType" className="control" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="mCategory">Category</label>
                <select id="mCategory" className="control" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="field span-full">
                <label className="field-label" htmlFor="mComments">Comments</label>
                <input id="mComments" className="control" type="text" placeholder="Optional operational notes or access instructions..." value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} />
              </div>
            </div>
            <div className="form-footer">
              <label className="switch-wrap" htmlFor="mSendMail">
                <input id="mSendMail" className="switch-input" type="checkbox" checked={form.sendMail} onChange={(e) => setForm({ ...form, sendMail: e.target.checked })} />
                <span>Send Mail notifications for this terminal</span>
              </label>
              <div className="btn-row">
                <button type="button" className="btn btn-secondary" onClick={() => setForm(emptyMachine)}>Clear</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save Machine"}</button>
              </div>
            </div>
          </form>
        </section>
      ) : null}

      <section className="surface-card">
        <div className="table-toolbar">
          <ExportButtons
            getSheet={async () => ({
              title: "Machines",
              headers: ["ID", "Name", "Client Name", "Location", "Serial Number", "Type", "Category", "Send Mail"],
              rows: (await allMachines(debounced)).map((m) => [m.id, m.name, m.client, m.location, m.serial, m.type, m.category, m.sendMail ? "Yes" : "No"]),
            })}
          />
          <div className="table-meta"><strong className="tabular-nums">{total.toLocaleString("en-US")}</strong> machines (Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))})</div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {canEdit ? <th>Actions</th> : null}
                <th>ID</th><th>Name</th><th>Client Name</th><th>Location</th><th>Serial Number</th><th>Type</th><th>Category</th><th>Send Mail</th>
              </tr>
              <tr className="filter-row">
                {canEdit ? <th /> : null}
                {FILTER_COLS.map((col) => (
                  <th key={col.key}>
                    <input className="col-filter-input" aria-label={`Filter by ${col.key}`} placeholder={col.placeholder} value={filters[col.key] ?? ""} onChange={(e) => setFilters({ ...filters, [col.key]: e.target.value })} />
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {machines.isPending ? <LoadingRow colSpan={9} /> : rows.length === 0 ? (
                <EmptyRow colSpan={9} title="No machines matched" text="Adjust your column filters or add a new machine above." />
              ) : rows.map((m) => (
                <tr key={m.id}>
                  {canEdit ? (
                    <td>
                      <div className="row-actions">
                        <button type="button" className="row-action-btn" onClick={() => edit(m)}>Edit</button>
                        {canDelete ? <button type="button" className="row-action-btn delete" onClick={() => void remove(m)}>Delete</button> : null}
                      </div>
                    </td>
                  ) : null}
                  <td className="tabular-nums"><strong>{m.id}</strong></td>
                  <td dir="auto" style={{ fontWeight: 600 }}>{m.name}</td>
                  <td>{m.client}</td>
                  <td>{m.location}</td>
                  <td><span className="mono-code">{m.serial}</span></td>
                  <td><span className="badge badge-info">{m.type}</span></td>
                  <td><span className="badge badge-neutral">{m.category}</span></td>
                  <td><span className={`badge ${m.sendMail ? "badge-success" : "badge-warning"}`}>{m.sendMail ? "Yes" : "No"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span className="table-meta">Showing {rows.length} of {total.toLocaleString("en-US")} registered terminals</span>
          <Pagination page={page} total={total} size={PAGE_SIZE} onPage={setPage} />
        </div>
      </section>
    </div>
  );
}

type SimpleForm = { id: number | null; name: string; code: string; extra: string };
const emptySimple: SimpleForm = { id: null, name: "", code: "", extra: "" };

export function SimpleSetupView({ kind }: { kind: "setup-clients" | "setup-location" }) {
  const isClients = kind === "setup-clients";
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const canEdit = can(account.role, "manage_setup");
  const canDelete = can(account.role, "delete_records");
  const [form, setForm] = useState<SimpleForm>(emptySimple);
  const clients = useQuery({ queryKey: ["clients"], queryFn: listClients, enabled: isClients });
  const locations = useQuery({ queryKey: ["locations"], queryFn: listLocations, enabled: !isClients });

  useEffect(() => setForm(emptySimple), [kind]);

  const rows = isClients
    ? (clients.data ?? []).map((c) => ({ id: c.id, name: c.name, code: c.code, machines: c.machines, extra: c.contactEmail, extraLabel: c.contactEmail || "—", status: c.status }))
    : (locations.data ?? []).map((l) => ({ id: l.id, name: l.name, code: l.mainArea, machines: l.machines, extra: String(l.inspectors), extraLabel: `${l.inspectors} inspectors`, status: l.status }));
  const pending = isClients ? clients.isPending : locations.isPending;
  const title = isClients ? "Setup Clients" : "Setup Location";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    try {
      if (isClients) await saveClient({ ...(form.id ? { id: form.id } : {}), name, code: form.code.trim(), contactEmail: form.extra.trim() });
      else await saveLocation({ ...(form.id ? { id: form.id } : {}), name, mainArea: form.code.trim(), inspectors: Math.max(0, Math.floor(Number(form.extra)) || 0) });
      toast(`Saved ${name}`);
      setForm(emptySimple);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    }
  };

  const remove = async (id: number, name: string) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    try {
      await (isClients ? deleteClient(id) : deleteLocation(id));
      toast(`Deleted ${name}`);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    }
  };

  const cols = canEdit ? 7 : 6;
  return (
    <div className="stack-layout">
      {canEdit ? (
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">{form.id ? `Edit ${form.name}` : title}</h2>
              <p className="card-subtitle">{isClients ? "Manage banking partners and SLA notification contacts" : "Configure governorates, main areas, and inspector zones"}</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="simpleName">{isClients ? "Client Name" : "Location Name"}</label>
                <input id="simpleName" className="control" type="text" placeholder={isClients ? "e.g. Banque du Caire" : "e.g. Qena"} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="simpleCode">{isClients ? "Client Code" : "Main Area"}</label>
                <input id="simpleCode" className="control" type="text" placeholder={isClients ? "e.g. BDC-EG" : "e.g. Upper Egypt"} required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="simpleExtra">{isClients ? "Operations Email" : "Assigned Inspectors"}</label>
                <input id="simpleExtra" className="control" type={isClients ? "email" : "number"} min={0} placeholder={isClients ? "ops@clientbank.com" : "e.g. 6"} value={form.extra} onChange={(e) => setForm({ ...form, extra: e.target.value })} />
              </div>
            </div>
            <div className="form-footer">
              <span className="table-meta">Changes are saved and shown to everyone immediately</span>
              <div className="btn-row">
                <button type="button" className="btn btn-secondary" onClick={() => setForm(emptySimple)}>Clear</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </div>
          </form>
        </section>
      ) : null}

      <section className="surface-card">
        <div className="table-toolbar">
          <ExportButtons
            getSheet={async () => ({
              title,
              headers: ["ID", isClients ? "Client Name" : "Location", isClients ? "Code" : "Main Area", "Machines", isClients ? "Contact Email" : "Inspectors", "Status"],
              rows: rows.map((r) => [r.id, r.name, r.code, r.machines, r.extra, r.status]),
            })}
          />
          <div className="table-meta"><strong className="tabular-nums">{rows.length}</strong> active records</div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {canEdit ? <th>Actions</th> : null}
                <th>ID</th>
                <th>{isClients ? "Client Name" : "Location"}</th>
                <th>{isClients ? "Code" : "Main Area"}</th>
                <th>Machines</th>
                <th>{isClients ? "Contact Email" : "Inspectors"}</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pending ? <LoadingRow colSpan={cols} /> : rows.length === 0 ? (
                <EmptyRow colSpan={cols} title="No records yet" text="Add the first one with the form above." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  {canEdit ? (
                    <td>
                      <div className="row-actions">
                        <button type="button" className="row-action-btn" onClick={() => { setForm({ id: r.id, name: r.name, code: r.code, extra: r.extra }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                        {canDelete ? <button type="button" className="row-action-btn delete" onClick={() => void remove(r.id, r.name)}>Delete</button> : null}
                      </div>
                    </td>
                  ) : null}
                  <td className="tabular-nums"><strong>{r.id}</strong></td>
                  <td><strong>{r.name}</strong></td>
                  <td><span className="mono-code">{r.code}</span></td>
                  <td className="tabular-nums">{r.machines}</td>
                  <td>{r.extraLabel}</td>
                  <td><span className="badge badge-success">{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
