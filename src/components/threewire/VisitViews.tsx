import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  allVisits, createVisits, deleteVisitPhoto, deleteVisits, editVisit, getVisit, inspectorNames, listVisits, machinesInLocation, myLocations, PAGE_SIZE, updateVisits,
  verifyVisit, visitPhotos, type Photo, type QueueKind, type VisitFilters, type VisitRow,
} from "@/lib/db";
import { downloadBlob } from "@/lib/export";
import { categoryLabel, type VisitCategory } from "@/lib/nav";
import { can } from "@/lib/permissions";
import { KIND_LABEL, PHOTO_KINDS, REPORT_NOTES_MAX, REPORT_NOTES_MIN, reportNotes, reportReady, type PhotoKind } from "@/lib/photos";
import { buildVisitReport, reportFileName } from "@/lib/visit-report";
import { matchPastedSerials } from "@/lib/visits";
import { EmptyRow, errorText, ExportButtons, LoadingRow, Modal, Pagination, statusBadge, useAccount, useDebounced, useToast } from "./ui";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ------------------------------------------------------------ notes and report of a visit
/** Notes written on the visit itself, before each note moved onto its own photo. Hidden when there are none. */
export function VisitNotes({ notes }: { notes: string }) {
  if (!notes.trim()) return null;
  return (
    <div className="visit-notes">
      <p className="field-label" style={{ marginBottom: 4 }}>General notes</p>
      <p className="visit-notes-text" dir="auto">{notes}</p>
    </div>
  );
}

