import { useQuery } from "@tanstack/react-query";
import { machineVisits, type MachineRow } from "@/lib/db";
import { categoryLabel, type VisitCategory } from "@/lib/nav";
import { useState } from "react";
import { errorText } from "./ui";
import { PhotoStrip, ReportButton, VisitNotes } from "./VisitViews";

const niceDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** One machine's details and its completed visits in a date range, reviewed one visit at a time. View only. */
export function MachineReview({ machine, category, from, to }: { machine: MachineRow; category: VisitCategory; from: string; to: string }) {
  const visits = useQuery({
    queryKey: ["visits", "machine-review", machine.id, category, from, to],
    queryFn: () => machineVisits(machine.id, category, from, to),
  });
  const [index, setIndex] = useState(0);
  const list = visits.data ?? [];
  const at = Math.min(index, Math.max(list.length - 1, 0));
  const current = list[at] ?? null;

  return (
    <>
      <section className="surface-card" aria-label="Machine details">
        <div className="review-machine">
          <div>
            <span className="mono-code">{machine.serial}</span>
            <h2 className="review-machine-name" dir="auto">{machine.name}</h2>
          </div>
          <div className="review-count">
            <strong>{visits.isPending ? "…" : list.length}</strong>
            <span>completed {list.length === 1 ? "visit" : "visits"}</span>
          </div>
        </div>
        <dl className="review-facts">
          <div><dt>Client</dt><dd dir="auto">{machine.client}</dd></div>
          <div><dt>Location</dt><dd dir="auto">{machine.location}</dd></div>
          <div><dt>Main Area</dt><dd dir="auto">{machine.mainArea || "—"}</dd></div>
          <div><dt>Machine Type</dt><dd dir="auto">{machine.type || "—"}</dd></div>
          <div><dt>Period</dt><dd>{niceDate(from)} – {niceDate(to)}</dd></div>
        </dl>
      </section>

      <section className="surface-card" aria-label="Visits">
        {visits.isPending ? <div className="row-loading">Loading visits…</div> : visits.isError ? (
          <div className="empty-state"><h4>Could not load the visits</h4><p>{errorText(visits.error)}</p></div>
        ) : current === null ? (
          <div className="empty-state">
            <h4>No completed visits in these dates</h4>
            <p>This machine has no completed {categoryLabel(category).toLowerCase()} visit between {niceDate(from)} and {niceDate(to)}. Try a wider date range.</p>
          </div>
        ) : (
          <>
            <div className="visit-steps">
              {list.map((v, i) => (
                <button key={v.id} type="button" className={`visit-step ${i === at ? "is-active" : ""}`} aria-pressed={i === at} aria-label={`Visit ${i + 1}, ${niceDate(v.date)}`} onClick={() => setIndex(i)}>
                  <strong>{i + 1}</strong>
                  <span>{niceDate(v.date)}</span>
                </button>
              ))}
            </div>
            <div className="review-visit-head">
              <div>
                <h3>Visit {at + 1} of {list.length} • {niceDate(current.date)}</h3>
                <p>{current.visitType} • Inspector: {current.inspector || "—"} • {current.photos} {current.photos === 1 ? "photo" : "photos"}</p>
              </div>
              <div className="btn-row">
                <button type="button" className="btn btn-secondary btn-sm" disabled={at === 0} onClick={() => setIndex(at - 1)}>‹ Previous visit</button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={at === list.length - 1} onClick={() => setIndex(at + 1)}>Next visit ›</button>
                <ReportButton key={current.id} visit={current} className="btn btn-primary btn-sm" />
              </div>
            </div>
            <VisitNotes notes={current.notes} />
            <div className="review-photos">
              <PhotoStrip key={current.id} large visitId={current.id} canUpload={false} canDelete={false} />
            </div>
          </>
        )}
      </section>
    </>
  );
}
