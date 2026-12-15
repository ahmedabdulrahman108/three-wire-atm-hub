import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { deleteVisitPhoto, getVisit, savePhotoNote, updateVisits, uploadVisitPhoto, visitPhotos, type Photo } from "@/lib/db";
import { categoryLabel } from "@/lib/nav";
import { can } from "@/lib/permissions";
import { filledSlots, KIND_LABEL, PHOTO_KINDS, PHOTO_NOTE_MAX, PHOTO_SLOTS, PHOTOS_PER_VISIT, photosComplete, REPORT_NOTES_MAX, REPORT_NOTES_MIN, reportNotes, type PhotoKind } from "@/lib/photos";
import { errorText, Modal, statusBadge, useAccount, useToast } from "./ui";
import { ReportButton, VisitNotes } from "./VisitViews";

type Pick = { file: File; url: string };
/** A report note being added: its text and the photo that goes with it. */
type Entry = { id: number; pick: Pick | null; note: string };

const CameraIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" />
  </svg>
);

/** The page a visit opens on when it is started: 4 photos before the work and 4 after it, then the report notes, each with its photo. */
export function VisitPhotosView({ visitId }: { visitId: number }) {
  const account = useAccount();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const canUpload = can(account.role, "upload_photos");
  const canDelete = can(account.role, "delete_records");

  const visit = useQuery({ queryKey: ["visit", visitId], queryFn: () => getVisit(visitId), enabled: canUpload });
  const photos = useQuery({ queryKey: ["visit-photos", visitId], queryFn: () => visitPhotos(visitId), enabled: canUpload });
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [entries, setEntries] = useState<Entry[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const nextId = useRef(1);
  const urlsRef = useRef<string[]>([]);
  urlsRef.current = [...Object.values(picks), ...entries.flatMap((e) => e.pick ?? [])].map((p) => p.url);
  useEffect(() => () => urlsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  if (!canUpload) {
    return (
      <section className="surface-card">
        <div className="empty-state">
          <h4>You don't have access to this page</h4>
          <p>Your account type cannot upload visit photos.</p>
        </div>
      </section>
    );
  }
  if (visit.isPending || photos.isPending) return <section className="surface-card"><div className="row-loading">Loading…</div></section>;
  const v = visit.data;
  if (!v) {
    return (
      <section className="surface-card">
        <div className="empty-state">
          <h4>Visit not found</h4>
          <p>This visit does not exist or is outside your locations.</p>
          <Link to="/app/$page" params={{ page: "create-cleaning" }} className="btn btn-primary" style={{ marginTop: 12, textDecoration: "none" }}>Back to visits</Link>
        </div>
      </section>
    );
  }

  const saved = photos.data ?? [];
  const savedSlot = (kind: PhotoKind, slot: number) => saved.find((p) => p.kind === kind && p.slot === slot);
  const savedNotes = saved.filter((p) => p.kind === "report");
  const changedNotes = savedNotes.filter((p) => edits[p.id] !== undefined && edits[p.id]?.trim() !== p.note);
  const filledEntries = entries.filter((e) => e.pick || e.note.trim());
  const pending = Object.keys(picks).length + filledEntries.length + changedNotes.length;

  const accept = (file: File | undefined): Pick | null => {
    if (!file) return null;
    if (!file.type.startsWith("image/")) { toast("Only image files can be uploaded."); return null; }
    if (file.size > 10 * 1024 * 1024) { toast("Each photo must be under 10 MB."); return null; }
    return { file, url: URL.createObjectURL(file) };
  };

  const choosePhoto = (slot: string, file: File | undefined) => {
    const pick = accept(file);
    if (!pick) return;
    setPicks((prev) => {
      const old = prev[slot];
      if (old) URL.revokeObjectURL(old.url);
      return { ...prev, [slot]: pick };
    });
  };

  const unpick = (slot: string) => setPicks((prev) => {
    const { [slot]: old, ...rest } = prev;
    if (old) URL.revokeObjectURL(old.url);
    return rest;
  });

  const addEntry = () => setEntries((prev) => [...prev, { id: nextId.current++, pick: null, note: "" }]);
  const patchEntry = (id: number, patch: Partial<Entry>) => setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const chooseEntry = (entry: Entry, file: File | undefined) => {
    const pick = accept(file);
    if (!pick) return;
    if (entry.pick) URL.revokeObjectURL(entry.pick.url);
    patchEntry(entry.id, { pick });
  };
  const dropEntry = (entry: Entry) => {
    if (entry.pick) URL.revokeObjectURL(entry.pick.url);
    setEntries((prev) => prev.filter((e) => e.id !== entry.id));
  };

  const removeSaved = async (p: Photo) => {
    if (!window.confirm(p.kind === "report" ? "Delete this note and its photo?" : "Delete this photo?")) return;
    try {
      await deleteVisitPhoto(p);
      await qc.invalidateQueries();
    } catch (e) {
      toast(errorText(e));
    }
  };

  const save = async () => {
    if (pending === 0) return toast("Choose a photo or add a note first");
    if (filledEntries.some((e) => !e.pick)) return toast("Add the photo for each new note");
    if (filledEntries.some((e) => !e.note.trim())) return toast("Write the note for each new report photo");
    if (changedNotes.some((p) => !edits[p.id]?.trim())) return toast("A saved photo needs its note. Write it before saving.");
    setBusy(true);
    try {
      for (const kind of PHOTO_KINDS) {
        for (const slot of PHOTO_SLOTS) {
          const pick = picks[`${kind}-${slot}`];
          if (!pick) continue;
          await uploadVisitPhoto(visitId, pick.file, account.userId, kind, slot);
          unpick(`${kind}-${slot}`);
        }
      }
      for (const entry of filledEntries) {
        if (!entry.pick) continue;
        await uploadVisitPhoto(visitId, entry.pick.file, account.userId, "report", null, entry.note);
        dropEntry(entry);
      }
      for (const p of changedNotes) await savePhotoNote(p.id, edits[p.id] ?? p.note);
      setEdits({});
      setEntries([]);
      const now = await visitPhotos(visitId);
      const noted = reportNotes(now);
      const hint = noted > 0 && noted < REPORT_NOTES_MIN ? ` The report needs at least ${REPORT_NOTES_MIN} notes — ${noted} saved so far.` : "";
      if (photosComplete(now) && v.status !== "Completed") {
        await updateVisits([visitId], { confirmed: true });
        await qc.invalidateQueries();
        toast(`Saved the photos for ${v.visitId}.${hint}`);
        void navigate({ to: "/app/$page", params: { page: `control-${v.category}` } });
        return;
      }
      await qc.invalidateQueries();
      toast(photosComplete(now) ? `Saved.${hint}` : `Saved. ${filledSlots(now)} of ${PHOTOS_PER_VISIT} photos so far — add the rest to complete the visit.${hint}`);
    } catch (e) {
      await qc.invalidateQueries({ queryKey: ["visit-photos", visitId] });
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-layout">
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="card-title">Visit Photos - {v.visitId}</h2>
            <p className="card-subtitle"><span className="mono-code">{v.serial}</span> <span dir="auto">{v.machine}</span> • {v.location} • {v.date} • Inspector: {v.inspector || "—"}</p>
          </div>
          <div className="btn-row" style={{ alignItems: "center" }}>
            <span className={`badge ${statusBadge(v.status)}`}>{v.status}</span>
            <span className="table-meta"><strong className="tabular-nums">{filledSlots(saved)}</strong> of {PHOTOS_PER_VISIT} photos • <strong className="tabular-nums">{reportNotes(saved)}</strong> report notes</span>
          </div>
        </div>

        {PHOTO_KINDS.map((kind) => (
          <div key={kind} className="photo-slot-group">
            <h3 className="photo-slot-title">{KIND_LABEL[kind]} Photos</h3>
            <div className="photo-slots">
              {PHOTO_SLOTS.map((slot) => {
                const key = `${kind}-${slot}`;
                const existing = savedSlot(kind, slot);
                const pick = picks[key];
                const name = `${KIND_LABEL[kind]} photo ${slot}`;
                if (existing) {
                  return (
                    <div key={key} className="photo-slot is-filled">
                      <button type="button" className="photo-slot-view" onClick={() => setOpen(existing.url)} aria-label={`Open ${name}`}>
                        <img src={existing.url} alt={name} />
                      </button>
                      <span className="photo-slot-tag is-saved">Saved</span>
                      {canDelete ? <button type="button" className="photo-remove" aria-label={`Delete ${name}`} onClick={() => void removeSaved(existing)}>×</button> : null}
                    </div>
                  );
                }
                return (
                  <div key={key} className={`photo-slot ${pick ? "is-filled" : ""}`}>
                    <label className="photo-slot-pick">
                      {pick ? <img src={pick.url} alt={`${name} (not saved yet)`} /> : <><CameraIcon /><span>{KIND_LABEL[kind]} {slot}</span></>}
                      <input type="file" accept="image/*" hidden disabled={busy} aria-label={name} onChange={(e) => { choosePhoto(key, e.target.files?.[0]); e.target.value = ""; }} />
                    </label>
                    {pick ? <span className="photo-slot-tag">Not saved</span> : null}
                    {pick && !busy ? <button type="button" className="photo-remove" aria-label={`Remove ${name}`} onClick={() => unpick(key)}>×</button> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="photo-slot-group">
          <h3 className="photo-slot-title">Report Notes</h3>
          <p className="table-meta" style={{ margin: "0 0 10px" }}>The visit report is separate from the 8 photos above. Add {REPORT_NOTES_MIN} to {REPORT_NOTES_MAX} notes, each with its own photo; the report prints one photo per note.</p>
          <VisitNotes notes={v.notes} />
          {savedNotes.length + entries.length === 0 ? <p className="table-meta" style={{ margin: "0 0 10px" }}>No notes yet.</p> : (
            <div className="note-entries">
              {savedNotes.map((p, i) => {
                const name = `Note ${i + 1}`;
                return (
                  <div key={p.id} className="note-entry">
                    <div className="photo-slot is-filled">
                      <button type="button" className="photo-slot-view" onClick={() => setOpen(p.url)} aria-label={`Open the photo of ${name}`}>
                        <img src={p.url} alt={`Photo of ${name}`} />
                      </button>
                      <span className="photo-slot-tag is-saved">Saved</span>
                      {canDelete ? <button type="button" className="photo-remove" aria-label={`Delete ${name}`} onClick={() => void removeSaved(p)}>×</button> : null}
                    </div>
                    <div className="note-entry-text">
                      <label className="field-label" htmlFor={`note-${p.id}`}>{name}</label>
                      <textarea id={`note-${p.id}`} className="control tw-textarea" dir="auto" maxLength={PHOTO_NOTE_MAX} disabled={busy} placeholder="Write the note for this photo" value={edits[p.id] ?? p.note} onChange={(e) => setEdits((prev) => ({ ...prev, [p.id]: e.target.value }))} />
                    </div>
                  </div>
                );
              })}
              {entries.map((entry, i) => {
                const name = `Note ${savedNotes.length + i + 1}`;
                return (
                  <div key={`new-${entry.id}`} className="note-entry">
                    <div className={`photo-slot ${entry.pick ? "is-filled" : ""}`}>
                      <label className="photo-slot-pick">
                        {entry.pick ? <img src={entry.pick.url} alt={`Photo of ${name} (not saved yet)`} /> : <><CameraIcon /><span>Note photo</span></>}
                        <input type="file" accept="image/*" hidden disabled={busy} aria-label={`Photo of ${name}`} onChange={(e) => { chooseEntry(entry, e.target.files?.[0]); e.target.value = ""; }} />
                      </label>
                      <span className="photo-slot-tag">Not saved</span>
                      {!busy ? <button type="button" className="photo-remove" aria-label={`Remove ${name}`} onClick={() => dropEntry(entry)}>×</button> : null}
                    </div>
                    <div className="note-entry-text">
                      <label className="field-label" htmlFor={`new-note-${entry.id}`}>{name}</label>
                      <textarea id={`new-note-${entry.id}`} className="control tw-textarea" dir="auto" maxLength={PHOTO_NOTE_MAX} disabled={busy} placeholder="Write the note for this photo" value={entry.note} onChange={(e) => patchEntry(entry.id, { note: e.target.value })} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || savedNotes.length + entries.length >= REPORT_NOTES_MAX} onClick={addEntry}>+ Add Note</button>
          <span className="table-meta" style={{ marginInlineStart: 10 }}>{savedNotes.length + entries.length} of {REPORT_NOTES_MAX} notes</span>
        </div>

        <div className="form-footer">
          <span className="table-meta">The visit moves to Control Visits - {categoryLabel(v.category)} once the {PHOTO_SLOTS.length} before and {PHOTO_SLOTS.length} after photos are saved. The bank reviews them from there.</span>
          <div className="btn-row">
            <Link to="/app/$page" params={{ page: `create-${v.category}` }} className="btn btn-secondary" style={{ textDecoration: "none" }}>Back</Link>
            {reportNotes(saved) >= REPORT_NOTES_MIN ? <ReportButton visit={v} className="btn btn-secondary" /> : null}
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : pending ? `Save (${pending})` : "Save"}</button>
          </div>
        </div>
      </section>

      {open ? (
        <Modal title="Visit Photo" wide onClose={() => setOpen(null)}>
          <div className="lightbox-stage"><img className="lightbox-img" src={open} alt="Visit photo enlarged" /></div>
        </Modal>
      ) : null}
    </div>
  );
}