/** Builds the PDF report of one visit (its details, then each note with its photo) and downloads it. */
export function ReportButton({ visit, className = "row-action-btn" }: { visit: VisitRow; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<{ blob: Blob; name: string } | null>(null);

  const run = async () => {
    if (ready) {
      downloadBlob(ready.blob, ready.name);
      setReady(null);
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      const [fresh, photos] = await Promise.all([getVisit(visit.id), visitPhotos(visit.id)]);
      if (!reportReady(photos)) {
        toast(`The report needs ${REPORT_NOTES_MIN} to ${REPORT_NOTES_MAX} notes with their photos. This visit has ${reportNotes(photos)} — add them from Photos & Report Notes.`);
        return;
      }
      const blob = await buildVisitReport(fresh ?? visit, photos);
      const name = reportFileName(visit);
      if (Date.now() - started < 900) {
        downloadBlob(blob, name);
        toast(`Downloaded ${name}`);
      } else {
        setReady({ blob, name });
        toast(`Report for ${visit.serial} is ready — press Download Report`);
      }
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className={className} disabled={busy} onClick={() => void run()}>
      {busy ? "Preparing…" : ready ? "Download Report" : "Report PDF"}
    </button>
  );
}

// ------------------------------------------------------------ photos on a visit
const ZOOM_LEVELS = [1, 1.5, 2, 3];

/** An enlarged photo at a steady size, with buttons to zoom in and out; a zoomed photo scrolls inside its frame. */
export function ZoomStage({ src }: { src: string }) {
  const [level, setLevel] = useState(0);
  const zoom = ZOOM_LEVELS[level] ?? 1;
  return (
    <div className="lightbox-zoom">
      <div className="lightbox-stage">
        <img className="lightbox-img" src={src} alt="Visit photo enlarged" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} />
      </div>
      <div className="lightbox-tools">
        <button type="button" className="lightbox-nav" aria-label="Zoom out" disabled={level === 0} onClick={() => setLevel(level - 1)}>−</button>
        <span>{zoom * 100}%</span>
        <button type="button" className="lightbox-nav" aria-label="Zoom in" disabled={level === ZOOM_LEVELS.length - 1} onClick={() => setLevel(level + 1)}>+</button>
      </div>
    </div>
  );
}

export function PhotoStrip({ visitId, canUpload, canDelete, onChanged, large }: { visitId: number; canUpload: boolean; canDelete: boolean; onChanged?: () => void; large?: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const photos = useQuery({ queryKey: ["visit-photos", visitId], queryFn: () => visitPhotos(visitId) });
  const [openId, setOpenId] = useState<Photo["id"] | null>(null);

  const list = photos.data ?? [];
  const kinds = [...PHOTO_KINDS, "report"] as PhotoKind[];
  /** Every photo of the visit in the order it is shown, so the enlarged view can step through them. */
  const ordered = kinds.flatMap((kind) => list.filter((p) => p.kind === kind));
  const openIndex = openId === null ? -1 : ordered.findIndex((p) => p.id === openId);
  const open = ordered[openIndex] ?? null;
  const count = ordered.length;
  const step = (by: number) => {
    const next = ordered[(openIndex + by + count) % count];
    if (next) setOpenId(next.id);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") stepRef.current(1);
      if (e.key === "ArrowLeft") stepRef.current(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  const remove = async (p: Photo) => {
    if (!window.confirm("Delete this photo?")) return;
    try {
      await deleteVisitPhoto(p);
      await qc.invalidateQueries({ queryKey: ["visit-photos", visitId] });
      await qc.invalidateQueries({ queryKey: ["photo-visits"] });
      onChanged?.();
    } catch (e) {
      toast(errorText(e));
    }
  };

  return (
    <div>
      {photos.isPending ? <div className="row-loading">Loading photos…</div> : list.length === 0 ? (
        <p className="table-meta" style={{ margin: "0 0 10px" }}>No photos on this visit yet.</p>
      ) : kinds.map((kind) => {
        const group = list.filter((p) => p.kind === kind);
        if (kind === "report" && group.length === 0) return null;
        return (
          <div key={kind} style={{ marginBottom: 12 }}>
            <p className="field-label" style={{ marginBottom: 6 }}>{kind === "report" ? "Report notes" : KIND_LABEL[kind]} ({group.length})</p>
            {group.length === 0 ? <p className="table-meta" style={{ margin: 0 }}>No {kind} photos yet.</p> : (
              <div className={`photo-grid ${large ? "is-large" : ""}`}>
                {group.map((p, i) => (
                  <div key={p.id} style={{ position: "relative" }}>
                    <button type="button" className="photo-thumb" style={{ width: "100%" }} onClick={() => setOpenId(p.id)} aria-label={`Open ${kind} photo ${p.slot ?? i + 1}`}>
                      <img src={p.url} alt={`${KIND_LABEL[kind]} photo ${p.slot ?? i + 1}`} loading="lazy" />
                    </button>
                    {canDelete ? <button type="button" className="photo-remove" aria-label={`Delete ${kind} photo ${p.slot ?? i + 1}`} onClick={() => void remove(p)}>×</button> : null}
                    {p.note.trim() ? <p className="photo-note" dir="auto">{p.note}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {canUpload ? (
        <Link to="/app/visit-photos/$visitId" params={{ visitId: String(visitId) }} className="btn btn-secondary btn-sm" style={{ textDecoration: "none" }}>Photos &amp; Report Notes</Link>
      ) : null}
      {open ? (
        <Modal title={`${open.kind === "report" ? "Report Note" : KIND_LABEL[open.kind]} Photo`} subtitle={`Photo ${openIndex + 1} of ${count}`} wide onClose={() => setOpenId(null)}>
          <div className="lightbox">
            <button type="button" className="lightbox-nav" aria-label="Previous photo" disabled={count < 2} onClick={() => step(-1)}>‹</button>
            <ZoomStage key={open.id} src={open.url} />
            <button type="button" className="lightbox-nav" aria-label="Next photo" disabled={count < 2} onClick={() => step(1)}>›</button>
          </div>
          {open.note.trim() ? <p className="visit-notes-text" dir="auto" style={{ marginTop: 10 }}>{open.note}</p> : null}
        </Modal>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------ create visit
export function CreateVisitView({ category }: { category: VisitCategory }) {
  const label = categoryLabel(category);
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const canCreate = can(account.role, "create_visits");
  const canUpload = can(account.role, "upload_photos");
  const canUpdate = can(account.role, "update_visits");
  const canDelete = can(account.role, "delete_visits");

  const [visitType, setVisitType] = useState(label);
  const [date, setDate] = useState(today);
  const [inspector, setInspector] = useState("");
  const [term, setTerm] = useState("");
  const [pasted, setPasted] = useState("");
  const [pasteNote, setPasteNote] = useState<{ found: number; missing: string[] } | null>(null);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    setVisitType(label);
    setPage(1);
    setSelected(new Set());
  }, [label]);

  const locations = useQuery({ queryKey: ["my-locations", account.userId, account.role], queryFn: () => myLocations(account.userId, account.role), enabled: canCreate });
  const locationList = locations.data ?? [];
  const activeLocation = locationList.find((l) => l.id === locationId) ?? (locationList.length === 1 ? locationList[0] : null);
  const activeLocationId = activeLocation?.id ?? null;
  const machines = useQuery({
    queryKey: ["location-machines", activeLocationId],
    queryFn: () => machinesInLocation(activeLocationId as number),
    enabled: canCreate && activeLocationId !== null,
  });
  const machineList = machines.data ?? [];
  const needle = term.trim().toLowerCase();
  const shown = needle ? machineList.filter((m) => `${m.serial} ${m.name} ${m.client}`.toLowerCase().includes(needle)) : machineList;
  const pickedMachines = machineList.filter((m) => picked.has(m.id));
  const allShownPicked = shown.length > 0 && shown.every((m) => picked.has(m.id));
  const inspectors = useQuery({ queryKey: ["inspectors"], queryFn: inspectorNames, enabled: canCreate });
  const visits = useQuery({ queryKey: ["visits", "created", category, page], queryFn: () => listVisits("created", category, page), placeholderData: keepPreviousData });
  const rows = visits.data?.rows ?? [];
  const total = visits.data?.total ?? 0;

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      toast(message);
      setSelected(new Set());
      await qc.invalidateQueries();
    } catch (e) {
      toast(errorText(e));
    }
  };

  // Starting a visit opens its photo page straight away.
  const startVisit = async (v: VisitRow) => {
    try {
      await updateVisits([v.id], { status: "In Progress" });
      await qc.invalidateQueries();
      void navigate({ to: "/app/visit-photos/$visitId", params: { visitId: String(v.id) } });
    } catch (e) {
      toast(errorText(e));
    }
  };

  // Tick exactly the machines whose numbers were pasted (e.g. copied from Notepad).
  const applyPasted = () => {
    if (!activeLocation) return toast("Choose a governorate first");
    const { ids, missing } = matchPastedSerials(pasted, machineList);
    if (ids.length === 0 && missing.length === 0) return toast("Paste the machine numbers first");
    setPicked(new Set(ids));
    setTerm("");
    setPasteNote({ found: ids.length, missing });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!activeLocation) return toast("Choose a governorate first");
    if (pickedMachines.length === 0) return toast("Select at least one machine");
    if (!inspector.trim()) return toast("Enter the inspector name");
    setSaving(true);
    try {
      const created = await createVisits({ category, visitType, date, machines: pickedMachines, inspector: inspector.trim(), userId: account.userId, userName: account.username });
      toast(created.length === 1 ? "Created the visit" : `Created ${created.length} visits in ${activeLocation.name}`);
      setPicked(new Set());
      setTerm("");
      setPasted("");
      setPasteNote(null);
      setPage(1);
      await qc.invalidateQueries();
    } catch (err) {
      toast(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const ids = [...selected];
  const allChecked = rows.length > 0 && rows.every((v) => selected.has(v.id));

  return (
    <div className="stack-layout">
      {canCreate ? (
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Create Visit - {label}</h2>
              <p className="card-subtitle">Schedule an inspector visit and dispatch terminal checklist</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="cvType">Visit Type</label>
                <select id="cvType" className="control" value={visitType} onChange={(e) => setVisitType(e.target.value)}>
                  <option value={label}>{label} (Routine)</option>
                  <option value={`Urgent ${label}`}>Urgent {label}</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cvDate">Visit Date</label>
                <input id="cvDate" className="control" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cvInspector">Inspector</label>
                <input id="cvInspector" className="control" type="text" list="inspectorList" placeholder="Inspector name" required value={inspector} onChange={(e) => setInspector(e.target.value)} />
                <datalist id="inspectorList">{(inspectors.data ?? []).map((n) => <option key={n} value={n} />)}</datalist>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cvLocation">Governorate</label>
                <select id="cvLocation" className="control" value={activeLocationId ?? ""} onChange={(e) => { setLocationId(e.target.value ? Number(e.target.value) : null); setPicked(new Set()); setTerm(""); setPasteNote(null); }}>
                  {locationList.length !== 1 ? <option value="">{locations.isPending ? "Loading…" : "Choose a governorate"}</option> : null}
                  {locationList.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="field span-full">
                <label className="field-label" htmlFor="cvPaste">Paste machine numbers</label>
                <textarea id="cvPaste" className="control tw-textarea" style={{ minHeight: 72 }} placeholder="Paste serial numbers here — one per line, or separated by commas or spaces" value={pasted} disabled={!activeLocation} onChange={(e) => setPasted(e.target.value)} />
                <div className="btn-row" style={{ marginTop: 8, alignItems: "center" }}>
                  <button type="button" className="btn btn-secondary" disabled={!activeLocation || machines.isPending || !pasted.trim()} onClick={applyPasted}>Select pasted machines</button>
                  {pasteNote ? <span className="table-meta" role="status">{pasteNote.found} selected from the pasted list</span> : null}
                </div>
                {pasteNote && pasteNote.missing.length > 0 ? (
                  <p className="tw-notice" role="alert">
                    Not found in {activeLocation?.name ?? "this governorate"} ({pasteNote.missing.length}): {pasteNote.missing.join(", ")}
                  </p>
                ) : null}
              </div>
              <div className="field span-full">
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                  <label className="field-label" htmlFor="cvSearch" style={{ margin: 0 }}>
                    Machines{activeLocation ? ` in ${activeLocation.name}` : ""} — <span className="tabular-nums">{pickedMachines.length}</span> selected
                  </label>
                  {activeLocation && machineList.length > 0 ? (
                    <label className="check-chip" style={{ margin: 0 }}>
                      <input type="checkbox" checked={allShownPicked} onChange={(e) => {
                        const next = new Set(picked);
                        for (const m of shown) if (e.target.checked) next.add(m.id); else next.delete(m.id);
                        setPicked(next);
                      }} />
                      Select all{needle ? " shown" : ""} ({shown.length})
                    </label>
                  ) : null}
                </div>
                <input id="cvSearch" className="control" type="search" placeholder="Filter by serial, machine name or client..." value={term} disabled={!activeLocation} onChange={(e) => setTerm(e.target.value)} />
                <div className="machine-pick" role="group" aria-label="Machines to visit">
                  {!activeLocation ? <p className="table-meta" style={{ margin: 0 }}>Choose a governorate to list its machines.</p>
                    : machines.isPending ? <p className="table-meta" style={{ margin: 0 }}>Loading machines…</p>
                    : machineList.length === 0 ? <p className="table-meta" style={{ margin: 0 }}>No machines in {activeLocation.name} yet.</p>
                    : shown.length === 0 ? <p className="table-meta" style={{ margin: 0 }}>No machine matches the filter.</p>
                    : shown.map((m) => (
                      <label key={m.id} className="machine-pick-row">
                        <input type="checkbox" checked={picked.has(m.id)} onChange={(e) => {
                          const next = new Set(picked);
                          if (e.target.checked) next.add(m.id); else next.delete(m.id);
                          setPicked(next);
                        }} />
                        <span className="mono-code">{m.serial}</span>
                        <span dir="auto" style={{ fontWeight: 600 }}>{m.name}</span>
                        <span className="table-meta">{m.client}</span>
                      </label>
                    ))}
                </div>
              </div>
            </div>
            <div className="form-footer">
              <span className="table-meta">
                One visit is created for each selected machine • Verification codes are generated automatically
              </span>
              <div className="btn-row">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Creating…" : pickedMachines.length > 1 ? `Create ${pickedMachines.length} Visits` : "Create Visit"}
                </button>
              </div>
            </div>
          </form>
        </section>
      ) : null}

      <section className="surface-card">
        <div className="table-toolbar">
          <ExportButtons
            getSheet={async () => ({
              title: `Visits - ${label}`,
              headers: ["Visit Date", "Machine Serial", "Machine Name", "Location", "Inspector", "Status", "User"],
              rows: (await allVisits("created", category)).map((v) => [v.date, v.serial, v.machine, v.location, v.inspector, v.status, v.user]),
            })}
          />
          <div className="table-meta"><strong className="tabular-nums">{total.toLocaleString("en-US")}</strong> {label.toLowerCase()} visits</div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input type="checkbox" aria-label="Select all visits" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((v) => v.id)) : new Set())} />
                </th>
                <th>Visit Date</th><th>Machine Serial</th><th>Machine Name</th><th>Location Name</th><th>Inspector Name</th><th>Status</th><th>User Name</th><th>Start Visit</th>
              </tr>
            </thead>
            <tbody>
              {visits.isPending ? <LoadingRow colSpan={9} /> : rows.length === 0 ? (
                <EmptyRow colSpan={9} title="No visits yet" text={`No ${label.toLowerCase()} visits have been created.`} />
              ) : rows.map((v) => (
                <tr key={v.id}>
                  <td>
                    <input type="checkbox" aria-label={`Select the visit of ${v.serial}`} checked={selected.has(v.id)} onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(v.id); else next.delete(v.id);
                      setSelected(next);
                    }} />
                  </td>
                  <td className="tabular-nums">{v.date}</td>
                  <td><span className="mono-code">{v.serial}</span></td>
                  <td dir="auto" style={{ fontWeight: 600 }}>{v.machine}</td>
                  <td>{v.location}</td>
                  <td>{v.inspector}</td>
                  <td><span className={`badge ${statusBadge(v.status)}`}>{v.status}</span></td>
                  <td>{v.user}</td>
                  <td>
                    {canUpdate && v.status === "Scheduled" ? (
                      <button type="button" className="row-action-btn primary" onClick={() => void startVisit(v)}>Start Visit</button>
                    ) : canUpload && v.status === "In Progress" ? (
                      <Link to="/app/visit-photos/$visitId" params={{ visitId: String(v.id) }} className="row-action-btn" style={{ textDecoration: "none" }}>Upload Photos</Link>
                    ) : <span className="table-meta">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <div className="btn-row">
            {canUpdate ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => ids.length ? void act(() => updateVisits(ids, { confirmed: true }), "Updated selected visits to Completed") : toast("Select at least one visit row first")}>Update Selected Rows</button>
            ) : null}
            {canDelete ? (
              <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => {
                if (!ids.length) return toast("Select at least one visit row first");
                if (window.confirm(`Delete ${ids.length} selected visit(s)?`)) void act(() => deleteVisits(ids), "Deleted selected visits");
              }}>Delete Selected Rows</button>
            ) : null}
          </div>
          <Pagination page={page} total={total} size={PAGE_SIZE} onPage={setPage} />
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------ queues (confirm / control / follow up)
const QUEUE_TEXT: Record<Exclude<QueueKind, "created">, { action: string; subtitle: string; empty: string }> = {
  confirm: { action: "Confirm Visit", subtitle: "Scheduled and in-progress visits waiting for confirmation and photos", empty: "Every visit in this queue has been confirmed." },
  control: { action: "Verify", subtitle: "Confirmed visits waiting for control verification", empty: "Every confirmed visit has been verified." },
  pending: { action: "Remove Pending", subtitle: "Visits put on hold; remove pending to send them back to the schedule", empty: "No visits are pending." },
  followup: { action: "Update Follow-Up", subtitle: "Visits that are not completed yet; add a follow-up comment", empty: "No visits need follow-up." },
  comments: { action: "Update Follow-Up", subtitle: "Visits that carry a follow-up comment", empty: "No follow-up comments have been written." },
};

const QUEUE_FILTERS: (keyof VisitFilters | null)[] = [null, "date", "client", "location", "serial", null, "inspector"];
const FILTER_HINT: Record<keyof VisitFilters, string> = { date: "YYYY-MM-DD", client: "Client...", location: "Location...", serial: "Serial...", inspector: "Inspector..." };

export function QueueView({ title, kind, category }: { title: string; kind: Exclude<QueueKind, "created">; category: VisitCategory | null }) {
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const canUpdate = can(account.role, "update_visits");
  const canVerify = can(account.role, "verify_visits");
  const canDelete = can(account.role, "delete_visits");
  const canAct = kind === "control" ? canVerify : canUpdate;
  const [editing, setEditing] = useState<VisitRow | null>(null);
  const [form, setForm] = useState({ date: "", inspector: "", visitType: "" });
  const text = QUEUE_TEXT[kind];
  const [filters, setFilters] = useState<VisitFilters>({});
  const [page, setPage] = useState(1);
  const [confirming, setConfirming] = useState<VisitRow | null>(null);
  const [commenting, setCommenting] = useState<VisitRow | null>(null);
  const [viewing, setViewing] = useState<VisitRow | null>(null);
  const [comment, setComment] = useState("");
  const debounced = useDebounced(filters);

  useEffect(() => {
    setFilters({});
    setPage(1);
  }, [kind, category]);
  useEffect(() => setPage(1), [debounced]);

  const visits = useQuery({ queryKey: ["visits", kind, category, page, debounced], queryFn: () => listVisits(kind, category, page, debounced), placeholderData: keepPreviousData });
  const rows = visits.data?.rows ?? [];
  const total = visits.data?.total ?? 0;
  const showComment = kind === "followup" || kind === "comments";
  const cols = showComment ? 9 : 8;

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      toast(message);
      await qc.invalidateQueries();
    } catch (e) {
      toast(errorText(e));
    }
  };

  const onAction = (v: VisitRow) => {
    if (kind === "confirm") return setConfirming(v);
    if (kind === "control") return void act(() => verifyVisit(v.id), `Verified the visit of ${v.serial}`);
    if (kind === "pending") return void act(() => updateVisits([v.id], { status: "Scheduled" }), `Removed pending: ${v.serial}`);
    setComment(v.comment);
    setCommenting(v);
  };

  return (
    <div className="stack-layout">
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="card-title">{title}</h2>
            <p className="card-subtitle">{text.subtitle}</p>
          </div>
          <span className="table-meta"><strong className="tabular-nums">{total.toLocaleString("en-US")}</strong> visits</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Visit Type</th><th>Visit Date</th><th>Client Name</th><th>Location Name</th><th>Machine Serial</th><th>Machine Name</th><th>Inspector Name</th>
                {showComment ? <th>Follow-Up Comment</th> : null}
                <th>Action</th>
              </tr>
              <tr className="filter-row">
                {QUEUE_FILTERS.map((key, i) => (
                  <th key={i}>
                    {key ? <input className="col-filter-input" aria-label={`Filter by ${key}`} placeholder={FILTER_HINT[key]} value={filters[key] ?? ""} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} /> : null}
                  </th>
                ))}
                {showComment ? <th /> : null}
                <th />
              </tr>
            </thead>
            <tbody>
              {visits.isPending ? <LoadingRow colSpan={cols} /> : rows.length === 0 ? (
                <EmptyRow colSpan={cols} title="No data to display" text={`${text.empty} Or no records match your filter.`} />
              ) : rows.map((v) => (
                <tr key={v.id}>
                  <td><span className="badge badge-info">{v.visitType || categoryLabel(v.category)}</span></td>
                  <td className="tabular-nums">{v.date}</td>
                  <td>{v.client}</td>
                  <td>{v.location}</td>
                  <td><span className="mono-code">{v.serial}</span></td>
                  <td dir="auto" style={{ fontWeight: 600 }}>{v.machine}</td>
                  <td>{v.inspector}</td>
                  {showComment ? <td dir="auto">{v.comment || <span className="table-meta">—</span>}</td> : null}
                  <td>
                    {canAct ? (
                      <div className="row-actions">
                        <button type="button" className="row-action-btn primary" onClick={() => onAction(v)}>{text.action}</button>
                        {kind === "confirm" ? (
                          <button type="button" className="row-action-btn" onClick={() => void act(() => updateVisits([v.id], { status: "Pending" }), `Marked pending: ${v.serial}`)}>Mark Pending</button>
                        ) : null}
                        {kind === "control" ? (
                          <>
                            <button type="button" className="row-action-btn" onClick={() => setViewing(v)}>Photos &amp; Notes ({v.photos})</button>
                            <ReportButton visit={v} />
                            {canUpdate ? (
                              <button type="button" className="row-action-btn" onClick={() => { setForm({ date: v.date, inspector: v.inspector, visitType: v.visitType || categoryLabel(v.category) }); setEditing(v); }}>Edit</button>
                            ) : null}
                            {canDelete ? (
                              <button type="button" className="row-action-btn delete" onClick={() => {
                                if (window.confirm(`Delete the visit of ${v.serial} on ${v.date} and all its photos?`)) void act(() => deleteVisits([v.id]), `Deleted the visit of ${v.serial}`);
                              }}>Delete</button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    ) : <span className="table-meta">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span className="table-meta">Showing {rows.length} of {total.toLocaleString("en-US")}</span>
          <Pagination page={page} total={total} size={PAGE_SIZE} onPage={setPage} />
        </div>
      </section>

      {confirming ? (
        <Modal title="Confirm Visit" subtitle={`${confirming.serial} — ${confirming.machine}`} onClose={() => setConfirming(null)}>
          <p className="field-label" style={{ marginBottom: 8 }}>Visit photos (the bank reviews these)</p>
          <PhotoStrip visitId={confirming.id} canUpload={can(account.role, "upload_photos")} canDelete={canDelete} />
          <div className="tw-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirming(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              const v = confirming;
              setConfirming(null);
              void act(() => updateVisits([v.id], { confirmed: true }), `Confirmed the visit of ${v.serial}`);
            }}>Confirm Visit</button>
          </div>
        </Modal>
      ) : null}

      {viewing ? (
        <Modal title="Photos & Notes" subtitle={`${viewing.serial} — ${viewing.machine}`} wide onClose={() => setViewing(null)}>
          <VisitNotes notes={viewing.notes} />
          <PhotoStrip large visitId={viewing.id} canUpload={can(account.role, "upload_photos")} canDelete={canDelete} onChanged={() => void qc.invalidateQueries({ queryKey: ["visits"] })} />
          <div className="tw-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setViewing(null)}>Close</button>
            <ReportButton visit={viewing} className="btn btn-primary" />
          </div>
        </Modal>
      ) : null}

      {editing ? (
        <Modal title="Edit Visit" subtitle={`${editing.serial} — ${editing.machine}`} onClose={() => setEditing(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (!form.inspector.trim()) return toast("Enter the inspector name");
            const v = editing;
            setEditing(null);
            void act(() => editVisit(v.id, form), `Saved the visit of ${v.serial}`);
          }}>
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="evType">Visit Type</label>
                <select id="evType" className="control" value={form.visitType} onChange={(e) => setForm({ ...form, visitType: e.target.value })}>
                  {[...new Set([categoryLabel(editing.category), `Urgent ${categoryLabel(editing.category)}`, form.visitType])].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="evDate">Visit Date</label>
                <input id="evDate" className="control" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="field span-full">
                <label className="field-label" htmlFor="evInspector">Inspector</label>
                <input id="evInspector" className="control" type="text" required value={form.inspector} onChange={(e) => setForm({ ...form, inspector: e.target.value })} />
              </div>
            </div>
            <div className="tw-modal-actions">
              {can(account.role, "upload_photos") ? (
                <Link to="/app/visit-photos/$visitId" params={{ visitId: String(editing.id) }} className="btn btn-secondary" style={{ textDecoration: "none", marginInlineEnd: "auto" }}>Change Photos &amp; Notes</Link>
              ) : null}
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {commenting ? (
        <Modal title="Follow-Up" subtitle={`${commenting.serial} — ${commenting.machine}`} onClose={() => setCommenting(null)}>
          <label className="field-label" htmlFor="followComment">Follow-up comment</label>
          <textarea id="followComment" className="control tw-textarea" dir="auto" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="tw-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setCommenting(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              const v = commenting;
              setCommenting(null);
              void act(() => updateVisits([v.id], { comment: comment.trim() }), `Updated follow-up: ${v.serial}`);
            }}>Save Comment</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
